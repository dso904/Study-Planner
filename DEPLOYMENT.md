# Deploy Day Planner on Vercel with Supabase

**Keep the existing Supabase project** if it contains your planner data. The app uses one shared planner and one login named `admin`. Use the production HTTPS address on your phone. A trusted local server can share the same data when it points to that database. A new Supabase project starts empty.

**Already migrated?** If the four tables are in `day_planner` and you already have working credentials, reuse them and skip initial credential generation, migration and rotation. This cleanup adds no new schema or credential requirements.

## Where the credentials go

| Setting | Where to get it | Where to put it |
|---|---|---|
| `PLANNER_DATABASE_URL` | Restricted role password and transaction pooler address from steps 2 and 3 | Vercel Production, type Secret |
| `PLANNER_PASSWORD_HASH` | Output from step 1 | Vercel Production, type Secret |
| Admin password | Output from step 1 | Your password manager and the login form only |
| `PLANNER_DATABASE_CA` | Optional server root certificate if your pooler needs a private trust root | Server environment only if needed |

The app needs no Supabase API keys, JWT signing secret, database owner password or public environment variables. Never prefix these settings with `NEXT_PUBLIC_`. Never paste real credentials into Git, a chat, a support ticket, a screenshot or build logs.

## 1. Prepare privately

1. Use Node.js 24 LTS and run `npm ci` in this repository.
2. In a private local terminal, run `npm run auth:generate` **once**. Save the random admin password in a password manager. Copy only the value after `PLANNER_PASSWORD_HASH=` into the Vercel setting. This command prints the new pair. It does not edit any files. Do not run it during a build.
3. In Supabase, verify the project name and reference. On the original machine, the first comment of the ignored `.env.local` identifies the previous project host. Check for the original `public.tasks`, `chapters`, `books` and `notes`. Record the counts and confirm some familiar entries. Check the project backup or take a private database export before migration.
4. If the legacy app is live, restrict access and stop edits during cutover. Its old shared secret appears in Git history. **The old app loses access as soon as the migration commits.** The SQL and new server must be rolled out together. Do not push to a branch that auto-deploys until you have prepared the new environment.

## 2. Upgrade the database

In the Supabase dashboard, open **SQL Editor → New query**. Run the following files in order as the project owner. Use the complete contents of each file in its own query.

1. [supabase-scheme.sql](supabase-scheme.sql) moves the existing tables to `day_planner`, removes the exposed header policies, restricts access, installs triggers and creates the session tables. Running it on a fresh project creates empty tables. The upgrade runs in a transaction. If a check fails, stop and inspect the error. Preserve existing tables. Do not delete or recreate the project. The script expects PostgreSQL 15 or later.
2. [database/rotate-login.sql](database/rotate-login.sql) generates a **database password** for `day_planner_app`. Copy the result named `one_time_password` privately. This differs from the password you use on the login screen. Each run changes the database password and revokes planner sessions. Run it again only to rotate or recover that credential.

Keep `day_planner` out of the Data API's exposed schemas. Verify the results in SQL Editor with this read-only query.

```sql
select
  (select count(*) from day_planner.tasks) as tasks,
  (select count(*) from day_planner.chapters) as chapters,
  (select count(*) from day_planner.books) as books,
  (select count(*) from day_planner.notes) as notes,
  (select count(*) from day_planner.unresolved_links) as old_links_to_review;
```

The first four counts should match your backup. Broken or cross-subject book and chapter references are archived in `day_planner.unresolved_links`. The affected tasks remain available. Review that archive privately. If counts differ, keep writes paused and check the selected project and backup.

## 3. Assemble the database URL

In Supabase **Connect**, choose the shared **Transaction pooler** for PostgreSQL. Copy its host and project reference. Use port `6543` and database `postgres`. Replace the username prefix `postgres` with `day_planner_app`, keep the dot and project reference, and insert the generated database password. Use this pattern with all placeholders replaced.

```text
postgresql://day_planner_app.<PROJECT_REF>:<ONE_TIME_PASSWORD>@<POOLER_HOST>:6543/postgres
```

Use the exact pooler hostname shown for your project, ending in `.pooler.supabase.com`. Omit query parameters. The server configures TLS verification directly. If verification requires a private CA, use the root certificate from the project's database settings as `PLANNER_DATABASE_CA` in PEM form, with either real line breaks or literal `\n`. Never turn off certificate checks. See [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Postgres roles](https://supabase.com/docs/guides/database/postgres/roles).

## 4. Test locally against the shared database

1. Install Node.js 24, open the repository in a terminal and run `npm ci`. Run `npm run check` for lint, isolated database tests and a production build. These checks require no login or live data.
2. If `.env.local` is missing, copy [.env.example](.env.example) to `.env.local`. Keep that file private. Set `PLANNER_DATABASE_URL` to the restricted URL from step 3 and `PLANNER_PASSWORD_HASH` to the verifier from step 1. Use the same values in Vercel Production. Only trusted local code should have access to live data. Use separate test credentials and a test database when experimenting.
3. Run `npm run config:check`, then `npm run config:check -- --online`. The second command checks permissions and table counts with read-only queries. Resolve any failures before continuing.
4. Run `npm run dev` and open [localhost](http://localhost:3000). Sign in with `admin` and the saved admin password. Restart the server after changing settings. A change made here affects every device connected to this database.

## 5. Prepare GitHub Desktop

1. Select this existing repository in GitHub Desktop. Review the Changes tab, including deletions, the lockfile, scripts, tests, SQL files, docs, `public/twilight.webp` and `src/app/icon.svg` where applicable.
2. Only `.env.example` should be included among environment files. Keep credentials, private backups, `.next`, `.vercel` and `node_modules` out of commits. Old commits contain the legacy shared secret. Retire the old policy and [revoke any exposed credentials](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) before sharing history.
3. Commit the reviewed changes locally. If the production branch deploys automatically, wait to push until the migration is complete and Vercel Production has the correct secrets.

## 6. Configure Vercel and deploy

1. Open your existing Vercel project or import the repository as Next.js. Use Node.js 24 and the default Next.js build settings.
2. Under **Settings → Environment Variables**, add both required values in the table above. Select **Production** and **Secret** (called Sensitive in some dashboards). Paste values without quotes, variable names or extra whitespace. Save the reusable originals in a password manager. [Vercel Secrets are write-only after saving](https://vercel.com/docs/environment-variables/sensitive-environment-variables).
3. Remove obsolete planner settings from every environment, including `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_APP_SECRET`, `PLANNER_SESSION_SECRET` and their public variants. Review older preview deployments, integrations and keys for exposure. If a privileged Supabase key or owner password ever leaked, rotate it separately. Removing Git text alone cannot revoke a credential.
4. Give previews and development separate test credentials and a separate database, or leave them unconfigured. A preview of unreviewed code should never receive production credentials.
5. Use **Push origin** in GitHub Desktop for the configured remote. Deploy the reviewed commit through the connected production branch, or import the repository into Vercel if this is the first deployment. Exclude all real environment files. [Environment changes require a new deployment](https://vercel.com/docs/environment-variables). Disable obsolete deployments that still serve the legacy app. Never restore the leaked policy to roll back. Restore a verified backup into an isolated project if recovery is needed.

## 7. Verify on laptop and phone

- Open the **same HTTPS production domain** on both devices. Use `admin` and the step 1 password on each.
- Check known older tasks, books, chapters and notes. Create a temporary note on one device. The other should receive it within the next 15-second foreground check plus network time, or on returning to the tab. Leave Quick notes open while testing. Edit the note on the second device and check the change locally, then delete the test note. Verify deletion on both devices.
- Confirm logout on one device leaves the other session active. If an edit conflicts, the latest server record wins. Review that version before reapplying your changes.

## Troubleshooting

If records differ, confirm both servers use the same Supabase project and schema. Check the selected week, subject filter, device time zone and network. Reloading GitHub or pushing code does not synchronize records. The app checks for changes when the tab is active or regains focus. An open draft stays local until saved.

If login fails, check the deployment scope, password hash, pooler region, database role, certificate and migration first. Repeated attempts can trigger a one-minute cooldown. A new login verifier invalidates previous sessions once all instances use it. To force immediate logout everywhere, run `delete from day_planner.sessions;` as the owner and retire old deployments.
