# Day Planner backend and security report

26 December 2026 · Workspace changes since `b66c36f`

## Release status

**The new backend is implemented and locally verified. The hosted cutover is still required.** Follow [DEPLOYMENT.md](DEPLOYMENT.md) to migrate the existing Supabase database, issue credentials and deploy through Vercel. This report supersedes the earlier first-pass report.

I had no authorized Supabase management connection for the live migration. I made no writes to the hosted database and did not deploy or change Vercel settings. The previous read-only checks returned HTTP 200 with no rows visible in any of the four tables. The old secret loaded by Next.js differed from the SQL value because of environment-variable expansion. Those observations cannot establish that the hosted database is empty. Check the project as its owner before migration.

## Security and storage

- The original browser accepted a constant session token. The new server verifies the admin password with salted scrypt. It issues independent, random 12-hour sessions per sign-in. Only token hashes are stored in PostgreSQL. Production cookies are host-only, Secure, HttpOnly and SameSite Strict. Logout revokes that session, clears browser state and informs other tabs. Changing the password verifier invalidates sessions on updated instances.
- PostgreSQL coordinates login throttling across workers. Each worker also limits simultaneous memory-intensive password checks. API requests check origin and fetch metadata, validate JSON and reject unexpected data. Limits are 4 KiB for login and 64 KiB per record request. Errors hide database diagnostics. Responses disable caching.
- The app now uses a restricted PostgreSQL role and verified TLS through the Supabase transaction pooler. The schema migration moves the original tables into a private schema, removes the shared-header policies and revokes Data API role access. The application needs no anonymous key, service-role key or Supabase admin password.
- Local legacy credential values were removed. The ignored `.env.local` contains empty settings and the previous project hostname for reference. `.env.example` is safe to commit. Updated Git and Vercel exclusions protect local settings, private keys and common backup formats. The machine-specific telemetry file is untracked.
- **Old credentials remain in Git history and potentially old deployments.** I did not rewrite shared history. Until the migration runs, the old hosted policies may still accept the exposed secret. Removing it from the working tree alone cannot revoke it.

## Data integrity and device consistency

| Area | Behavior |
|---|---|
| Shared data | All signed-in devices use one database. A foreground tab checks its revision every 15 seconds and on focus or return. A change causes all four collections to refresh. Background reloads defer during active editing. |
| Complete history | The client requests ordered pages by ID and verifies a common database revision before publishing results. If pages disagree, it retries. Failed reads retain the previous snapshot. The old 180-day cutoff is gone. |
| Write safety | Each row has an ordered queue. Edits and deletes match the last confirmed server timestamp. A stale operation receives HTTP 409 with the current row. Deleted rows cannot be recreated by an edit. Failed writes report the problem and roll back. |
| Linked records | Foreign keys enforce matching subjects. Deleting a book or chapter clears that link while retaining the task. During migration, invalid prior links are recorded in an owner-only archive. |
| Planner logic | Weekly selection excludes the following Monday. Completing, skipping and rescheduling clear obsolete backlog flags. Rescheduling retains the original date. Overnight times are supported. Equal times are rejected. |

## Verification

| Check | Result |
|---|---|
| `npm test` | **27 passed**. Includes database migration, session expiry and revocation, role permissions, shared throttling, record validation, conflict handling, pagination, concurrent changes and calendar logic. |
| Schema migration | Passed on a fresh database, repeated runs and seeded legacy tables, including a separate test built from the baseline SQL. Original data remained available. Tests verified the old policy was removed and previously invalid links were retained in the archive. |
| Desktop and mobile | Chrome with two isolated sessions and a temporary PostgreSQL 17 server. The mobile viewport received desktop creation on polling, then edits and deletion on focus. Logging out on desktop denied further desktop access while mobile remained signed in. All five pages opened and all four collections passed create, edit and delete checks. |
| Deployment tools | Credential generation and the read-only configuration checker passed against the temporary restricted role. No real credentials were printed in the report. |
| Production build | `npm run build` passed. |
| Dependencies | `npm audit --omit=dev` reported zero issues. Full audit reported five development findings through shadcn, two high and three moderate. The suggested major upgrade changes its imported CSS and is deferred to the UI pass. |
| Lint | Backend, scripts, tests and Next configuration passed ESLint. Project-wide lint still reports one existing error in [the library page](src/app/library/page.js#L377) and 31 UI warnings. No rules were suppressed. |

## Remaining limitations

- Hosted policies, TLS through the actual Supabase pooler, Vercel secrets and real device behavior still need verification after deployment. Mobile testing used an emulated viewport on the local production build.
- One account means one shared planner. Everyone with the password can modify all records. There is no separate per-person workspace. Backgrounded phones can delay polling. Records are shared, while device-local display preferences and calendar context can differ.
- Saving requires connectivity. There is no durable offline copy of private study data. A lost response can leave a write uncertain until the next refresh. A changed revision reloads the full dataset in pages, which costs more as history grows.
- UI pages, components, hooks and CSS remain untouched. The next UI pass should address different overnight-hour calculations in the status bar and print view, dashboard date rollover, rejected form edits and generic login errors.

## Engineering references

The changes follow [Supabase pooler guidance](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api), [Vercel response limits](https://vercel.com/docs/functions/limitations), [Vercel request headers](https://vercel.com/docs/headers/request-headers), [Next.js authentication guidance](https://nextjs.org/docs/app/guides/authentication), [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [OWASP cross-site request guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
