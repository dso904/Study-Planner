-- Install only after owner import, so backfill never changes a timestamp or revision.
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
    join day_planner.deployment d on d.singleton and not d.maintenance and d.schema_version = 2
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

    -- Account, limiter, recovery and migration tables have no direct runtime grants.
    revoke all on all tables in schema day_planner from public, day_planner_v2;
    revoke all on all functions in schema day_planner from public, day_planner_v2;
    foreach r in array array['anon','authenticated','service_role','day_planner_app'] loop
        if exists (select from pg_roles where rolname = r) then
            execute format('revoke all on schema day_planner from %I', r);
            execute format('revoke all on all tables in schema day_planner from %I', r);
            execute format('revoke all on all functions in schema day_planner from %I', r);
        end if;
    end loop;
end $$;

grant usage on schema day_planner to day_planner_v2;
grant execute on function day_planner.runtime_status(), day_planner.request_user(),
    day_planner.bind_session(text) to day_planner_v2;
grant select on day_planner.state to day_planner_v2;
grant select, insert, update, delete on day_planner.tasks, day_planner.books,
    day_planner.chapters, day_planner.notes, day_planner.subjects to day_planner_v2;
