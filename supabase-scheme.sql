-- Retired single-account entry point. Installation and upgrade must use the
-- same transactional runner, including the owner import on existing databases.
-- Use npm run db:migrate -- --status, then --fresh or --upgrade as applicable.
do $$
begin
    raise exception 'Use scripts/migrate.mjs. Direct SQL bootstrap is disabled for schema v2.';
end $$;
