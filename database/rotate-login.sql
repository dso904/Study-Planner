-- Run privately after supabase-scheme.sql. Each run changes the password.
-- Copy the one-time result into the database URL in your secret store.
-- Existing connections may remain open until disconnected.
create or replace function pg_temp.issue_planner_password() returns text
language plpgsql set search_path = pg_catalog as $$
declare
    secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
    if not exists (select from pg_roles where rolname='day_planner_app'
        and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolinherit)) then
        raise exception 'Expected a restricted planner role';
    end if;
    execute format('alter role day_planner_app login password %L', secret);
    delete from day_planner.sessions;
    return secret;
end $$;
select pg_temp.issue_planner_password() as one_time_password;
