-- Follow DEPLOYMENT.md after checking schema 3 and maintenance. Execute this
-- whole file once as postgres. Save one_time_password privately before closing.
-- Do not include the result in logs, screenshots or support requests.
-- This changes the runtime role password and invalidates all sessions.
-- Planner account passwords stay unchanged.
-- Existing database connections may persist until disconnected.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(190713, 2);
create or replace function pg_temp.issue_planner_password() returns text
language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
    secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
    if not exists (select from day_planner.deployment where schema_version = 3 and maintenance)
        or not exists (select from pg_roles r where rolname='day_planner_v2'
            and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolinherit or rolreplication)
            and not exists (select from pg_auth_members where member = r.oid))
        or has_schema_privilege('day_planner_v2','day_planner','CREATE')
        or has_table_privilege('day_planner_v2','day_planner.users','SELECT')
    then
        raise exception 'Expected schema v3 in maintenance and a restricted runtime role';
    end if;
    execute format('alter role day_planner_v2 login password %L', secret);
    delete from day_planner.sessions;
    delete from day_planner.reset_grants;
    return secret;
end $$;
select pg_temp.issue_planner_password() as one_time_password;
commit;
