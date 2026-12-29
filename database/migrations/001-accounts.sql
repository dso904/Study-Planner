-- The runner owns the transaction. Only run against an empty destination.
create role day_planner_v2 nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema day_planner;
revoke all on schema day_planner from public;

-- A durable installation identity survives password changes and account deletion.
create table day_planner.deployment (
    singleton boolean primary key default true check (singleton),
    installation_id uuid unique not null default gen_random_uuid(),
    schema_version integer not null check (schema_version > 0),
    source text not null check (source in ('fresh', 'public', 'private')),
    imported_owner uuid,
    installed_at timestamptz not null default now(),
    maintenance boolean not null default true,
    signup_enabled boolean not null default false,
    check (not maintenance or not signup_enabled),
    check ((source = 'fresh') = (imported_owner is null))
);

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
    if new.username = 'admin' and not exists (
        select from day_planner.deployment where imported_owner = new.id
    ) then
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

create table day_planner.unresolved_links (
    task_id uuid, field text, original_value text, primary key (task_id, field)
);
