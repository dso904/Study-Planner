# Day Planner deployment and migration

**Start here if you already use Day Planner.** Keep your existing Supabase project, your original `PLANNER_PASSWORD_HASH` and your planner password. Inspect the database before selecting an operation. Use `--upgrade` for a recognized single-user installation. **Never choose `--fresh` to solve a failed upgrade.**

[Before the push](#1-before-the-push) · [Owner shell](#2-prepare-the-owner-shell) · [Choose the path](#3-identify-the-source) · [Migration](#5-run-one-migration) · [Restore drill](#6-prove-the-backup-restores) · [Vercel](#9-configure-vercel) · [Open access](#10-open-access-in-order) · [Rollback](#rollback-and-incident-response) · [Troubleshooting](#troubleshooting)

## What has already happened

Phase 9 rehearsed migration, backup restoration, real PostgreSQL transactions, account isolation and browser flows **on disposable local infrastructure**. Phase 10 captured new previews with fictional data. Vercel reported a successful Production deployment for the Phase 9 commit `eeef936`. See the [public verification record](REPORT.md#vercel-verification).

**Your next step is to check the installation status.** Preserve your existing verifier first. Follow the appropriate path below. Skip completed operations once you have verified their results. The Phase 10 verification covered public Vercel behavior only. Hosted Supabase was outside its scope. A working homepage alone cannot establish whether your data has migrated.

## 1. Before the push

1. Open the current Vercel project. In **Deployments** record the current commit and the last known working single-user release. Record its environment configuration privately, including the original verifier, restricted database URL and any CA certificate. Keep the old release and matching settings for rollback. Use an existing private backup if a secret is masked. If a legacy owner verifier is missing, **stop before upgrade**.
2. In Supabase record the intended project reference, region and PostgreSQL version. For an existing planner, verify this is the project holding the original records. For a new installation, create a separate project and save its database password in a password manager. Leave `day_planner` out of the Data API exposed schemas. The application uses SQL through the server.
3. Use a clean, trusted checkout on a private machine. Install [Node.js 24](https://nodejs.org/en/download), [PostgreSQL for Windows](https://www.postgresql.org/download/windows/) with client tools, and PowerShell. PostgreSQL 15 or newer is required. Prefer matching client and server major versions. An older `pg_dump` cannot dump a newer server. Add the PostgreSQL `bin` directory to your user PATH and reopen PowerShell. See [pg_dump compatibility](https://www.postgresql.org/docs/current/app-pgdump.html).
4. At the repository root, before loading any secrets, run the commands below. Stop on any failure. The integration suite has [extra local prerequisites](REPORT.md#reproduce-the-checks).

```powershell
node --version
npm.cmd --version
pg_dump --version
pg_restore --version
psql --version
npm.cmd ci
npm.cmd run check
npm.cmd audit
npm.cmd run test:integration
npm.cmd run db:migrate -- --help
```

5. Review the GitHub Desktop change list. Include all migrations, scripts, tests, the lockfile and documentation. Exclude actual `.env` files, certificates, dumps and recovery codes. Commit locally. Before pushing to a production branch, check **Settings → Git**, deployment protection and the environments on each branch. Keep untrusted builds and previews disconnected from production. A push can cause a deployment. Use the cutover sequence below.
6. Agree on a maintenance window. Have a recent independent backup and a way to recover it on a separate target. The runner also creates a planner-only archive on upgrade. Neither that archive nor a Git commit includes all project settings, global roles or passwords.

### Credentials and where they belong

| Value | Where it belongs | Purpose |
| --- | --- | --- |
| Existing planner username and password | Owner's password manager and login form | Imported account is `admin`. No reset is required by migration. |
| `PLANNER_PASSWORD_HASH` | Owner shell, legacy import only | Original full `v1.` verifier from the protected single-account version. It is sensitive. |
| `PLANNER_MIGRATION_URL` | Owner shell only | Privileged `postgres` direct or session-mode connection |
| `PLANNER_MIGRATION_CA_FILE` | Owner shell only, when needed | Absolute path to a trusted CA bundle for both migration and dump |
| `PLANNER_BACKUP_DIR` | Owner shell only | Existing absolute private directory outside the repository |
| `PLANNER_INSTALLATION_ID` | Owner shell only | UUID returned by `--status` after installation. Different from the Supabase project reference. |
| `PLANNER_DATABASE_URL` | Restricted runtime only | New database role and its own credential |
| `PLANNER_SESSION_SECRET` | Restricted runtime only | 64 lowercase hex characters, shared across instances for one installation |
| `PLANNER_DATABASE_CA` | Runtime when needed | Trusted PEM content, with line breaks represented by literal `\n` |
| `PLANNER_MAINTENANCE` and `PLANNER_SIGNUP_ENABLED` | Separate owner and runtime environments | Use the exact values specified at each stage |

Never put owner credentials in a Vercel project, a client bundle, a command argument or a tracked file. Never prefix planner or Supabase settings with `NEXT_PUBLIC_`. The application rejects those public prefixes. No Supabase anon key, service role key, email provider or OTP secret is required.

## 2. Prepare the owner shell

Open a **new private PowerShell window A** at the repository root. Do not use a logged terminal or a shared screen. The migration CLI reads the current process environment. It does not load `.env.local`.

In Supabase use **Connect** for the exact host, project reference and port. Use one of the following URL shapes for the owner. Replace the bracketed fields privately, percent-encode special characters in the password component only, and omit query strings and fragments.

```text
postgresql://postgres:<encoded-password>@db.<project-ref>.supabase.co:5432/postgres
postgresql://postgres.<project-ref>:<encoded-password>@<pooler-host>:5432/postgres
```

The first uses the direct database host, which may require IPv6. The second uses the shared session pooler for IPv4 networks. The pooler host ends in `.pooler.supabase.com`. Never run migrations over transaction mode. See [Supabase connection modes and TLS](https://supabase.com/docs/guides/database/connecting-to-postgres).

```powershell
function Read-PlannerPrivateValue([string]$Prompt) {
    $value = Read-Host $Prompt -AsSecureString
    return [System.Net.NetworkCredential]::new('', $value).Password
}
$env:PLANNER_MIGRATION_URL = Read-PlannerPrivateValue 'Owner URL'
$env:PLANNER_MAINTENANCE = '1'
$env:PLANNER_SIGNUP_ENABLED = '0'
$env:PLANNER_BACKUP_DIR = Read-Host 'Absolute path to a private backup folder outside the checkout'
New-Item -ItemType Directory -Force -Path $env:PLANNER_BACKUP_DIR | Out-Null
```

Use an access-restricted, encrypted folder outside cloud sync. The helper hides input and keeps pasted values out of command history. The running process and child processes can still read their environment. Close this shell when finished.

**Certificate verification.** Hosted Node connections require certificate and hostname verification. The migration backup also uses libpq `verify-full`. From Supabase **Database settings → SSL configuration**, download the server root certificate when required for the selected endpoint. Verify the issuer for the actual host. A pooler may use a different chain from the direct server. Provide a trusted PEM bundle for that endpoint if the default trust stores are insufficient.

```powershell
# Optional in window A. Use the absolute path, not the PEM text.
$env:PLANNER_MIGRATION_CA_FILE = Read-Host 'Path to trusted root CA bundle'
```

If Node connects and `pg_dump` fails, check libpq's CA file as well. Do not disable TLS, set `NODE_TLS_REJECT_UNAUTHORIZED=0` or add URL parameters. See [PostgreSQL TLS verification](https://www.postgresql.org/docs/current/libpq-ssl.html).

## 3. Identify the source

In window A, run the read-only discovery command before making changes.

```powershell
npm.cmd run db:migrate -- --status
if ($LASTEXITCODE -ne 0) { throw 'Stop and inspect the source' }
```

| Result | Action |
| --- | --- |
| `Detected source: private` | Existing single-user schema. Follow the legacy upgrade path. |
| `Detected source: public` | Historical public tables. Upgrade requires a compatible original verifier. If the old build used only a shared header or plaintext password, stop and obtain a supported conversion plan. |
| `Detected source: fresh` | Proceed only if you deliberately selected a new, empty planner target. If expecting existing records, stop and recheck the project. |
| `Installation … version 2 …` | Intermediate multi-user schema. Use the update path. |
| `Installation … version 3 …` | Already installed. Record the UUID and both flags. Reconcile first. Skip installation and preserve valid runtime credentials. |
| Anything else, unexpected counts or a nonzero exit | Keep writes closed. Diagnose the target, version, roles, mixed copies or unknown schema objects before changing anything. |

For an installed target only, use the UUID from the intended database.

```powershell
$env:PLANNER_INSTALLATION_ID = Read-Host 'Installation UUID from status'
```

## 4. Freeze writes and record a baseline

Changing variables in window A **does not stop the running application**.

- **Legacy install.** Let current saves finish and close all clients. Restrict access to all old deployments, aliases and integrations. If your project supports it, enable protection for all deployments during the maintenance window. Check from a signed-out browser. Standard Protection can leave production domains public. For public legacy tables also stop direct Data API writers. If you cannot reliably stop writes, postpone the cutover. See [Vercel deployment protection](https://vercel.com/docs/deployment-protection).
- **Already installed.** With the matching installation ID, run `npm.cmd run db:migrate -- --maintenance`, then `--status`. Confirm `maintenance true signup false`. Put the runtime in `1/0` maintenance as well. If you only inspected a healthy v3 install and have no maintenance work, leave it running.
- **Fresh.** Keep registration closed. There is no previous user to import.

For legacy installations, in a private Supabase **SQL Editor** session as the database owner, record the counts below before migration. Replace all four `day_planner.` prefixes with `public.` only when status identified `public`. Keep a few familiar IDs, timestamps, task links and dates privately for comparison. Never paste row contents into tickets or documentation.

```sql
select 'tasks' as collection, count(*) as rows from day_planner.tasks
union all select 'books', count(*) from day_planner.books
union all select 'chapters', count(*) from day_planner.chapters
union all select 'notes', count(*) from day_planner.notes;
```

Take the final independent backup after writes have drained. Record its time, the project reference, source type and corresponding release. Keep all old clients blocked through reconciliation.

## 5. Run one migration

**A. Existing private or public planner.** In window A supply the original verifier exactly as stored, without an assignment prefix, quotes or spaces. Do not generate a new session secret in its place.

```powershell
$env:PLANNER_PASSWORD_HASH = Read-PlannerPrivateValue 'Original PLANNER_PASSWORD_HASH'
try {
    npm.cmd run db:migrate -- --upgrade
    if ($LASTEXITCODE -ne 0) { throw 'Upgrade stopped. Keep access closed.' }
} finally {
    Remove-Item Env:PLANNER_PASSWORD_HASH -ErrorAction SilentlyContinue
}
```

The runner locks the source, takes a custom archive, stages the original tables, creates the owner, maps the five historical subjects to editable rows and checks IDs, relationships, fields, timestamps and archived link values. It retires the staged source only after reconciliation in the same transaction. Unrecognized subjects or schema drift stop the operation. Old sessions are discarded.

**B. Brand-new project only.** Run `npm.cmd run db:migrate -- --fresh`. There is no imported owner, sample data, default password or initial account. The username `admin` remains reserved.

**C. Intermediate schema version 2 only.** With maintenance confirmed, the installation UUID and backup directory set, run `npm.cmd run db:migrate -- --update`. This backs up the intermediate schema and applies its account upgrade.

**After the selected command**, check its exit code and run discovery again. Never proceed on an ambiguous result.

```powershell
npm.cmd run db:migrate -- --status
if ($LASTEXITCODE -ne 0) { throw 'Cannot confirm installation' }
$env:PLANNER_INSTALLATION_ID = Read-Host 'Confirmed installation UUID'
```

Expect `Installation <uuid> version 3 maintenance true signup false` after a new installation, upgrade or update. Preserve this UUID privately. On an interruption, inspect status before retrying. A completed import does not need to be rerun. Never paste the retired `supabase-scheme.sql`, individual migration files or test fixtures into production.

## 6. Prove the backup restores

Skip only for a fresh installation. For `--upgrade` or `--update`, find the new `day-planner-<timestamp>` folder under `PLANNER_BACKUP_DIR`. It should contain `before-upgrade.dump`. Public imports also include `before-restore.sql`. Retain both together. The runner lists the archive contents. The restore below proves the archive can actually be read.

Use a **separate, newly initialized local PostgreSQL cluster** containing no other databases of value. Keep it private, listening on loopback, with password authentication. Run the following in a new PowerShell window with no remote connection settings. Use a unique empty directory and a free local port. Choose a temporary password at the prompt. Use only archives you created and trust. See [PostgreSQL restore options](https://www.postgresql.org/docs/current/app-pgrestore.html).

```powershell
$archive = Read-Host 'Absolute path to the timestamped archive folder'
$dump = Join-Path $archive 'before-upgrade.dump'
$dependency = Join-Path $archive 'before-restore.sql'
if (-not (Test-Path -LiteralPath $dump -PathType Leaf)) { throw 'Missing backup' }
Get-FileHash -Algorithm SHA256 -LiteralPath $dump
pg_restore --list $dump
if ($LASTEXITCODE -ne 0) { throw 'Invalid archive' }

$cluster = Join-Path $env:LOCALAPPDATA ('PlannerRestore-' + [guid]::NewGuid())
$port = '55439'
initdb -D $cluster -U postgres -W -A scram-sha-256 -E UTF8
if ($LASTEXITCODE -ne 0) { throw 'Initialization failed' }
pg_ctl -D $cluster -l (Join-Path $cluster 'restore.log') -o "-h 127.0.0.1 -p $port" -w start
if ($LASTEXITCODE -ne 0) { throw 'Local cluster did not start' }
$localArgs = @('-h','127.0.0.1','-p',$port,'-U','postgres','-d','postgres')
psql @localArgs -X -v ON_ERROR_STOP=1 -c 'select current_database(), inet_server_addr(), inet_server_port(), current_user;'
```

**Verify the address is `127.0.0.1` and the port matches the cluster you just started.** Provision the roles referenced by the source archive as local placeholders. Typical names are shown below. Match additional grantees if present. For a public import, confirm the dependency file exists before proceeding.

```powershell
psql @localArgs -X -v ON_ERROR_STOP=1 -c 'create role anon nologin; create role authenticated nologin; create role service_role nologin; create role day_planner_app nologin noinherit; create role day_planner_v2 nologin noinherit;'
if ($LASTEXITCODE -ne 0) { throw 'Source role setup failed' }
if (Test-Path -LiteralPath $dependency) {
    psql @localArgs -X -v ON_ERROR_STOP=1 -f $dependency
    if ($LASTEXITCODE -ne 0) { throw 'Restore dependency failed' }
}
pg_restore @localArgs --exit-on-error --single-transaction $dump
if ($LASTEXITCODE -ne 0) { throw 'Restore failed. Keep production closed.' }
psql @localArgs -X
```

At the local `psql` prompt, repeat the original count query with the source schema. Compare representative IDs, dates, notes and links against the baseline. For a version 2 archive, compare all accounts, subjects and state as well. Type `\q` to exit. Stop the **local** cluster even if the drill failed.

```powershell
pg_ctl -D $cluster -m fast -w stop
```

Keep the original archive and its checksum protected. The local copy contains real private data. Securely retire the temporary copy after the drill according to your backup policy. If the restore or comparison fails, stop. Diagnose on a new isolated target. Never use `--clean` on the live database.

## 7. Reconcile the migrated data

Run the following read-only SQL in the **intended Supabase project** before opening access. For a single-user upgrade expect one account, one state row, five editable subjects and the four original collection counts. For `fresh` expect zero throughout. For a v2 update compare with the pre-update counts instead.

```sql
select schema_version, source, maintenance, signup_enabled,
       exists (select from day_planner.users u
               where u.id=d.imported_owner and u.username='admin') as owner_matches
from day_planner.deployment d;

select 'users' as collection, count(*) as rows from day_planner.users
union all select 'state', count(*) from day_planner.state
union all select 'subjects', count(*) from day_planner.subjects
union all select 'tasks', count(*) from day_planner.tasks
union all select 'books', count(*) from day_planner.books
union all select 'chapters', count(*) from day_planner.chapters
union all select 'notes', count(*) from day_planner.notes;

select field, count(*) from day_planner.unresolved_links group by field;
```

For a legacy import, `owner_matches` must be true. Run this additional query **before any other account exists**. Expect zero.

```sql
select count(*) as unexpected_owners
from (
  select user_id from day_planner.subjects
  union all select user_id from day_planner.tasks
  union all select user_id from day_planner.books
  union all select user_id from day_planner.chapters
  union all select user_id from day_planner.notes
  union all select user_id from day_planner.state
) r cross join day_planner.deployment d
where r.user_id is distinct from d.imported_owner;
```

An archived link may be a missing or mismatched book or chapter, an older display label, or a previously archived value. Review each exception privately against the backup. Do not map unknown IDs by guessing. Stop on unexplained differences. The runner compares full records in the transaction, including microsecond timestamps.

## 8. Issue the runtime credentials

For a new install or migration, confirm schema 3 and maintenance first. In the correct project's private SQL Editor as `postgres`, execute the **entire** [rotation script](database/rotate-login.sql) once. Alternatively execute the file in a trusted owner `psql` session. Capture the returned `one_time_password` into your password manager. It enables login for `day_planner_v2`. Rotation clears all app sessions and reset grants. It leaves planner passwords unchanged. If the result was lost, repeat only in maintenance and use the latest value. Existing pooled connections can persist. Drain them when retiring a credential.

For an already functioning v3 installation, reuse its credentials unless deliberately rotating. Avoid changing session secrets on every deployment.

Open **window B**, a new private runtime terminal, with no owner variables. Generate the session secret once.

```powershell
npm.cmd run auth:generate
```

Save only the value after the equals sign. This creates a signing key for the server, independent of user passwords. In Supabase **Connect**, select the shared **transaction pooler**, copy the actual host and project reference, and change the role and password components to the newly issued ones.

```text
postgresql://day_planner_v2.<project-ref>:<one_time_password>@<pooler-host>:6543/postgres
```

Use this URL only on trusted servers. A password generated by the SQL script is already hexadecimal. No query parameters are accepted. If a custom runtime CA is necessary, supply the trusted PEM **content** for the pooler. A path on your computer is unusable by a Vercel function.

### Check the runtime privately

For production checks, use temporary process variables in window B. Define `Read-PlannerPrivateValue` again using just the function from step 2. Running the script directly avoids loading an old `.env.local`.

```powershell
$env:PLANNER_DATABASE_URL = Read-PlannerPrivateValue 'Restricted runtime URL'
$env:PLANNER_SESSION_SECRET = Read-PlannerPrivateValue 'Session secret'
$env:PLANNER_MAINTENANCE = '1'
$env:PLANNER_SIGNUP_ENABLED = '0'
# Only if required, using the correct local CA file for this host
# $env:PLANNER_DATABASE_CA = Get-Content -LiteralPath 'C:\private\pooler-ca.pem' -Raw
node scripts/check-config.mjs
if ($LASTEXITCODE -ne 0) { throw 'Runtime settings rejected' }
node scripts/check-config.mjs --online
if ($LASTEXITCODE -ne 0) { throw 'Database checks failed' }
```

The offline command validates configuration and URL shape. The online command checks the installed version, role, switches, privileges, forced row policies, triggers and absence of an ambient session in a read-only transaction. Require **PASS** on every check. The script cannot attest to what a Vercel deployment actually loaded.

## 9. Configure Vercel

1. Open **Vercel → existing project → Settings**. For a fresh project, import the GitHub repository, select Next.js with the repository root, and configure production settings before enabling access. Use [Node.js 24.x](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), the lockfile and the default Next.js build. No static export, migration, backup or integration suite belongs in a Vercel build.
2. In **Environment Variables** set the five runtime entries below for **Production** only. Use separate credentials and a different database for previews, or leave private preview features unconfigured. Remove obsolete runtime `PLANNER_PASSWORD_HASH` only after preserving it privately. Remove old public planner/Supabase settings. Do not copy any migration variables to Vercel.
3. Keep deployment access restricted. Publish the reviewed commit including the Phase 9 fixes. Select **Deployments**, verify the exact commit and wait for **Ready**. Check build and function logs for failures without printing request bodies, secrets or private records. Confirm which deployment is **Current** and which domains point to it.
4. Rebuild or redeploy with the intended variables after every environment change. Old immutable builds can retain prior settings. Keep old URLs restricted and drain old clients. Promotion alone does not disable the previous deployment. See [environment variables](https://vercel.com/docs/environment-variables), [promotion](https://vercel.com/docs/deployments/promoting-a-deployment) and [protection scope](https://vercel.com/docs/deployment-protection).

| Production variable | Initial value |
| --- | --- |
| `PLANNER_DATABASE_URL` | Restricted transaction pooler URL from step 8 |
| `PLANNER_SESSION_SECRET` | Private signing secret |
| `PLANNER_MAINTENANCE` | `1` |
| `PLANNER_SIGNUP_ENABLED` | `0` |
| `PLANNER_DATABASE_CA` | Optional PEM string with literal `\n` separators, otherwise omit |

Visit the intended production domain while authorized. Confirm the homepage and demo work and account access stays closed. A redirect from a generated deployment URL to Vercel sign-in verifies deployment protection only. A successful build and public HTML do not verify the live database.

## 10. Open access in order

Two independent gates must agree. Window A changes the database. Window B checks with the same runtime values you set on Vercel. Updating window B has no effect on Vercel.

| Stage | Database command in A | Runtime maintenance / signup in B and Vercel |
| --- | --- | --- |
| Closed | `npm.cmd run db:migrate -- --maintenance` | `1` / `0` |
| Existing accounts | `npm.cmd run db:migrate -- --owner-access` | `0` / `0` |
| Registration open | `npm.cmd run db:migrate -- --enable-signup` | `0` / `1` |

1. After successful reconciliation, run the **existing accounts** command in A. Run `npm.cmd run db:migrate -- --status` and check the UUID, version and flags. In B set `$env:PLANNER_MAINTENANCE = '0'`, keep signup at `0` and run `node scripts/check-config.mjs --online`. Set the matching values in Vercel and deploy again. The command allows **all existing accounts**. Use deployment protection for a private owner check.
2. **Migrated owner** — sign in with `admin` and your original planner password. Check the previous week, a few dated tasks, notes, books, chapters, backlogs and historical progress. Verify imported subjects can be customized. In Settings choose **Set up recovery codes**, confirm your password and store all five codes privately. This is a new write. Preserve it during any later recovery.
3. **Fresh installation** — no account exists yet. With deployment access still restricted, complete step 4 and register the first account with a non-reserved username. Save the codes, log in and create a subject and task. If you want an invitation-only period, close registration again with the existing-accounts command and the matching runtime settings. There is no built-in invitation flow or privileged planner administrator.
4. **When ready to register users**, ensure the only active runtime is the reviewed build. Run the registration-open command in A, check status, set `$env:PLANNER_SIGNUP_ENABLED = '1'` in B and repeat the online check. Set Production to `0/1` and redeploy. Verify the target commit and production domain again. Keep protection in place until the short smoke check below passes.
5. **Smoke check** — use two separate browser profiles with controlled accounts. Confirm a new planner is empty. Add a temporary subject, note and task in one and verify the other remains unchanged. Log in on a second device as the same test account and check saved edits propagate. Test recovery with a disposable account only. Confirm sign-out and permanent deletion affect only that test account. Never use a real owner's last code for a test.
6. Remove temporary access restrictions only for the intended public domain. Confirm public homepage, demo, signup and login in a signed-out browser. Keep previews isolated. Monitor 401, 429 and 503 rates, connection saturation, function failures and unexpected count changes. Retire the old runtime credential and any historically exposed keys after securing the rollback path. Close the private terminal windows and clear clipboard history.

**To pause signup later**, run `--owner-access` while already open, then match the runtime flags and redeploy. To freeze all writes, use `--maintenance`. Do not use `--owner-access` during an incident that requires a full freeze.

## Rollback and incident response

**Stop access first.** Block external traffic, disable signup and drain older instances. If schema 3 is installed, use `--maintenance` and confirm its result. If that fails, keep access blocked at the hosting layer. Save the current database state separately before any repair. Record the exact release and timestamps without user content.

- **Interrupted or failed migration.** Check `--status` first. If the original source remains, inspect the cause and verify the original counts before retrying. An uncommitted installation rolls back transactionally. A network failure during commit can leave a completed install even if the terminal shows an error. Never infer success or failure from the presence of a dump.
- **Committed, no new writes.** Prefer fixing the compatible build under maintenance. If reverting is essential, restore the verified pre-upgrade archive to a separate clean target with matching roles, dependencies and permissions. Reconcile it against the frozen baseline. Pair it with the matching previous release, credentials, certificate and network restrictions. Validate that pair privately before moving traffic. Keep the migrated database intact. Do not restore a legacy public-header implementation to public service.
- **Any new write, account, recovery code or password change.** Keep the service closed. Preserve all newer records and credential changes. Repair forward on schema 3 or reconcile isolated copies before switching. A stale restore could undo revocations or erase a new user's data. Do not point old single-user code at this database. A Vercel rollback only changes which application serves requests.
- **Possible disclosure.** Close access, restrict old deployments and revoke affected credentials. Rotate the runtime password under maintenance and replace any compromised signing secret. Drain existing connections and redeploy with matching settings before reopening. Investigate privately and preserve audit evidence.

## Local development

For the public demo alone, run `npm.cmd run dev` from a clean checkout. For accounts, start a **dedicated disposable** local PostgreSQL 15+ cluster with password authentication, listening on loopback. Use database `postgres` and this URL shape in the owner shell.

```text
postgresql://postgres:<encoded-password>@127.0.0.1:<port>/postgres
```

Follow the fresh path, run the whole rotation script locally, then run `--owner-access` followed by `--enable-signup` with the local installation UUID. In a separate shell use a new local session secret. Only create `.env.local` if it does not already exist.

```powershell
if (-not (Test-Path -LiteralPath '.env.local')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
}
```

Edit it privately. Use `postgresql://day_planner_v2:<new-password>@127.0.0.1:<port>/postgres`, the local secret and flags `0/1`. Run `npm.cmd run config:check` and confirm the target is local **before** `npm.cmd run config:check -- --online`. Then run `npm.cmd run dev` and open [localhost:3000](http://localhost:3000). Hosted Vercel runtimes reject loopback database URLs.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Homepage works, login returns unavailable | Confirm the deployed commit, version 3, both maintenance flags, role password, session secret and verified TLS. Check deployment logs privately. |
| Registration closed | Both signup flags must be `1` and both maintenance flags `0`. Opening the database does not change the deployed environment. |
| `Wrong installation` or unexpected `fresh` | Compare the project reference and status UUID. Never substitute a UUID from another project or initialize over a mismatch. |
| Partial schema, unexpected policy, trigger or unmapped subject | Preserve the original source and backup. Compare schema and historical labels offline. Do not weaken guards or remove rows to force a pass. |
| Backup tool failure | Check PATH, client version, owner access, CA chain, free space, write permissions and the external backup folder. Confirm the dump fits the runner's four-minute subprocess timeout. |
| Privilege or policy audit fails | Keep access closed. Inspect runtime role membership, role flags, schema usage, function grants, column grants and forced owner policies. Do not substitute a privileged URL. |
| Old password fails | Confirm `admin`, the chosen project and original verifier. Check login limits. A new session secret cannot restore a missing verifier. Avoid repeated imports. |
| Code response lost | If you know the current password, sign in and replace codes in Settings. After a reset, try the new password first. An already verified code cannot be reused. |
| Another tab signed out | A new login can replace the shared browser cookie. Use separate browser profiles for simultaneous accounts. |
| Changes conflict or appear stale | Wait for sync, return focus to the tab and review the current record before retrying. Save unfinished text privately before a reload. |

[Project tour](README.md) · [Security and test evidence](REPORT.md) · [UI review](UI_REPORT.md) · [Implementation history](IMPLEMENTATION_PLAN.md)
