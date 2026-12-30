-- The runner owns the transaction. Only run against an empty destination.
create role day_planner_v2 nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema day_planner;
revoke all on schema day_planner from public;

-- A durable installation identity survives password changes and account deletion.
create table day_planner.deployment (
    singleton boolean primary key default true check (singleton),
    installation_id uuid unique not null default gen_random_uuid(),
    schema_version integer not null check (schema_version > 0),
    installed_at timestamptz not null default now(),
    maintenance boolean not null default true,
    signup_enabled boolean not null default false,
    check (not maintenance or not signup_enabled)
);
insert into day_planner.deployment(schema_version) values (3);

create table day_planner.users (
    id uuid primary key default gen_random_uuid(),
    username text collate "C" unique not null check (username ~ '^[a-z0-9_][a-z0-9_.-]{2,31}$'),
    display_name text not null check (length(btrim(display_name)) between 1 and 100),
    password_hash text not null check (password_hash ~ '^v1[.][0-9a-f]{32}[.][0-9a-f]{64}$'),
    credential_version bigint not null default 1 check (credential_version > 0),
    account_status text not null default 'active' check (account_status in ('active','disabled')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    last_login_at timestamptz
);

create table day_planner.state (
    user_id uuid primary key references day_planner.users(id) on delete cascade,
    revision bigint not null default 1 check (revision > 0)
);

create function day_planner.initialize_user() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
    if new.username = 'admin' then
        raise exception 'Reserved username' using errcode = '23514';
    end if;
    insert into day_planner.state(user_id) values (new.id);
    return new;
end $$;
create trigger initialize_user after insert on day_planner.users
    for each row execute function day_planner.initialize_user();

create table day_planner.sessions (
    id uuid primary key default gen_random_uuid(),
    token_hash text unique not null check (token_hash ~ '^[0-9a-f]{64}$'),
    user_id uuid not null references day_planner.users(id) on delete cascade,
    credential_version bigint not null check (credential_version > 0),
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    check (expires_at > created_at and expires_at <= created_at + interval '12 hours')
);
create index sessions_by_user on day_planner.sessions(user_id, created_at);
create index sessions_expiry on day_planner.sessions(expires_at);

create table day_planner.recovery_codes (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    batch_id uuid not null,
    code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
    issued_at timestamptz not null default now(),
    consumed_at timestamptz,
    primary key (user_id, code_hash),
    check (consumed_at is null or consumed_at >= issued_at)
);

create table day_planner.reset_grants (
    token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
    user_id uuid not null references day_planner.users(id) on delete cascade,
    credential_version bigint not null check (credential_version > 0),
    issued_at timestamptz not null default now(),
    expires_at timestamptz not null default now() + interval '10 minutes',
    consumed_at timestamptz,
    check (expires_at > issued_at and expires_at <= issued_at + interval '10 minutes'),
    check (consumed_at is null or consumed_at between issued_at and expires_at)
);
create index grants_by_user on day_planner.reset_grants(user_id);
create index grants_expiry on day_planner.reset_grants(expires_at);

-- A password or status change cannot leave usable sessions or reset grants.
create function day_planner.update_credentials() returns trigger
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
    if (new.id, new.username) is distinct from (old.id, old.username) then
        raise exception 'Account identity is immutable';
    end if;
    if (new.password_hash, new.account_status, new.credential_version)
        is distinct from (old.password_hash, old.account_status, old.credential_version) then
        new.credential_version := old.credential_version + 1;
        delete from day_planner.sessions where user_id = old.id;
        delete from day_planner.reset_grants where user_id = old.id;
    end if;
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
    return new;
end $$;
create trigger update_credentials before update on day_planner.users
    for each row execute function day_planner.update_credentials();

create table day_planner.login_limits (
    action text not null check (action in ('login','register','recover','reset','reauth')),
    bucket text not null check (bucket ~ '^[0-9a-f]{64}$'),
    started_at timestamptz not null default now(),
    attempts integer not null default 1 check (attempts between 1 and 1000000),
    primary key (action, bucket)
);
create index limits_expiry on day_planner.login_limits(started_at);

-- Each collection has its own account-scoped ID namespace.
create table day_planner.subjects (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    name text not null check (name = btrim(name) and length(name) between 1 and 100),
    color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
    icon text not null check (icon in ('atom','flask-conical','calculator','dna','book-open',
        'globe','landmark','languages','music','palette','code','brain','microscope',
        'graduation-cap','pencil','compass','briefcase','heart','star','folder')),
    sort_order integer not null default 0 check (sort_order >= 0),
    archived_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id,id)
);
create unique index subject_names on day_planner.subjects(user_id, lower(name));
create index subject_order on day_planner.subjects(user_id, sort_order, id);

create table day_planner.books (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    subject_id uuid not null,
    title text not null,
    author text default '',
    publisher text default '',
    sort_order integer default 0,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id),
    unique (user_id,subject_id,id),
    foreign key (user_id,subject_id) references day_planner.subjects(user_id,id)
);

create table day_planner.chapters (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    subject_id uuid not null,
    name text not null,
    status text default 'not_started',
    sort_order integer default 0,
    notes text default '',
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id),
    unique (user_id,subject_id,id),
    foreign key (user_id,subject_id) references day_planner.subjects(user_id,id)
);

create table day_planner.notes (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    text text not null,
    done boolean default false,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id)
);

create table day_planner.tasks (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    title text not null,
    subject_id uuid,
    chapter_id uuid,
    book_id uuid,
    category text default 'lecture',
    priority text default 'medium',
    status text default 'pending',
    date date not null,
    start_time text default '',
    end_time text default '',
    notes text default '',
    is_backlog boolean default false,
    original_date date,
    time_spent integer default 0,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id),
    check (subject_id is not null or
        (category is not distinct from 'others' and book_id is null and chapter_id is null)),
    foreign key (user_id,subject_id) references day_planner.subjects(user_id,id),
    foreign key (user_id,subject_id,book_id) references day_planner.books(user_id,subject_id,id)
        on delete set null (book_id),
    foreign key (user_id,subject_id,chapter_id) references day_planner.chapters(user_id,subject_id,id)
        on delete set null (chapter_id)
);
create index tasks_by_date on day_planner.tasks(user_id,date,id);
create index tasks_by_book on day_planner.tasks(user_id,subject_id,book_id);
create index tasks_by_chapter on day_planner.tasks(user_id,subject_id,chapter_id);

create function day_planner.runtime_status()
returns table (schema_version integer, maintenance boolean, signup_enabled boolean)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
    select d.schema_version, d.maintenance, d.signup_enabled
    from day_planner.deployment d where singleton
$$;

-- Bind requests to a live session digest, never to a caller-provided account UUID.
-- The server verifies the independent tab proof before calling bind_session.
create function day_planner.request_user() returns uuid
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
    select s.user_id from day_planner.sessions s
    join day_planner.users u on u.id = s.user_id and u.credential_version = s.credential_version
    join day_planner.deployment d on d.singleton and not d.maintenance and d.schema_version = 3
    where s.token_hash = current_setting('day_planner.session_hash',true)
      and current_setting('day_planner.transaction_id',true) = pg_current_xact_id_if_assigned()::text
      and s.expires_at > statement_timestamp() and u.account_status = 'active'
$$;

create function day_planner.bind_session(digest text) returns uuid
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
    perform set_config('day_planner.transaction_id', pg_current_xact_id()::text, true);
    perform set_config('day_planner.session_hash', coalesce(digest,''), true);
    return day_planner.request_user();
end $$;

create function day_planner.stamp() returns trigger
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
    if (new.user_id,new.id,new.created_at) is distinct from (old.user_id,old.id,old.created_at) then
        raise exception 'Record identity is immutable' using errcode = '23514';
    end if;
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
    return new;
end $$;

create function day_planner.require_active_subject() returns trigger
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
    if new.subject_id is null or (tg_op = 'UPDATE' and new.subject_id is not distinct from old.subject_id) then
        return new;
    end if;
    perform 1 from day_planner.subjects
        where user_id = new.user_id and id = new.subject_id and archived_at is null for share;
    if not found then
        raise exception 'Subject unavailable' using errcode = '23503';
    end if;
    return new;
end $$;

create function day_planner.bump_revision() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
    account uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
    update day_planner.state set revision = revision + 1 where user_id = account;
    -- Deleting the account itself cascades through state and the collections.
    if not found and exists (select from day_planner.users where id = account) then
        raise exception 'Missing account revision';
    end if;
    return null;
end $$;

do $$
declare
    t text;
    r text;
begin
    foreach t in array array['tasks','chapters','books','notes','subjects','state'] loop
        execute format('alter table day_planner.%I enable row level security',t);
        execute format('alter table day_planner.%I force row level security',t);
        -- Only the installation owner can maintain the schema and run definer triggers.
        execute format('create policy maintenance_owner on day_planner.%I to %I
            using (true) with check (true)', t, current_user);
        -- Restrictive ownership still applies if a future permissive policy is added.
        execute format('create policy owned_rows on day_planner.%I as restrictive to day_planner_v2
            using (user_id = (select day_planner.request_user()))
            with check (user_id = (select day_planner.request_user()))', t);
        execute format('create policy planner_access on day_planner.%I for select to day_planner_v2
            using (user_id = (select day_planner.request_user()))', t);
        if t <> 'state' then
            execute format('create policy planner_changes on day_planner.%I to day_planner_v2
                using (user_id = (select day_planner.request_user()))
                with check (user_id = (select day_planner.request_user()))', t);
            execute format('create trigger set_updated_at before update on day_planner.%I
                for each row execute function day_planner.stamp()', t);
            execute format('create trigger planner_revision after insert or update or delete on day_planner.%I
                for each row execute function day_planner.bump_revision()', t);
            if t in ('tasks','books','chapters') then
                execute format('create trigger active_subject before insert or update of subject_id
                    on day_planner.%I for each row execute function day_planner.require_active_subject()', t);
            end if;
        end if;
    end loop;

    -- Account, limiter, recovery and deployment tables have no direct runtime grants.
    revoke all on all tables in schema day_planner from public, day_planner_v2;
    foreach r in array array['anon','authenticated','service_role'] loop
        if exists (select from pg_roles where rolname = r) then
            execute format('revoke all on schema day_planner from %I', r);
            execute format('revoke all on all tables in schema day_planner from %I', r);
        end if;
    end loop;
end $$;

grant usage on schema day_planner to day_planner_v2;
grant select on day_planner.state to day_planner_v2;
grant select, insert, update, delete on day_planner.tasks, day_planner.books,
    day_planner.chapters, day_planner.notes, day_planner.subjects to day_planner_v2;

-- Keep maintenance changes ordered with active requests. Shared locks are
-- compatible across concurrent sign-ins and normal planner transactions.
create function day_planner.require_open(signup boolean) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
    perform from day_planner.deployment where singleton and schema_version = 3
        and not maintenance and (not signup or signup_enabled) for share;
    if not found then raise exception 'Service unavailable' using errcode = 'P0002'; end if;
end $$;

-- Keep revocation and session replacement ordered with planner operations.
-- Account operations use their own row locks, always taking the user first.
create function day_planner.lock_planner_session() returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
    perform from day_planner.sessions s
        where s.user_id=day_planner.request_user()
          and s.token_hash=current_setting('day_planner.session_hash',true)
          and s.expires_at > clock_timestamp() for share;
    return found;
end $$;

create function day_planner.allow_attempt(operation text, buckets text[]) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
    limits integer[] := case operation
        when 'register' then array[60,5,4]
        when 'recover' then array[120,10,5]
        else array[240,20,10] end;
    hits integer;
begin
    perform day_planner.require_open(operation='register');
    if cardinality(buckets) is distinct from 3 then return false; end if;
    for i in 1..3 loop
        insert into day_planner.login_limits as l (action,bucket) values (operation,buckets[i])
        on conflict (action,bucket) do update set
            attempts = case when l.started_at <= now() - interval '1 minute'
                then 1 else least(l.attempts + 1,1000000) end,
            started_at = case when l.started_at <= now() - interval '1 minute'
                then now() else l.started_at end
        returning attempts into hits;
        if hits > limits[i] then return false; end if;
    end loop;
    -- Bound cleanup work per admitted request.
    delete from day_planner.login_limits where ctid in
        (select ctid from day_planner.login_limits where started_at < now() - interval '1 hour'
         limit 100 for update skip locked);
    delete from day_planner.sessions where token_hash in
        (select token_hash from day_planner.sessions where expires_at <= now() limit 100 for update skip locked);
    delete from day_planner.reset_grants where token_hash in
        (select token_hash from day_planner.reset_grants where expires_at <= now() limit 100 for update skip locked);
    return true;
end $$;

-- Internal only. Callers hold the account lock or just created the row.
create function day_planner.replace_codes(account uuid, hashes text[]) returns void
language plpgsql set search_path = pg_catalog, pg_temp as $$
declare batch uuid := gen_random_uuid();
begin
    if cardinality(hashes) is distinct from 5 then raise exception 'Invalid recovery batch'; end if;
    delete from day_planner.reset_grants where user_id=account;
    delete from day_planner.recovery_codes where user_id=account;
    insert into day_planner.recovery_codes(user_id,batch_id,code_hash)
        select account,batch,h from unnest(hashes) h;
end $$;

create function day_planner.register_account(handle text, label text, verifier text, hashes text[])
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare account uuid;
begin
    perform day_planner.require_open(true);
    if handle='admin' then return false; end if;
    insert into day_planner.users(username,display_name,password_hash)
        values (handle,label,verifier) on conflict (username) do nothing returning id into account;
    if not found then return false; end if;
    perform day_planner.replace_codes(account,hashes);
    return true;
end $$;

create function day_planner.login_candidate(handle text)
returns table(account_id uuid, verifier text, version bigint)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
    perform day_planner.require_open(false);
    return query select id,password_hash,credential_version from day_planner.users
        where username=handle and account_status='active';
end $$;

create function day_planner.open_session(account uuid, expected bigint, token text, previous text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
    perform day_planner.require_open(false);
    -- Reject login if the account changed during password verification.
    update day_planner.users set last_login_at=now()
        where id=account and account_status='active' and credential_version=expected;
    if not found then return false; end if;
    delete from day_planner.sessions where token_hash=previous;
    insert into day_planner.sessions(user_id,token_hash,credential_version,expires_at)
        values (account,token,expected,now()+interval '12 hours');
    return true;
end $$;

create function day_planner.close_session(token text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
    delete from day_planner.sessions where token_hash=token
$$;

create function day_planner.session_details()
returns table(username text, display_name text, needs_codes boolean, remaining double precision)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
    select u.username,u.display_name,
        not exists (select from day_planner.recovery_codes r where r.user_id=u.id and r.consumed_at is null),
        extract(epoch from s.expires_at - statement_timestamp())::double precision
    from day_planner.users u join day_planner.sessions s on s.user_id=u.id
    where u.id=day_planner.request_user() and s.token_hash=current_setting('day_planner.session_hash',true)
$$;

create function day_planner.consume_code(handle text, candidate text, grant_hash text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare account uuid; version bigint;
begin
    perform day_planner.require_open(false);
    select id,credential_version into account,version from day_planner.users
        where username=handle and account_status='active' for update;
    if not found then return false; end if;
    update day_planner.recovery_codes set consumed_at=clock_timestamp()
        where user_id=account and code_hash=candidate and consumed_at is null;
    if not found then return false; end if;
    delete from day_planner.reset_grants where user_id=account;
    insert into day_planner.reset_grants(token_hash,user_id,credential_version)
        values (grant_hash,account,version);
    return true;
end $$;

create function day_planner.finish_reset(grant_hash text, verifier text, hashes text[])
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare account uuid; version bigint;
begin
    perform day_planner.require_open(false);
    select u.id,u.credential_version into account,version from day_planner.users u
        join day_planner.reset_grants g on u.id=g.user_id and u.credential_version=g.credential_version
        where u.account_status='active' and g.token_hash=grant_hash for update of u;
    if not found then return false; end if;
    delete from day_planner.reset_grants where token_hash=grant_hash and user_id=account
        and credential_version=version and expires_at>clock_timestamp() and consumed_at is null;
    if not found then return false; end if;
    update day_planner.users set password_hash=verifier,credential_version=version+1 where id=account;
    perform day_planner.replace_codes(account,hashes);
    return true;
end $$;

create function day_planner.my_sessions()
returns table(id uuid, created_at timestamptz, expires_at timestamptz, is_current boolean)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
    select s.id,s.created_at,s.expires_at,s.token_hash=current_setting('day_planner.session_hash',true)
    from day_planner.sessions s where s.user_id=day_planner.request_user()
        and s.expires_at>statement_timestamp() order by s.created_at desc
$$;

create function day_planner.change_name(label text) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
    update day_planner.users set display_name=label where id=day_planner.request_user();
    return found;
end $$;

-- All sensitive account mutations require a session rebound after password
-- verification and the exact verifier checked by the server.
create function day_planner.manage_account(operation text, expected text, replacement text,
        hashes text[], target_session uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare account uuid := day_planner.request_user();
begin
    perform from day_planner.users where id=account and password_hash=expected for update;
    if not found or account is distinct from day_planner.request_user() then return false; end if;
    case operation
        when 'password' then
            update day_planner.users set password_hash=replacement,
                credential_version=credential_version+1 where id=account;
            perform day_planner.replace_codes(account,hashes);
        when 'codes' then
            perform day_planner.replace_codes(account,hashes);
        when 'revoke' then
            delete from day_planner.sessions where user_id=account and id=target_session
                and token_hash<>current_setting('day_planner.session_hash',true);
            return found;
        when 'sign-out-all' then
            update day_planner.users set credential_version=credential_version+1 where id=account;
        when 'delete' then
            delete from day_planner.users where id=account;
        else return false;
    end case;
    return true;
end $$;

-- Limit execution to the functions the application calls, even when the
-- database has custom default privileges.
revoke all on all functions in schema day_planner from public, day_planner_v2;
do $$
declare r text;
begin
    foreach r in array array['anon','authenticated','service_role'] loop
        if exists (select from pg_roles where rolname=r) then
            execute format('revoke all on all functions in schema day_planner from %I',r);
        end if;
    end loop;
end $$;
grant execute on function day_planner.runtime_status(),day_planner.bind_session(text),
    day_planner.require_open(boolean),day_planner.lock_planner_session(),
    day_planner.request_user(),day_planner.session_details(),day_planner.my_sessions(),
    day_planner.change_name(text),day_planner.manage_account(text,text,text,text[],uuid),
    day_planner.allow_attempt(text,text[]),day_planner.register_account(text,text,text,text[]),
    day_planner.login_candidate(text),day_planner.open_session(uuid,bigint,text,text),
    day_planner.close_session(text),day_planner.consume_code(text,text,text),
    day_planner.finish_reset(text,text,text[]) to day_planner_v2;
