# Set up Study Planner

[Product tour](README.md) · [Security and tests](REPORT.md) · [Local development](#local-development)

**Already running Study Planner?** For a routine code release, follow [Deploy a code change](#deploy-a-code-change). Database setup runs once per installation. A Git push never runs it.

## 1. Create the database

Use Node.js 24 and a dedicated Supabase project. Keep the database password in a password manager. In [Supabase Connect](https://supabase.com/docs/guides/database/connecting-to-postgres), choose the **shared session pooler**. Identify two values in its connection details.

| Prompt | What to enter |
| --- | --- |
| Shared pooler hostname | Only the host, such as `aws-0-region.pooler.supabase.com`. Omit the port and slashes. |
| Project reference | The identifier after `postgres.` in the username. |

Keep the `day_planner` schema private. The app uses a server-side PostgreSQL connection. Supabase Auth, email credentials and browser API keys are unnecessary.

From the repository root, in a private local terminal, run

```sh
npm ci
npm run db -- setup
```

Enter the host and project reference. At the CA prompt, press Enter to use Node's trusted roots or type the path to the project's trusted PEM certificate. Enter your Supabase database password at the hidden prompt. Use the password exactly as saved, without URL encoding.

The command connects on port 5432, creates the [schema](database/schema.sql), verifies permissions and issues a restricted login. It stops if the planner schema or role already exists. No accounts or example data are created. **Save the installation ID and all printed settings privately.** The ID identifies the target for later operator commands. Keep it outside Vercel.

## 2. Check the settings

Copy just the generated `PLANNER_...` lines into an untracked `.env.local` in this private checkout. Run

```sh
npm run config:check -- --online
```

Expect every line to say **PASS**. This read-only check uses the restricted role, verifies the database connection and compares both access switches. It also checks permissions, ownership policies, triggers and session isolation. Stop on any failure. Keep real credentials out of development servers and test runs.

## 3. Open registration

Run `npm run db -- open` in the same private terminal. Supply the same connection details, saved installation ID and database password. Verify the result shows `maintenance false` and `signup true`.

Change only these two entries in the local settings and run the online check again.

```dotenv
PLANNER_MAINTENANCE=0
PLANNER_SIGNUP_ENABLED=1
```

## 4. Deploy on Vercel

Import your GitHub repository as a Next.js project using the repository root, Node.js 24 and the default build settings. Before deploying, add the checked settings under **Environment Variables → Production**. Paste each value separately, without quotes, spaces or a variable name in the value field.

| Variable | Value |
| --- | --- |
| `PLANNER_DATABASE_URL` | Generated restricted connection URL. The shared transaction pooler uses port 6543. |
| `PLANNER_SESSION_SECRET` | Generated 64-character lowercase hexadecimal signing secret. Keep it stable across deployments. |
| `PLANNER_MAINTENANCE` | `0` |
| `PLANNER_SIGNUP_ENABLED` | `1` |
| `PLANNER_DATABASE_CA` | Only when supplied during setup. Use the printed certificate contents with literal `\n` separators. |

Keep production credentials out of Preview and Development. Never expose planner or Supabase variables with a `NEXT_PUBLIC_` prefix. The server accepts only one planner database URL. Never give Vercel a database owner password. Use a separate project for preview accounts.

Deploy and confirm **Ready** on the intended production domain. [Vercel environment changes](https://vercel.com/docs/environment-variables/managing-environment-variables) apply to new deployments. Redeploy after changing settings. Remove the temporary production settings from your local checkout after saving them securely.

## Verify the site

Choose a [Vercel Functions region](https://vercel.com/docs/functions/configuring-functions/region) close to the Supabase database. Every database round trip adds to sign-in time. Keep the [Supabase transaction pooler](https://supabase.com/docs/guides/database/connecting-to-postgres) for the serverless runtime.

1. Open the homepage and edit the demo. Register through `/register`. Everyone uses the same flow. The username `admin` is reserved. Save all five recovery codes and log in.
2. Add a subject, a task and a note. Register another test account in a separate browser profile. Check that its planner starts empty and edits in either account remain private.
3. Check logout and sign back in. Test recovery only with a disposable account. A completed reset replaces its codes and signs out its other sessions.
4. In the browser Network panel, filter by `/api/`. For a new empty account expect `POST /api/session` followed by `GET /api/db/snapshot`. A prompt same-tab reload should need only the snapshot. Compare the durations on a first visit and a repeat login. Keep request headers, bodies and network exports private.

## Deploy a code change

1. Run `npm run check` with disposable settings. For database or authentication changes, also run the [integration suite](REPORT.md#reproduce-the-checks).
2. Review the Git changes. Include new source files and remove obsolete files. Exclude credentials, dumps and local configuration.
3. Push to the production branch connected to Vercel. Verify the **Current** deployment uses the intended commit and domain. Check login, saved records and the intended registration setting. The build runs `next build` and leaves the database and credentials alone.

## Manage access

The database and Vercel must agree. Run `npm run db -- status` to read the installation ID and database switches. Use one command below, then set the matching Vercel Production flags and redeploy.

| Access | Operator command | Maintenance | Signup enabled |
| --- | --- | --- | --- |
| Public registration | `npm run db -- open` | `0` | `1` |
| Existing accounts only | `npm run db -- members` | `0` | `0` |
| Account access paused | `npm run db -- maintenance` | `1` | `0` |

**Database password rotation.** Enter maintenance first. Run `npm run db -- rotate` and save the replacement runtime URL. This revokes planner sessions and reset grants. Update the restricted URL, redeploy, verify access and restore the desired switches. User passwords stay unchanged. If setup was interrupted, check status before retrying. Use rotation if the restricted password was lost.

**Session secret rotation.** Run `npm run auth:generate` once in a private terminal. Replace the signing secret on every instance and redeploy. Active tab proofs become invalid. Users must log in again.

Keep independent, protected backups and test restoration on an isolated target. For an application regression, pause access and restore a known working deployment with compatible settings. Rolling back a build does not roll back stored data.

## Local development

For the public demo, `npm ci` and `npm run dev` are sufficient. For full accounts use a separate local PostgreSQL 15+ cluster with a password for the `postgres` user and the `postgres` database. Follow steps 1–3 with host `127.0.0.1` and the local port, usually `5432`. Keep only these development settings in `.env.local`. Start `npm run dev` and visit [localhost:3000](http://localhost:3000).

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Database authentication fails | The local operator prompt takes the project's database password. The app takes the restricted URL generated by setup. Verify the project reference and role. |
| TLS verification fails | Check the shared pooler hostname and the project's trusted CA. Keep certificate verification enabled. |
| Registration is closed | Check both flags with `npm run db -- status`, then verify the current Vercel deployment has matching values. |
| Sign-in is unavailable | Find `Planner login unavailable` in [Vercel runtime logs](https://vercel.com/docs/logs/runtime). For `INVALID_SESSION_SECRET`, check the exact key name, value length and production scope. Share only the diagnostic label. |
| Privilege or isolation check fails | Keep access closed. Inspect role membership, grants and policies. Never substitute the owner URL. |
