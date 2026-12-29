-- Run between 002 and 003 under the runner's exclusive source locks.
-- The single imported account and deployment marker already exist.
create temporary table subject_map (
    legacy text primary key, id uuid unique default gen_random_uuid(),
    label text not null, color text not null, icon text not null, position integer not null
) on commit drop;
insert into subject_map(legacy,label,color,icon,position) values
    ('physics','Physics','#ffca69','atom',0),
    ('chemistry','Chemistry','#f889ce','flask-conical',1),
    ('maths','Maths','#ff827d','calculator',2),
    ('biology','Biology','#56dfb3','dna',3),
    ('english','English','#79baff','book-open',4);

insert into day_planner.subjects(user_id,id,name,color,icon,sort_order)
    select imported_owner,id,label,color,icon,position
    from subject_map cross join day_planner.deployment;

-- Public installations can predate these additions. Only alter the locked staging copy.
alter table day_planner_source.tasks add column if not exists book_id text default '';
alter table day_planner_source.tasks add column if not exists time_spent integer default 0;

do $$
begin
    if exists (
        select from (
            select subject_id from day_planner_source.books
            union all select subject_id from day_planner_source.chapters
            union all select subject_id from day_planner_source.tasks
                where nullif(subject_id,'') is not null
        ) src where not exists (select from subject_map m where m.legacy = src.subject_id)
    ) then
        raise exception 'Unmapped legacy subject';
    end if;
end $$;

insert into day_planner.books(user_id,id,subject_id,title,author,publisher,sort_order,created_at,updated_at)
    select imported_owner,b.id,m.id,b.title,b.author,b.publisher,b.sort_order,b.created_at,b.updated_at
    from day_planner_source.books b join subject_map m on m.legacy = b.subject_id
    cross join day_planner.deployment;
insert into day_planner.chapters(user_id,id,subject_id,name,status,sort_order,notes,created_at,updated_at)
    select imported_owner,c.id,m.id,c.name,c.status,c.sort_order,c.notes,c.created_at,c.updated_at
    from day_planner_source.chapters c join subject_map m on m.legacy = c.subject_id
    cross join day_planner.deployment;
insert into day_planner.notes(user_id,id,text,done,created_at,updated_at)
    select imported_owner,n.id,n.text,n.done,n.created_at,n.updated_at
    from day_planner_source.notes n cross join day_planner.deployment;

-- Compare textual IDs without casting untrusted legacy values. Keep unresolved
-- references and obsolete display labels for owner review, never for the client.
create temporary table resolved_tasks on commit drop as
    select t.id, m.id as subject_id, m.label, b.id as book_id, c.id as chapter_id
    from day_planner_source.tasks t
    left join subject_map m on m.legacy = t.subject_id
    left join day_planner_source.books b
        on b.id::text = lower(t.book_id::text) and b.subject_id = t.subject_id
    left join day_planner_source.chapters c
        on c.id::text = lower(t.chapter_id::text) and c.subject_id = t.subject_id;
alter table resolved_tasks add primary key (id);

create temporary table expected_archive (like day_planner.unresolved_links including indexes) on commit drop;
do $$
begin
    if to_regclass('day_planner_source.unresolved_links') is not null then
        insert into expected_archive select task_id,field,original_value from day_planner_source.unresolved_links;
    end if;
end $$;
insert into expected_archive
    select t.id, v.field, v.original_value
    from day_planner_source.tasks t join resolved_tasks r using(id)
    cross join lateral (values
        ('book_id', t.book_id::text, r.book_id is null),
        ('chapter_id', t.chapter_id::text, r.chapter_id is null),
        ('subject_name', t.subject_name, t.subject_name is distinct from r.label)
    ) v(field,original_value,unresolved)
    where v.unresolved and nullif(v.original_value,'') is not null;
insert into day_planner.unresolved_links select * from expected_archive;

insert into day_planner.tasks(user_id,id,title,subject_id,chapter_id,book_id,category,priority,
        status,date,start_time,end_time,notes,is_backlog,original_date,time_spent,created_at,updated_at)
    select imported_owner,t.id,t.title,r.subject_id,r.chapter_id,r.book_id,t.category,t.priority,
        t.status,t.date,t.start_time,t.end_time,t.notes,t.is_backlog,t.original_date,t.time_spent,
        t.created_at,t.updated_at
    from day_planner_source.tasks t join resolved_tasks r using(id) cross join day_planner.deployment;

-- Full joins detect extra, missing and reassigned IDs. Compare every unchanged
-- field, including nulls and microsecond timestamps, inside PostgreSQL.
do $$
declare
    owner_id uuid := (select imported_owner from day_planner.deployment);
    t text;
    mismatch boolean;
begin
    if (select count(*) from day_planner.users) <> 1
        or not exists (select from day_planner.state where user_id = owner_id)
        or (select count(*) from day_planner.subjects) <> 5
        or exists (select from subject_map m left join day_planner.subjects s using(id)
            where (s.user_id,s.name,s.color,s.icon,s.sort_order)
                is distinct from (owner_id,m.label,m.color,m.icon,m.position))
        or exists (select * from expected_archive except select * from day_planner.unresolved_links)
        or exists (select * from day_planner.unresolved_links except select * from expected_archive)
    then raise exception 'Owner, subject or archive reconciliation failed'; end if;

    foreach t in array array['books','chapters','tasks','notes'] loop
        execute format($q$
            select exists (
                select from day_planner_source.%1$I a full join day_planner.%1$I b using(id)
                where a.id is null or b.id is null or b.user_id is distinct from $1
                    or (to_jsonb(a) - $2) is distinct from ((to_jsonb(b) - 'user_id') - $2)
            )
        $q$,t) into mismatch using owner_id, case
            when t = 'tasks' then array['subject_id','subject_name','chapter_id','book_id']
            when t = 'notes' then array[]::text[] else array['subject_id'] end;
        if mismatch then raise exception 'Content reconciliation failed for %',t; end if;
        if t <> 'notes' then
            execute format($q$
                select exists (
                    select from day_planner_source.%1$I a join day_planner.%1$I b using(id)
                    left join subject_map m on m.id = b.subject_id
                    where nullif(a.subject_id,'') is distinct from m.legacy
                )
            $q$,t) into mismatch;
            if mismatch then raise exception 'Subject reconciliation failed for %',t; end if;
        end if;
    end loop;
    if exists (select from resolved_tasks r join day_planner.tasks t using(id)
        where (r.book_id,r.chapter_id) is distinct from (t.book_id,t.chapter_id))
    then raise exception 'Task link reconciliation failed'; end if;
end $$;
