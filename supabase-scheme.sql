-- Run as the project owner in the Supabase SQL Editor (PostgreSQL 15+).
-- Back up first. This upgrades the original four public tables in place or creates them.
-- Run database/rotate-login.sql separately to issue the runtime credential.
begin;
set local lock_timeout = '5s';

do $$
begin
    if not exists (select from pg_roles where rolname = 'day_planner_app') then
        create role day_planner_app nologin noinherit;
    elsif to_regnamespace('day_planner') is null or exists (
        select from pg_roles where rolname = 'day_planner_app'
        and (rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolreplication or rolinherit)
    ) then
        raise exception 'Unexpected existing day_planner_app role. Check its ownership and privileges.';
    end if;
end $$;

create schema if not exists day_planner;
revoke all on schema day_planner from public;
grant usage on schema day_planner to day_planner_app;

-- Never silently merge unrelated data or create an empty second copy.
do $$
declare t text;
begin
    foreach t in array array['tasks','chapters','notes','books'] loop
        if to_regclass('public.' || t) is not null then
            if to_regclass('day_planner.' || t) is not null then
                raise exception 'Found two copies of %. Resolve the duplicate first.', t;
            end if;
            if not exists (select from pg_policies where schemaname = 'public'
                and tablename = t and policyname = 'Require app secret') then
                raise exception 'Unrecognized public.% table. Check the original planner schema.', t;
            end if;
            execute format('alter table public.%I set schema day_planner', t);
        end if;
    end loop;
end $$;

CREATE TABLE IF NOT EXISTS day_planner.tasks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title       TEXT NOT NULL,
    subject_id  TEXT DEFAULT '',
    subject_name TEXT DEFAULT '',
    chapter_id  TEXT DEFAULT '',
    category    TEXT DEFAULT 'lecture',
    priority    TEXT DEFAULT 'medium',
    status      TEXT DEFAULT 'pending',
    date        DATE NOT NULL,
    start_time  TEXT DEFAULT '',
    end_time    TEXT DEFAULT '',
    notes       TEXT DEFAULT '',
    is_backlog  BOOLEAN DEFAULT FALSE,
    original_date DATE,
    time_spent  INT DEFAULT 0,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS day_planner.chapters (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id  TEXT NOT NULL,
    name        TEXT NOT NULL,
    status      TEXT DEFAULT 'not_started',
    sort_order  INT DEFAULT 0,
    notes       TEXT DEFAULT '',
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS day_planner.notes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text        TEXT NOT NULL,
    done        BOOLEAN DEFAULT FALSE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS day_planner.books (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id  TEXT NOT NULL,
    title       TEXT NOT NULL,
    author      TEXT DEFAULT '',
    publisher   TEXT DEFAULT '',
    sort_order  INT DEFAULT 0,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

alter table day_planner.tasks add column if not exists time_spent integer default 0;
alter table day_planner.tasks add column if not exists book_id text default '';

-- Preserve old link values for owner review if a deleted or mismatched target cannot be linked.
create table if not exists day_planner.unresolved_links (
    task_id uuid, field text, original_value text, primary key (task_id, field)
);
do $$
declare
    target text;
    field_name text;
begin
    foreach target in array array['books','chapters'] loop
        field_name := case target when 'books' then 'book_id' else 'chapter_id' end;
        if exists (select from information_schema.columns where table_schema='day_planner'
            and table_name='tasks' and column_name=field_name and data_type='text') then
            execute format($q$
                insert into day_planner.unresolved_links (task_id,field,original_value)
                select t.id, %1$L, t.%1$I from day_planner.tasks t
                where nullif(t.%1$I, '') is not null and not exists (
                    select from day_planner.%2$I r where r.id::text = lower(t.%1$I)
                    and r.subject_id = t.subject_id)
                on conflict do nothing
            $q$, field_name, target);
            execute format('update day_planner.tasks t set %1$I = null
                from day_planner.unresolved_links l where t.id = l.task_id and l.field = %1$L', field_name);
            execute format('alter table day_planner.tasks alter column %1$I drop default,
                alter column %1$I type uuid using nullif(%1$I, '''')::uuid', field_name);
        end if;
        if not exists (select from pg_constraint where conrelid='day_planner.tasks'::regclass
            and conname = 'fk_' || field_name) then
            execute format('alter table day_planner.%I add unique (id, subject_id)', target);
            execute format('alter table day_planner.tasks add constraint %I
                foreign key (%I,subject_id) references day_planner.%I(id,subject_id)
                on delete set null (%I)', 'fk_' || field_name, field_name, target, field_name);
        end if;
    end loop;
end $$;

create index if not exists idx_tasks_book on day_planner.tasks(book_id);
create index if not exists idx_tasks_chapter on day_planner.tasks(chapter_id);
create index if not exists idx_tasks_date on day_planner.tasks(date);
create index if not exists idx_tasks_subject on day_planner.tasks(subject_id);
create index if not exists idx_chapters_subject on day_planner.chapters(subject_id);
create index if not exists idx_books_subject on day_planner.books(subject_id);

create table if not exists day_planner.sessions (
    token_hash text primary key,
    credential_id text not null,
    expires_at timestamptz not null
);
create index if not exists sessions_expiry on day_planner.sessions(expires_at);
create table if not exists day_planner.login_limits (
    bucket text primary key, started_at timestamptz not null, attempts integer not null
);
create table if not exists day_planner.state (
    singleton boolean primary key default true check (singleton),
    revision bigint not null default 1
);
insert into day_planner.state default values on conflict do nothing;

create or replace function day_planner.stamp()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
    return new;
end $$;

-- Transactional revision changes include deletes and foreign-key cleanup.
create or replace function day_planner.bump_revision()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
    update day_planner.state set revision = revision + 1 where singleton;
    return null;
end $$;
revoke all on function day_planner.bump_revision() from public;
revoke all on function day_planner.stamp() from public;

do $$
declare t text; r text;
begin
    foreach t in array array['tasks','chapters','notes','books'] loop
        execute format('drop trigger if exists %I on day_planner.%I', 'set_updated_at_' || t,t);
        execute format('drop trigger if exists planner_revision on day_planner.%I',t);
        execute format('create trigger %I before update on day_planner.%I
            for each row execute function day_planner.stamp()', 'set_updated_at_' || t,t);
        execute format('create trigger planner_revision after insert or update or delete or truncate on day_planner.%I
            for each statement execute function day_planner.bump_revision()', t);
        execute format('drop policy if exists "Require app secret" on day_planner.%I', t);
    end loop;
    foreach r in array array['anon','authenticated','service_role'] loop
        if exists (select from pg_roles where rolname=r) then
            execute format('revoke all on schema day_planner from %I',r);
            execute format('revoke all on all tables in schema day_planner from %I',r);
            execute format('revoke all on all functions in schema day_planner from %I',r);
        end if;
    end loop;
    revoke all on all tables in schema day_planner from public, day_planner_app;
    foreach t in array array['tasks','chapters','notes','books','sessions','login_limits','state'] loop
        execute format('alter table day_planner.%I enable row level security', t);
        execute format('drop policy if exists planner_runtime on day_planner.%I', t);
        execute format('create policy planner_runtime on day_planner.%I for all
            to day_planner_app using (true) with check (true)', t);
    end loop;
end $$;

grant select, insert, update, delete on day_planner.tasks, day_planner.chapters,
    day_planner.books, day_planner.notes, day_planner.login_limits to day_planner_app;
grant select, insert, delete on day_planner.sessions to day_planner_app;
grant select on day_planner.state to day_planner_app;
notify pgrst, 'reload schema';
commit;
