// Shared by the owner rollout gate and the runtime configuration probe.
// The database command runs this before opening access, while the deployment row is locked.
const callable = [
    'runtime_status','bind_session','require_open','lock_planner_session','request_user',
    'session_details','my_sessions','change_name','manage_account','allow_attempt',
    'register_account','login_candidate','open_session','close_session','consume_code','finish_reset',
];

export async function verifyPrivileges(db) {
    const { rows:[result] } = await db.query(`
        with functions as (
            select p.*,has_function_privilege('day_planner_v2',p.oid,'EXECUTE') as callable
            from pg_proc p where p.pronamespace='day_planner'::regnamespace
        )
        select
            (select count(*)=$2 and count(distinct proname)=$2 from functions
                where callable and proname::text=any($1::text[]))
            and not exists(select from functions f where
                (callable and not proname::text=any($1::text[]))
                or proowner <> 'postgres'::regrole
                or not coalesce('search_path=pg_catalog, pg_temp'=any(proconfig),false)
                or exists (select from aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a
                    where a.grantee=0 and a.privilege_type='EXECUTE')) as function_privileges,
            not exists(select from pg_roles r
                where rolname in ('anon','authenticated','service_role')
                    and has_schema_privilege(r.oid,'day_planner','USAGE,CREATE')) as api_roles_denied,
            not exists (select from pg_namespace n, lateral aclexplode(n.nspacl) a
                where n.nspname='day_planner' and a.grantee not in (n.nspowner,'day_planner_v2'::regrole::oid)
                  and a.privilege_type in ('USAGE','CREATE')) as schema_grants,
            has_schema_privilege('day_planner_v2','day_planner','USAGE')
                and not has_schema_privilege('day_planner_v2','day_planner','CREATE')
                and not exists (select from pg_class c
                    where c.relnamespace='day_planner'::regnamespace and c.relkind='r'
                    and (c.relowner <> 'postgres'::regrole or
                        has_table_privilege('day_planner_v2',c.oid,'TRUNCATE,REFERENCES,TRIGGER') or
                        case when c.relname in ('tasks','subjects','books','chapters','notes') then
                            not (c.relrowsecurity and c.relforcerowsecurity and exists (
                                select from pg_policy p where p.polrelid=c.oid and not p.polpermissive
                                    and p.polcmd='*' and p.polname='owned_rows' and p.polqual is not null
                                    and p.polwithcheck is not null and 'day_planner_v2'::regrole::oid=any(p.polroles)))
                        when c.relname='state' then has_any_column_privilege('day_planner_v2',c.oid,'INSERT,UPDATE')
                            or has_table_privilege('day_planner_v2',c.oid,'DELETE')
                        else has_any_column_privilege('day_planner_v2',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
                            or has_table_privilege('day_planner_v2',c.oid,'DELETE') end)) as table_privileges
    `,[callable,callable.length]);
    return result;
}
