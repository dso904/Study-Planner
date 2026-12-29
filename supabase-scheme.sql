-- Retired single-account entry point. Installation and upgrade must use the
-- same transactional runner, including the owner import on existing databases.
-- Follow DEPLOYMENT.md. Inspect --status first. Version 3 uses day_planner_v2.
-- Do not paste individual migration files into a hosted SQL editor.
do $$
begin
    raise exception 'Use scripts/migrate.mjs. Direct SQL bootstrap is disabled.';
end $$;
