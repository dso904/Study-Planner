# Set up Day Planner

[← README](README.md) · [Database](#2-create-a-supabase-project) · [RLS prompt](#rls-prompt) · [Passwords](#5-prepare-the-planner-login) · [Local setup](#6-configure-the-local-server) · [Certificate](#certificate-setup) · [Vercel](#7-host-the-planner-on-vercel) · [Phone](#8-check-sync-across-devices) · [Troubleshooting](#troubleshooting)

Start with a copy of the code and an empty Supabase project. By the end of step 6 you can sign in on your computer and save a study plan. Steps 7 and 8 put the same planner online so you can use it on your phone with the computer turned off.

| Goal | What you need | Steps |
| --- | --- | --- |
| Explore the code and run the tests | Node.js 24 and a copy of the repository | 1 |
| Run the app locally | A Supabase account and an internet connection | 1–6 |
| Access the planner anywhere | A GitHub repository you can deploy and a Vercel account | 1–8 |

**Where your information lives** — GitHub stores the code. Supabase stores the planner records and login sessions. The local Next.js server and Vercel can both read and write the same database. Each browser signs in separately. The phone only needs the hosted URL and the planner login.

> [!IMPORTANT]
> Each planner has one shared account called `admin`. Anyone with this password can edit or delete all planner records. Save your credentials in a password manager. Keep private settings, terminal output and database backups out of Git.

## 1. Clone and check the project

1. Install [Node.js 24 LTS](https://nodejs.org/en/download) and [GitHub Desktop](https://desktop.github.com/). Sign in to GitHub Desktop.
2. Choose the repository you want to clone. For hosting, use a repository you can connect to Vercel. If you need your own copy, check the project’s permissions before creating a fork or publishing code.
3. On the GitHub repository page, choose **Code → Open with GitHub Desktop**. Choose the local folder and click **Clone**. See [GitHub’s cloning instructions](https://docs.github.com/en/repositories/creating-and-managing-repositories/cloning-a-repository).
4. In GitHub Desktop, choose **Repository → Show in Explorer** on Windows or **Show in Finder** on macOS. Open a terminal in the folder that contains [package.json](package.json).
5. Run these commands one at a time in PowerShell. On Windows, `npm.cmd` works even when PowerShell blocks `npm.ps1`.

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run check
```

**Other terminals** — These commands also work in Windows Command Prompt. On macOS or Linux, use `npm` wherever this guide uses `npm.cmd`. Run all commands from the repository root.

**Checkpoint** — Node should report `v24.x`. The install uses the lockfile. The check runs lint, isolated tests and a production build without live credentials. Resolve any errors before configuring the database.

## 2. Create a Supabase project

1. Sign in to the [Supabase dashboard](https://supabase.com/dashboard). Choose **New project** and select an organization.
2. Give the project a name, choose a region and save the database owner password privately. Reserve this password for database administration.
3. Create the project and wait for it to finish provisioning. Record the project reference. You will need it for the connection string in step 4.
4. Open **SQL Editor → New query** in this project. You can leave Supabase Auth and the Data API unconfigured. Day Planner handles sign-in and connects directly to PostgreSQL through the pooler.

> [!CAUTION]
> Use a dedicated, empty project with PostgreSQL 15 or later for this walkthrough. The schema script can move tables named `tasks`, `chapters`, `books` and `notes` out of `public` and change their access policies. If the database contains data, stop and review the SQL and [backup options](https://supabase.com/docs/guides/platform/backups) before making any changes.

## 3. Create the tables and verify security

Open [supabase-scheme.sql](supabase-scheme.sql) in your editor. Copy the **entire file**, including `begin` and `commit`, into the SQL Editor. Confirm the project name and click **Run**. Run the password script separately in step 4.

### RLS prompt

**“Run without RLS” or “Run and enable RLS”?** For the complete, unchanged `supabase-scheme.sql`, choose **Run without RLS** if the editor offers this choice. The script itself enables row level security (RLS) on all seven runtime tables and creates the `planner_runtime` policies before committing.

This choice applies only to the complete script. Keep RLS enabled and the `day_planner` schema out of the Data API’s exposed schemas. If the query fails, inspect the error before continuing. Running selected fragments can leave the database incomplete. See [Supabase row level security](https://supabase.com/docs/guides/database/postgres/row-level-security).

### Verify the tables

Run this read-only query in a new SQL Editor tab.

```sql
select (select count(*) from day_planner.tasks) as tasks,
       (select count(*) from day_planner.chapters) as chapters,
       (select count(*) from day_planner.books) as books,
       (select count(*) from day_planner.notes) as notes,
       (select count(*) from day_planner.unresolved_links) as links_to_review;
```

**Expected** — All five counts are zero in an empty planner. The first four count your planner records. The last counts unresolved references in an owner-only archive.

### Verify the policies

Run this read-only query separately.

```sql
select t.tablename, t.rowsecurity as rls_enabled,
       exists (
         select 1 from pg_policies p
         where p.schemaname = t.schemaname and p.tablename = t.tablename
           and p.policyname = 'planner_runtime'
           and 'day_planner_app' = any(p.roles)
       ) as runtime_policy
from pg_tables t
where t.schemaname = 'day_planner'
  and t.tablename in ('tasks','books','chapters','notes','sessions','login_limits','state')
order by t.tablename;
```

**Expected** — Seven rows with `rls_enabled` and `runtime_policy` both true. If a table or policy is missing, stop and check the complete migration. `unresolved_links` is an owner-only archive protected by privileges. The runtime role should never receive access to it.

## 4. Connect with the restricted database role

1. Open [database/rotate-login.sql](database/rotate-login.sql). Copy the whole file into a new SQL Editor query in the same project.
2. Run it **once**. It enables login for `day_planner_app`, the restricted role the application uses.
3. Save the returned `one_time_password` as **Day Planner database role password**. The value is displayed once and remains usable until changed.

> [!WARNING]
> Each run changes the role password and revokes planner sessions. Keep this script out of build commands. You only need one database role password for all trusted servers connecting to this planner.

### Build the database URL

In Supabase click **Connect**. Find the **shared transaction pooler** connection string. Copy the exact pooler hostname and the project reference. The app requires a hostname ending in `.pooler.supabase.com`, port `6543`, and database `postgres`. See [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres).

```text
postgresql://day_planner_app.<PROJECT_REF>:<ROLE_PASSWORD>@<POOLER_HOST>:6543/postgres
```

Supabase may show `postgres.<PROJECT_REF>` as the username in the suggested URI. Replace the `postgres.` prefix with `day_planner_app.`. Leave the final `/postgres` database name intact. If your host looks like `aws-1-ap-south-1.pooler.supabase.com`, keep it exactly as displayed. Your region and pooler index may differ.

Replace all three placeholders, including angle brackets. Use the database role password from this step. Keep the dot after `day_planner_app`. Do not include a second protocol, a second port, spaces or query parameters like `?sslmode=require`. The server verifies TLS itself. Save the finished URL privately.

## 5. Prepare the planner login

In a private terminal in the repository folder, run this once.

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

**Which password goes in the login box?** Use lowercase `admin` and the plain password printed on the line above the verifier. The script prints the verifier as `PLANNER_PASSWORD_HASH=v1.…`. In `.env.local` keep that entire assignment exactly once. In Vercel's **Value** box paste only the part starting with `v1.`, including both dots and the complete value. Neither the verifier nor the SQL-generated role password will sign you in.

Use the same verifier on each trusted server for this planner. Generating a pair prints values to your terminal. You configure the server in the next step.

## 6. Configure the local server

Create `.env.local` beside `package.json` from the blank [.env.example](.env.example) template. Choose the commands for your terminal. These commands preserve a local file if one is present.

**Windows PowerShell**

```powershell
if (-not (Test-Path -LiteralPath '.env.local')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
}
notepad.exe .env.local
```

**Windows Command Prompt**

```bat
if not exist .env.local copy .env.example .env.local
notepad.exe .env.local
```

**macOS or Linux**

```sh
cp -n .env.example .env.local
```

Open `.env.local` in your preferred text editor.

### Fill in the settings

Edit the two required settings in `.env.local`. Replace the entire example values below with your own. Keep one entry per name. Save and close the editor. Check that Windows did not append `.txt`.

```dotenv
PLANNER_DATABASE_URL=postgresql://day_planner_app.<PROJECT_REF>:<ROLE_PASSWORD>@<POOLER_HOST>:6543/postgres
PLANNER_PASSWORD_HASH=<FULL_VERIFIER_FROM_STEP_5>
```

Keep `.env.example` blank. Never add `NEXT_PUBLIC_` to these names. The app needs no Supabase API key, service-role key or JWT signing secret. Keep secrets out of source files, chat, screenshots, Git and build logs.

### Check the configuration

Run each check and wait for it to finish.

```powershell
npm.cmd run config:check
npm.cmd run config:check -- --online
```

**Checkpoint** — The first command checks the verifier, public variable names and URL format. The second also verifies the restricted role, session permissions, limited privileges, sync state and triggers using read-only SQL. Every check should say `PASS`. Compare the four printed counts with the [table check](#verify-the-tables) in step 3. If any check fails, use the troubleshooting table below before proceeding.

A successful online run includes these labels followed by the four table counts. Formatting checks alone cannot verify the password, database or certificate.

```text
PASS Login verifier
PASS No public planner credentials
PASS Restricted database URL
PASS app_role
PASS sessions
PASS limited
PASS sync_state
PASS triggers
```

If both checks already pass, keep your settings and go to [Start locally](#start-locally).

### Certificate setup

**Symptom** — `npm.cmd run config:check` passes, but `npm.cmd run config:check -- --online` reports `SELF_SIGNED_CERT_IN_CHAIN`. The driver could not establish trust in the server certificate. This error alone does not indicate whether the password is correct.

1. Open **Database → Settings → SSL Configuration** in the correct Supabase project. Choose **Download certificate** for the server root. Use the [trusted dashboard download](https://supabase.com/docs/guides/database/connecting-to-postgres). Never copy a certificate from an unverified connection.
2. Open the downloaded file in a text editor. A PEM certificate begins with `-----BEGIN CERTIFICATE-----` and ends with `-----END CERTIFICATE-----`. Keep both markers and all lines. If these markers are missing, verify that you have the right file and format.
3. In `.env.local` add the line `PLANNER_DATABASE_CA=` and paste the full PEM between double quotes after the equals sign. The opening quote goes just before the first dash and the closing quote just after the final dash. Use the real contents in place of the sample below. Replace an existing setting instead of adding a duplicate.

```dotenv
PLANNER_DATABASE_CA="-----BEGIN CERTIFICATE-----
<ALL_LINES_FROM_THE_DOWNLOADED_PUBLIC_ROOT>
-----END CERTIFICATE-----"
```

4. If you prefer one line, replace each line break within the certificate with the two characters `\n`. Both formats are supported by the [connection code](src/lib/supabase-server.js). Use the certificate contents, never a file path.
5. Save the file and rerun `npm.cmd run config:check -- --online`. Save the same certificate value for step 7 if you plan to use Vercel.
6. If verification still fails, check the pooler hostname, system clock and certificate source. A network proxy can alter the chain. Consult your network administrator before trusting additional roots. Keep TLS verification enabled. Do not append SSL query parameters to this URL.

### Start locally

1. Start the app on your computer.

```powershell
npm.cmd run dev -- --hostname 127.0.0.1
```

2. Open [http://127.0.0.1:3000](http://127.0.0.1:3000) or the local port shown in the terminal. Sign in as `admin`. Open **Quick notes**, save a sample note and refresh the page. Confirm the note is still there. Leave the terminal open while using the local app. **Ctrl+C** stops the local server. Restart it after changing `.env.local`.

**Local setup is complete.** For local use, start the server with the command above whenever you need it. To open the planner from anywhere, continue to step 7.

**Shared data** — Servers that use the same database URL share edits and deletions. Only run trusted code with these credentials. Use a separate database for experiments and untrusted previews.

## 7. Host the planner on Vercel

This step is optional. The app needs a Node.js server for its API routes. Vercel can run the Next.js app directly from a GitHub repository.

### Prepare the repository in GitHub Desktop

1. Confirm the repository and branch in GitHub Desktop. Use **Repository → View on GitHub** to check that the intended code is available to your GitHub account.
2. If the code is on GitHub and you have no changes to publish, continue to the import. Otherwise, open **Changes** and [review the diff](https://docs.github.com/en/desktop/making-changes-in-a-branch/committing-and-reviewing-changes-to-your-project-in-github-desktop). Keep the source, lockfile, assets, tests, SQL and documentation. The only environment file that belongs in Git is `.env.example`. If `.env.local`, backups, `node_modules`, `.next` or `.vercel` appear, stop and check the ignore rules.
3. For changes you intend to share, enter a summary, commit to the appropriate branch and choose **Push origin**. Follow any branch protection rules. For an authorized local repository without a remote, use **Publish repository** and review the visibility before publishing.

### Import the project

1. Sign in to the [Vercel dashboard](https://vercel.com/dashboard). Choose **Add New → Project** and connect GitHub.
2. Grant access to the intended repository and choose **Import**. Check the repository and production branch.
3. Choose **Next.js** and the root folder containing `package.json`. Use Node.js **24.x** and the default install, build and output settings. Keep SQL scripts and password generation out of the build command.
4. Open **Environment Variables** in the configuration screen before clicking **Deploy**.

### Vercel settings

Use the values that passed the local online check. Add each **Name** and **Value** separately. Omit the variable name, equals sign and surrounding quotes from the Value field.

| Name | What to paste into Value | Required |
| --- | --- | --- |
| `PLANNER_DATABASE_URL` | Full transaction pooler URL for `day_planner_app` from [step 4](#build-the-database-url) | Yes |
| `PLANNER_PASSWORD_HASH` | Entire verifier starting with `v1.` from [step 5](#5-prepare-the-planner-login) | Yes |
| `PLANNER_DATABASE_CA` | The public root PEM with both markers and the same line breaks or literal `\n` separators used locally | Only when needed for [certificate verification](#certificate-setup) |

- Scope live credentials to **Production**. Keep preview environments isolated from production data. Use [sensitive environment variables](https://vercel.com/docs/environment-variables/sensitive-environment-variables) for the database URL and login verifier. Store your own secure copy.
- Leave **Enable access to System Environment Variables** checked. [Vercel supplies `VERCEL=1`](https://vercel.com/docs/environment-variables/system-environment-variables) for the app's login limits and database URL checks.
- Keep the plain planner password and database owner password out of the form. All planner settings are server-only. Never prefix them with `NEXT_PUBLIC_`.

### Open the hosted planner

1. Review the configuration, choose **Deploy** and wait for **Ready**.
2. Open the production HTTPS domain from the project overview and bookmark it.
3. Sign in with `admin` and the plain planner password. Open **Quick notes**. The sample note from step 6 should be visible.

## 8. Check sync across devices

1. Leave the local planner open. In another browser tab open the stable Vercel HTTPS address. Open that same HTTPS address on your phone. The loopback address `127.0.0.1` on a phone refers to the phone itself.
2. Sign in separately in each browser with `admin` and the plain planner password. The phone needs no database credentials, development tools or local network connection to your laptop.
3. Open **Quick notes** in each copy. Find the sample note from step 6. In the local tab, change its text to `Sync check Monday 10 AM` and save.
4. Bring the hosted tab and phone app to the foreground. Wait up to one 15-second check plus network time, or switch away and back. The updated text should appear in both. Unsaved text stays in its editor.
5. Edit the test note on the phone and save. Confirm the laptop sees the edit. Delete only that note in the hosted tab and confirm it disappears from the other two.
6. Stop the local server with **Ctrl+C**. Refresh the phone over mobile data. If your records are still there, you have confirmed the phone can reach the production app independently. Bookmark the stable domain.

**What stays local** — The selected week, Library search, book filter and unsubmitted drafts can differ. The desktop sidebar starts collapsed on every load. Compare the same week and time zone. A backgrounded phone can pause polling. If another device changes the record you are editing, copy the draft before closing and review the latest record before reapplying your changes.

### Everyday use

Save tasks, books, chapters and notes in the app. Supabase stores the changes. No GitHub action is required. On any device, open the production address and sign in. Sessions expire after 15 idle minutes or 12 hours total. Logging out on one device leaves independent sessions active.

**Upgrading an existing installation** · This session update uses the existing schema. Deploy the updated client and server together on each host. Previous cookie-only sessions require a fresh sign-in. Keep HTTPS enabled and allow the `X-Planner-Session` request header and `PATCH /api/session` through any reverse proxy. Redact this header and cookies from logs.

Check that refresh keeps the same tab open, a fresh tab asks for sign-in, and Back after logout leaves the planner locked. Signing in again in the same browser replaces the previous tab’s session.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `FAIL Login verifier` | Copy the entire `v1.…` value after the equals sign. Verify the file name and restart the local server. |
| `FAIL Restricted database URL` | Check `day_planner_app.<PROJECT_REF>`, the shared pooler host, `6543/postgres`, and no trailing query string or brackets. |
| Format checks pass and the online check fails | Check the Supabase project is running, the exact pooler host and region, role password, schema and network restrictions. The database owner password is a different credential. |
| `SELF_SIGNED_CERT_IN_CHAIN` | Follow [Certificate setup](#certificate-setup). Use the PEM value on each server that needs it and keep TLS verification enabled. |
| `FAIL triggers`, `limited` or `sync_state` | Stop and confirm the schema and role match this version. Avoid granting the app an owner role. |
| Local works, Vercel fails | Check the project, source commit, Production scope and all secret names. Inspect Vercel Runtime Logs privately. |
| Login rejected or rate limited | Use lowercase `admin` and the plain password paired with the configured verifier. Wait one minute after repeated failures. |
| Tables appear empty or data differs | Stop edits. Compare owner counts from step 3, local online counts, project references and the production domain. Check the selected week and network connection. For books, clear the Library search and select All books. |

### Forgotten passwords

| What is missing? | Recovery |
| --- | --- |
| Plain planner password or verifier | Check your password manager. The verifier is one-way. If necessary, generate a new pair with `npm.cmd run auth:generate`. Save the plain password and configure the matching `PLANNER_PASSWORD_HASH` on each server. A server using the new verifier rejects sessions created with the previous one. Planner records and the database password are unchanged. |
| Database role password | Check your password manager or the trusted local `.env.local`. If recovery is impossible, follow [step 4](#4-connect-with-the-restricted-database-role) to issue a password and rebuild `PLANNER_DATABASE_URL`. This revokes planner sessions. The plain admin password stays the same. |
| Certificate file | Download the public root from the Supabase project. Follow [Certificate setup](#certificate-setup). |

Restart the local server after editing `.env.local`. For hosted settings, see [Vercel’s environment variable documentation](https://vercel.com/docs/environment-variables). Verify sign-in on each server after password recovery.

### Final checklist for hosted access

- [ ] Local format and online checks pass. The four table counts are as expected.
- [ ] Seven runtime tables show RLS and the restricted role policy.
- [ ] The local and hosted apps accept the same planner login.
- [ ] Vercel Production uses the reviewed commit and intended secrets. No private values appear in Git.
- [ ] The phone can read and update a test note, then reload with the laptop off.
- [ ] The sample note is deleted and credentials are saved privately.

For help, share only the step number, failed check label and redacted error code. Never share your full URL, verifier, password, cookies or SQL result containing a generated password.
