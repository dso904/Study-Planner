# Set up Study Planner

[Product tour](README.md) · [Security and tests](REPORT.md) · [Local development](#local-development)

| Your goal | Start here |
| --- | --- |
| Publish an update to an existing installation | [Deploy a code change](#deploy-a-code-change) |
| Explore the demo or develop with a local database | [Local development](#local-development) |
| Set up a new hosted installation | [Create the database](#1-create-the-database) |
| Check access, close registration or rotate credentials | [Manage access](#manage-access) |
| Run automated checks | [Reproduce the checks](REPORT.md#reproduce-the-checks) |

**Existing installations** keep the `day_planner` schema, `day_planner_v2` role and `PLANNER_*` settings. The Study Planner name and visual updates require no migration, credential rotation or database setup. Setup is a one-time operation for a new installation. Never run it against existing data.

## 1. Create the database

Use Node.js 24 and a dedicated Supabase project running PostgreSQL 15 or later. Keep the database password in a password manager. In [Supabase Connect](https://supabase.com/docs/guides/database/connecting-to-postgres), choose the **shared session pooler**. Identify two values in its connection details.

| Prompt | What to enter |
| --- | --- |
| Shared pooler hostname | Only the host, such as `aws-0-region.pooler.supabase.com`. Omit the port and slashes. |
| Project reference | The identifier after `postgres.` in the username. |

Keep the `day_planner` schema private. The app uses a server-side PostgreSQL connection. Supabase Auth, email credentials and browser API keys are unnecessary.

Run the following commands in a private, interactive terminal at the repository root.

```sh
npm ci
npm run db -- setup
```

Enter the host and project reference. At the CA prompt, press Enter to use Node's trusted roots or type the path to the project's trusted PEM certificate. Enter your Supabase database password at the hidden prompt. Use the password exactly as saved, without URL encoding.

The command connects on port 5432, creates the [schema](database/schema.sql), verifies permissions and issues a restricted login. It stops if the planner schema or role already exists. No accounts or example data are created. **Save the installation ID and all printed settings privately.** The ID identifies the target for later operator commands. Keep it outside Vercel.

## 2. Check the settings

Copy just the generated `PLANNER_...` lines into an untracked `.env.local` in this private checkout. Use [.env.example](.env.example) to check field names. First validate the format locally, then inspect the configured database.

```sh
npm run config:check
npm run config:check -- --online
```

Expect every line to say **PASS**. This read-only check uses the restricted role, verifies the database connection and compares both access switches. It also checks permissions, ownership policies, triggers and the absence of an ambient session. The [disposable integration suite](REPORT.md#reproduce-the-checks) exercises cross-account isolation. Stop on any failure. Keep real credentials out of development servers and test runs.

## 3. Open registration

Run `npm run db -- open` in the same private terminal. Supply the same connection details, saved installation ID and database password. Verify the result shows `maintenance false` and `signup true`.

Change only these two entries in the local settings and run the online check again.

```dotenv
PLANNER_MAINTENANCE=0
PLANNER_SIGNUP_ENABLED=1
```

## 4. Deploy on Vercel

Import your GitHub repository as a Next.js project using the repository root, Node.js 24 and the default build settings. The [build script](package.json) runs only `next build`. The fonts and eclipse texture ship with the application. Keep database commands, browser installation and asset generation out of the build. Before deploying, add the checked settings under **Environment Variables → Production**. Paste each value separately, without quotes, spaces or a variable name in the value field.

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

1. Load the intended domain signed out. Confirm the Study Planner title, skip the eclipse and edit the demo. Open `/#demo` directly, then refresh. The link should land on the demo and a refresh should return to the top.
2. Confirm that the site’s registration behavior matches the intended access mode. On a test deployment with registration open, create two disposable accounts in separate browser profiles. Keep the saved codes private. Verify each account starts empty and changes in one are invisible in the other.
3. Sign in with a designated account. Check a saved subject and task, open **Profile → Account settings** and verify logout. Use a disposable account for recovery tests because completing a reset replaces its codes and ends other sessions.
4. For an empty account, filter the browser Network panel by `/api/`. Expect `POST /api/session` followed by `GET /api/db/snapshot`. A prompt same-tab reload with storage available should need only the snapshot. Keep headers, bodies and network exports private.

## Deploy a code change

1. In a clean checkout without production credentials, run `npm ci` and `npm run check`. For changes to account handling, data access or the interface, run the [integration suite](REPORT.md#reproduce-the-checks) after the build.
2. In GitHub Desktop, select the repository and confirm the intended branch. Review **Changes** and commit any intended updates. If they are already committed, check **History** for the expected commit. Exclude credentials, backups, local configuration and build output.
3. Choose **Push origin**. A [Vercel GitHub integration](https://vercel.com/docs/git/vercel-for-github) configured for automatic deployments builds the connected production branch. Check the project's production branch before assuming a push to `main` will update the live domain.
4. On Vercel, match the deployment’s commit to GitHub Desktop, wait for a successful build and confirm the intended production domain points to it. Follow [Verify the site](#verify-the-site). A local build does not verify the hosted configuration.

For a documentation-only update, the visible changes are on GitHub. The [.vercelignore](.vercelignore) file excludes Markdown, `docs/`, scripts and test fixtures from the deployment upload. Application assets belong in `src/` or `public/`.

## Manage access

Keep the database and Vercel settings aligned. Either side can block registration or account access. Run `npm run db -- status` to read the installation ID and database switches. Use one command below, then set the matching Vercel Production flags and redeploy.

| Access | Operator command | Maintenance | Signup enabled |
| --- | --- | --- | --- |
| Public registration | `npm run db -- open` | `0` | `1` |
| Existing accounts only | `npm run db -- members` | `0` | `0` |
| Account access paused | `npm run db -- maintenance` | `1` | `0` |

**Database password rotation.** Enter maintenance first. Run `npm run db -- rotate` and save the replacement runtime URL. This revokes planner sessions and reset grants. Update the restricted URL, redeploy, verify access and restore the desired switches. User passwords stay unchanged. If setup was interrupted, check status before retrying. Use rotation if the restricted password was lost.

**Session secret rotation.** Run `npm run auth:generate` once in a private terminal. Replace the signing secret on every instance and redeploy. Active tab proofs become invalid. Users must log in again.

Keep independent, protected backups and test restoration on an isolated target. For an application regression, pause access and restore a known working deployment with compatible settings. Rolling back a build does not roll back stored data.

## Local development

### Public preview

Use Node.js 24 in a clean checkout. Run `npm ci` and `npm run dev`, then open [localhost:3000](http://localhost:3000) or the port printed by Next.js. The homepage and sample planner work without any server settings.

### Accounts on a local database

1. Create a separate, empty local PostgreSQL 15+ cluster with a password for the `postgres` user and a `postgres` database. Use disposable credentials.
2. Run `npm run db -- setup` once. Enter `127.0.0.1` as the host and the local port, usually `5432`, when prompted. Local setup skips the hosted project reference and CA prompts.
3. Keep the installation ID private. Copy the generated development settings into `.env.local`. Run `npm run config:check -- --online` while access is closed.
4. Run `npm run db -- open` against the same local cluster. Enter the installation ID, set `PLANNER_MAINTENANCE=0` and `PLANNER_SIGNUP_ENABLED=1` in `.env.local`, and repeat the online check.
5. Start or restart `npm run dev`, then register through `/register`. When returning to this installation, reuse its settings. Use `npm run db -- status` to inspect access if needed.

Keep automated tests in a clean checkout without these settings. The [test runner](integration/cluster.mjs) creates its own temporary cluster.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Demo works but login fails | The demo runs entirely in the browser. Check the restricted runtime settings in the correct deployment environment. |
| A push did not update the production site | Compare the pushed branch, commit and Vercel deployment. Check the production domain and build logs. |
| A new tab asks for login | This is expected. A direct reload can resume the original tab when session storage is available. |
| Database authentication fails | The local operator prompt takes the project's database password. The app takes the restricted URL generated by setup. Verify the project reference and role. |
| TLS verification fails | Check the shared pooler hostname and the project's trusted CA. Keep certificate verification enabled. |
| Registration is closed | Check both flags with `npm run db -- status`, then verify the current Vercel deployment has matching values. |
| Sign-in is unavailable | Find `Planner login unavailable` in [Vercel runtime logs](https://vercel.com/docs/logs/runtime). For `INVALID_SESSION_SECRET`, check the exact key name, value length and production scope. Share only the diagnostic label. |
| Privilege or isolation check fails | Keep access closed. Inspect role membership, grants and policies. Never substitute the owner URL. |
