# Day Planner setup for Windows, GitHub Desktop, Vercel and mobile

**Goal** — Save a note on your laptop, see it on your phone and edit it on either device. Your phone can still reach the planner when the laptop is off.

| Where | What it does |
| --- | --- |
| GitHub and GitHub Desktop | Store and publish changes to the code |
| Supabase | Stores the shared tasks, books, chapters, notes and login sessions in PostgreSQL |
| Vercel Production | Runs the app and its server routes at your public HTTPS address |
| Local Next.js server | Runs another copy on your laptop that can connect to the very same database |
| Phone | Opens the Vercel address in a browser and signs in separately |

You have one shared account called `admin`. Anyone with the admin password can edit or delete all planner data. There is no separate Supabase Auth user to create. Saved changes require internet access.

## 1. Check the laptop and deployment before changing anything

1. Open **GitHub Desktop**. Choose **Day-Planner** under **Current repository**. If missing, use **File → Add local repository** and choose `D:\Coding\Day-Planner`. It already has Git history.
2. Select **main** under **Current branch**. Click **Fetch origin**. Review **History** and **Changes**. If GitHub Desktop offers to pull, review incoming changes and save local work before pulling. Do not force-push.
3. Open the existing project in the [Vercel dashboard](https://vercel.com/dashboard). Under **Deployments**, look for the production domain and the source commit. Record which version is live. Under **Settings → Git**, check the connected repository. Check which branch is configured for Production. A push to that branch may [deploy automatically](https://vercel.com/docs/git).
4. Open **PowerShell** and run these commands one at a time. Close any running local dev server with **Ctrl+C** before reinstalling packages.

```powershell
Set-Location -LiteralPath 'D:\Coding\Day-Planner'
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run check
```

**Checkpoint** — Node should be `v24.x`. Install [Node.js 24 LTS](https://nodejs.org/en/download) if needed. `npm.cmd ci` reinstalls dependencies from the lockfile. The check runs lint, isolated tests and a production build. No production credentials are needed. If these fail, fix that first. The Windows commands here use `npm.cmd` to avoid PowerShell script execution policy issues.

## 2. Locate the correct Supabase project

Open the [Supabase dashboard](https://supabase.com/dashboard). If you have used the planner before, **keep the existing project**. On the original laptop, the first comment in the ignored `.env.local` contains the old hostname. Match the project reference before `.supabase.co` to the project you select. Keep that detail private.

Only create a new project if you deliberately want an empty planner. In that case, use **New project**, choose the organization, project name and region, save the database owner password privately, and wait for provisioning.

Open **SQL Editor → New query** in that project. Run this read-only check as the project owner.

```sql
select current_setting('server_version') as postgres_version,
       to_regclass('public.tasks') as old_tasks,
       to_regclass('public.chapters') as old_chapters,
       to_regclass('public.books') as old_books,
       to_regclass('public.notes') as old_notes,
       to_regclass('day_planner.tasks') as new_tasks,
       to_regclass('day_planner.chapters') as new_chapters,
       to_regclass('day_planner.books') as new_books,
       to_regclass('day_planner.notes') as new_notes,
       (select rolcanlogin from pg_roles where rolname = 'day_planner_app') as role_can_log_in;
```

A table name means the table exists. `NULL` means it is absent. Check each result column.

| Result | What to do |
| --- | --- |
| Four old tables, no new tables | Follow step 3, then migrate in step 4. |
| Four new tables, no old tables | Already migrated. Skip the migration in step 4. Run the count check and reuse working credentials. |
| All eight are absent | Continue only for an intentionally empty project. If you expected data, stop and find the original project. |
| Partial tables, old and new copies, or PostgreSQL below 15 | Stop here. Verify the project and backups. Do not delete tables, rename schemas or bypass the migration checks. |

## 3. Protect existing data before migration

Skip this step for a deliberately empty project or if you are only connecting to an already migrated database.

1. Pause edits on every device. If the legacy app is live, restrict access during the change. Keep the old planner closed until the new deployment passes its checks.
2. In **SQL Editor**, run this query only when the four old tables exist. Save the four counts and confirm a familiar task or book in **Table Editor**.

```sql
select (select count(*) from public.tasks) as tasks,
       (select count(*) from public.chapters) as chapters,
       (select count(*) from public.books) as books,
       (select count(*) from public.notes) as notes;
```

3. Open **Database → Backups**. Check that you have a restorable backup covering your latest edits. Availability varies by plan. If you need a current export, use [Supabase’s backup and restore walkthrough](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). It explains the Docker Desktop and CLI prerequisites and how to export roles, schema and data. Keep exports outside the repository in private storage. Confirm the export completed successfully and includes the expected records. [Supabase backup options](https://supabase.com/docs/guides/platform/backups) describe retention and recovery.
4. **Stop if you have no recovery copy.** A count or screenshot alone cannot restore your records. The migration moves tables and retires the old access policy. The legacy app loses access immediately when the migration commits.

## 4. Prepare the database and restricted role

### 4A. Migrate or create tables once

For a legacy database or new empty project, open [supabase-scheme.sql](supabase-scheme.sql) in your editor. Copy the whole file, including `begin` and `commit`, into a fresh Supabase SQL Editor query. Confirm the project, review the SQL, and click **Run** once. If you see an error, stop and inspect it. Do not run individual fragments to work around an error.

The migration moves recognized legacy tables into the private `day_planner` schema. Keep this schema out of the Data API’s exposed schemas. The app connects through PostgreSQL.

### 4B. Check the results

Run this in a separate query, including for an already migrated project.

```sql
select (select count(*) from day_planner.tasks) as tasks,
       (select count(*) from day_planner.chapters) as chapters,
       (select count(*) from day_planner.books) as books,
       (select count(*) from day_planner.notes) as notes,
       (select count(*) from day_planner.unresolved_links) as links_to_review;
```

**Checkpoint** — Existing projects should match the four original counts. A new project should have zeros. The last number counts old book or chapter links that could not be matched. Those original references are archived for owner review. If any data counts differ unexpectedly, keep edits paused and check your backup and project selection.

### 4C. Issue a database password only if needed

- If you already have a working restricted database URL and the role can log in, reuse that URL. Skip to step 5.
- For a new setup, a role that cannot log in, or a lost database password, open [database/rotate-login.sql](database/rotate-login.sql). Copy the whole file into a **new** SQL Editor query. Run it once. Save the returned `one_time_password` in your password manager as **Day Planner database role password**. The value is displayed once and remains usable until changed.
- **Every run changes the database password and revokes planner sessions.** If replacing a lost password, plan to update both servers and redeploy immediately. Existing database connections may survive until they disconnect.

### 4D. Build the database URL privately

In Supabase click **Connect**. Find the **shared transaction pooler** connection string. Copy the exact pooler hostname and the project reference. The app requires a hostname ending in `.pooler.supabase.com`, port `6543`, and database `postgres`. See [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres).

```text
postgresql://day_planner_app.<PROJECT_REF>:<ROLE_PASSWORD>@<POOLER_HOST>:6543/postgres
```

Replace all three placeholders, including angle brackets. Use the database role password from 4C. Keep the dot after `day_planner_app`. Do not include a second protocol, a second port, spaces or query parameters like `?sslmode=require`. The server verifies TLS itself. Save the finished URL privately.

## 5. Prepare the planner login

If you already know your admin password and have the corresponding verifier, reuse them. Otherwise, in a private PowerShell window in the repository, run this once.

```powershell
npm.cmd run auth:generate
```

The command prints two values and does not edit files. Save both. Do not share the terminal output.

| Item | Where to use it |
| --- | --- |
| Username `admin` | Sign-in screen |
| Random plain password on its own line | Password manager and sign-in screen |
| Value following `PLANNER_PASSWORD_HASH=`, beginning with `v1.` | Local server and Vercel Production |
| Full PostgreSQL URL from step 4 | Local server and Vercel Production |
| Supabase project owner password | Private database administration only |

Generate one pair for both servers. Generating a new pair alone changes nothing on the servers. Installing a new verifier invalidates sessions authenticated with the previous verifier on updated instances. If Vercel has a working write-only secret and you lost your local copy, coordinate replacement across both servers.

## 6. Connect the laptop

1. In PowerShell, run the following. This preserves any existing local file.

```powershell
Set-Location -LiteralPath 'D:\Coding\Day-Planner'
if (-not (Test-Path -LiteralPath '.env.local')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
}
notepad.exe .env.local
```

2. Edit the two settings in `.env.local`. Replace the entire example values below with your own. Keep one entry per name. Save and close the editor. Check that Windows did not append `.txt`.

```dotenv
PLANNER_DATABASE_URL=postgresql://day_planner_app.<PROJECT_REF>:<ROLE_PASSWORD>@<POOLER_HOST>:6543/postgres
PLANNER_PASSWORD_HASH=<FULL_VERIFIER_FROM_STEP_5>
```

Keep `.env.example` blank. Never add `NEXT_PUBLIC_` to these names. The app needs no Supabase API key, service-role key or JWT signing secret. Keep secrets out of source files, chat, screenshots, Git and build logs.

3. Run each check and wait for it to finish.

```powershell
npm.cmd run config:check
npm.cmd run config:check -- --online
```

**Checkpoint** — The first command checks the verifier, public variable names and URL format. The second also verifies the restricted role, session permissions, limited privileges, sync state and triggers using read-only SQL. Every check should say `PASS`. Compare the printed counts with step 4B. If any check fails, use the troubleshooting table below before proceeding.

4. Start the app on your laptop only.

```powershell
npm.cmd run dev -- --hostname 127.0.0.1
```

5. Open [http://127.0.0.1:3000](http://127.0.0.1:3000) or the local port shown in the terminal. Sign in as `admin`. Check your older records. Leave the terminal open while using the local app. **Ctrl+C** stops the local server. Restart it after changing `.env.local`.

**Live data warning** — With this setup, local edits and deletes affect the same rows you see on your phone. Only run trusted code with these credentials. Use a separate database for experiments and untrusted previews.

## 7. Configure Vercel, then publish through GitHub Desktop

### 7A. Existing Vercel project

1. Open the existing project. Check **Settings → Build and Deployment** or the corresponding build settings. Use **Next.js**, **Node.js 24.x** and the repository root containing `package.json`. Keep the default install, build and output settings. Never use `npm run auth:generate` as a build command.
2. Open **Settings → Environment Variables**. Add or edit these two entries. Set their scope to **Production** and type to **Secret**. Paste only the value in the Value field. Leave out the name, equals sign, quotes and extra whitespace.

| Name | Value |
| --- | --- |
| `PLANNER_DATABASE_URL` | Complete URL that passed step 6 |
| `PLANNER_PASSWORD_HASH` | Same full `v1.…` value that passed step 6 |

3. Leave `PLANNER_DATABASE_CA` unset unless the verified connection requires a private root certificate. If required, use the same trusted PEM root on both servers. See troubleshooting.
4. Save the settings. [Vercel Secrets](https://vercel.com/docs/environment-variables/sensitive-environment-variables) are write-only after saving. Keep your own protected copy. Keep production credentials out of Preview and Development deployments.
5. Remove obsolete settings from this planner project, including `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_APP_SECRET`, `PLANNER_SESSION_SECRET` and their public variants. Check inherited or shared variables before changing them for other projects. Prior commits contain a legacy shared secret. The migration retires the old policy. [Revoke or rotate any other exposed credentials](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) at their issuer before sharing repository history.

### 7B. GitHub Desktop

1. Open **Changes**. Review the actual diff. Keep the lockfile, source, assets, SQL, tests and documentation. The only environment file intended for Git is `.env.example`. If `.env.local`, private backups, `node_modules`, `.next` or `.vercel` appear, stop and check the ignore rules.
2. If there are intended changes, enter a summary describing them, then click **Commit to main** if `main` is your chosen branch. Follow any branch protection rules. A local commit stays on the laptop until pushed. [GitHub Desktop’s review guide](https://docs.github.com/en/desktop/making-changes-in-a-branch/committing-and-reviewing-changes-to-your-project-in-github-desktop) covers the file checkboxes and diff.
3. If **Push origin** appears and Production is prepared, click it. If there are no changes and no pending commits, skip the commit and push. Verify the latest commit on GitHub through **Repository → View on GitHub**. You do not need to initialize Git or create a second repository.

### 7C. Put the correct version online

- **New push to the connected production branch** — Open **Deployments** in Vercel. Find the matching source commit, confirm the environment is **Production** and wait for **Ready**. Verify that the production domain points to this deployment.
- **Correct code was already pushed** — After saving secrets, find the production deployment with the correct commit. Select **… → Redeploy**, choose Production and confirm. [Environment changes apply to new deployments](https://vercel.com/docs/environment-variables). There is no need to push a dummy change. [Vercel redeploy instructions](https://vercel.com/docs/deployments/managing-deployments) show the menu.
- **No Vercel project yet** — Once the code is on GitHub, choose **Add New → Project**, import the existing GitHub repository, select Next.js, set the root and add the Production variables from 7A before deploying. Check the environment scopes after import. Use the existing project instead if you already have a production domain.

Open the stable HTTPS production domain from the project overview. Sign in and compare records with the laptop. Restrict or retire superseded deployments that still serve the legacy app. Never restore the old shared-secret database policy for a rollback.

## 8. Verify laptop, hosted app and phone

1. Leave the local planner open. In a second laptop tab open the stable Vercel HTTPS address. Open that same HTTPS address on your phone. The loopback address `127.0.0.1` on a phone refers to the phone itself.
2. Sign in separately in each browser with `admin` and the plain planner password. The phone needs no database credentials, development tools or local network connection to your laptop.
3. Open **Quick notes** in each copy. Add a uniquely named test note locally, such as `Sync check Monday 10 AM`.
4. Bring the hosted tab and phone app to the foreground. Wait up to one 15-second check plus network time, or switch away and back. The note should appear in both. Unsaved text stays in its editor.
5. Edit the test note on the phone and save. Confirm the laptop sees the edit. Delete only that note in the hosted tab and confirm it disappears from the other two.
6. Stop the local server with **Ctrl+C**. Refresh the phone over mobile data. If your records are still there, you have confirmed the phone can reach the production app independently. Bookmark the stable domain.

**What stays local** — The selected week, sidebar preference, filters and unsubmitted drafts can differ. Compare the same week, subject and time zone. A backgrounded phone can pause polling. If another device changes the record you are editing, copy the draft before closing and review the latest record before reapplying your changes.

## 9. Normal use after setup

| What you want to do | What to do |
| --- | --- |
| Study, add tasks or update notes | Open the production URL on any device. Save normally. Git and redeployment are unnecessary for data changes. |
| Run locally again | Open PowerShell in the project folder and run `npm.cmd run dev -- --hostname 127.0.0.1`. |
| Publish a code change | Stop the local server, run `npm.cmd run check`, review, commit and push through GitHub Desktop. Verify the production deployment. |
| Set up a second trusted laptop | Clone the repository, run `npm.cmd ci` and follow step 6 using the saved credentials. |
| Change a server setting | Update the local file and Vercel Production. Restart the local server and redeploy Production. |

Keep the migration and credential generation out of routine builds. The login session lasts about 12 hours. Logging out on one device leaves other independent sessions active.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `FAIL Login verifier` | Copy the entire `v1.…` value after the equals sign. Verify the file name and restart the local server. |
| `FAIL Restricted database URL` | Check `day_planner_app.<PROJECT_REF>`, the shared pooler host, `6543/postgres`, and no trailing query string or brackets. |
| Format checks pass and the online check fails | Check the Supabase project is running, the exact pooler host and region, role password, migration and network restrictions. The database owner password is a different credential. |
| TLS certificate error | Obtain the trusted root from the Supabase database settings if required. Set `PLANNER_DATABASE_CA` to the PEM with real line breaks or literal `\n` separators. Keep certificate verification enabled. |
| `FAIL triggers`, `limited` or `sync_state` | Stop and confirm the schema and role match this version. Avoid granting the app an owner role. |
| Local works, Vercel fails | Check the project, source commit, Production scope and all secret names. Redeploy after saving changes. Inspect Vercel Runtime Logs privately. |
| Login rejected or rate limited | Use lowercase `admin` and the plain password paired with the deployed verifier. Wait one minute after repeated failures. |
| Tables appear empty or data differs | Stop edits. Compare owner counts from step 4B, local online counts, project references and the production domain. Check filters, week and network before assuming data is missing. |
| One server still has an old secret | Update all trusted servers. If an old credential was exposed, revoke or rotate it, then retire old deployments. |

For help, share only the step number, failed check label and redacted error code. Never share your full URL, verifier, password, cookies or SQL result containing a generated password.
