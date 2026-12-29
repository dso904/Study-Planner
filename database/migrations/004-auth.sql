-- Schema 3. Executed under the migration lock and in maintenance only.
-- Server-side password checks use per-account scrypt verifiers. No table access
-- is granted on accounts, proofs, rate limits or credentials.
do $$
begin
    if not exists (select from day_planner.deployment where singleton and maintenance
            and not signup_enabled and schema_version = 2) then
        raise exception 'Expected schema 2 in maintenance';
    end if;
end $$;

create or replace function day_planner.request_user() returns uuid
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
    select s.user_id from day_planner.sessions s
    join day_planner.users u on u.id = s.user_id and u.credential_version = s.credential_version
    join day_planner.deployment d on d.singleton and not d.maintenance and d.schema_version = 3
    where s.token_hash = current_setting('day_planner.session_hash',true)
      and current_setting('day_planner.transaction_id',true) = pg_current_xact_id_if_assigned()::text
      and s.expires_at > statement_timestamp() and u.account_status = 'active'
$$;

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

-- Future functions must be granted explicitly, including on Supabase projects
-- with nonstandard default privileges.
revoke all on all functions in schema day_planner from public, day_planner_v2;
do $$
declare r text;
begin
    foreach r in array array['anon','authenticated','service_role','day_planner_app'] loop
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

update day_planner.deployment set schema_version=3 where singleton;
