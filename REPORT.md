# Day Planner backend and security report

27 December 2026 · Backend review

This report covers authentication, storage and synchronization. See the [setup guide](DEPLOYMENT.md) for installation instructions and the [UI report](UI_REPORT.md) for browser measurements.

## Security and storage

- The server verifies the admin password with salted scrypt. PostgreSQL stores a random token’s hash, the credential identifier and a fixed 12-hour expiry. Production session cookies are host-only, Secure, HttpOnly and SameSite Strict. The server also requires a signed tab key bound to that cookie and password verifier.
- PostgreSQL coordinates login throttling across workers. Each worker also limits simultaneous memory-intensive password checks. API requests check origin and fetch metadata, validate JSON and reject unexpected data. Limits are 4 KiB for login and 64 KiB per record request. Errors hide database diagnostics. Responses disable caching.
- The app connects through the Supabase transaction pooler with a restricted PostgreSQL role and verified TLS. The schema script creates a private schema, applies row level security to the seven runtime tables and revokes Data API role access. The application needs no anonymous key, service-role key or Supabase admin password.
- Local settings belong in the ignored `.env.local`. Only the blank `.env.example` template belongs in Git. Git and Vercel exclusions also cover private keys and common backup formats.
- Treat credentials disclosed in source control, logs or screenshots as compromised. Revoke or rotate exposed credentials at their issuer. [GitHub’s guidance on sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) explains why deleting a file alone cannot protect a leaked secret.

## Session lifecycle

1. **Sign in.** The server replaces the browser’s previous session. The login form and workspace share the current route, so signing in adds no history entry. A new sign-in locks other planner tabs in that browser.
2. **Refresh.** The tab keeps its key in memory. On page exit it can pass the key through session storage to a reload started within ten seconds. The next document consumes the value once and validates it with the server before showing data. Normal visits and new tabs discard it. If storage is unavailable, refresh requires sign-in.
3. **Stay active.** The server checks the signed 15-minute deadline and database expiry on every protected request. Keyboard, pointer and scrolling activity can request renewal. Focus and periodic sync alone cannot renew access. The planner warns one minute before expiry. A timed-out session cannot renew.
4. **Leave.** Logout locks the workspace, drains pending saves and requests server revocation. Timeout clears the workspace even offline. A cached document hides its contents before suspension and reloads on return. Closing the tab drops normal access, though the database row can remain until expiry or replacement. Use Log out on shared devices.

These controls follow the [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Browsers can [restore session cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) and [restore session storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage). Both credentials together are sensitive. A compromised browser can still act as the user.

## Data integrity and device consistency

| Area | Behavior |
|---|---|
| Shared data | All signed-in devices use one database. A foreground tab checks its revision every 15 seconds and on focus or return. A change causes all four collections to refresh. Open editors retain their draft while the underlying records refresh. |
| Complete history | The client requests ordered pages by ID and verifies a common database revision before publishing results. If pages disagree, it retries. Failed reads retain the previous snapshot. |
| Write safety | Each row has an ordered queue. Edits and deletes match the last confirmed server timestamp. A stale operation receives HTTP 409 with the current row. Deleted rows cannot be recreated by an edit. Failed writes report the problem and roll back. |
| Linked records | Foreign keys enforce matching subjects. Deleting a book or chapter clears that link while retaining the task. During migration, invalid prior links are recorded in an owner-only archive. |
| Planner logic | Weekly selection excludes the following Monday. Completing, skipping and rescheduling clear obsolete backlog flags. Rescheduling retains the original date. Overnight times are supported. Equal times are rejected. |

## Verification

| Check | Result |
|---|---|
| `npm test` | Covers database migration, idle and absolute expiry, revocation, offline logout, refresh, role permissions, shared throttling, record validation, conflict handling, pagination, concurrent changes and calendar logic. |
| Schema migration | Passed on a fresh database, repeated runs and seeded legacy tables, including a separate test built from the baseline SQL. Original data remained available. Tests verified the old policy was removed and previously invalid links were retained in the archive. |
| Desktop and mobile | Chrome with two isolated sessions and a temporary PostgreSQL 17 server. The mobile viewport received desktop creation on polling, then edits and deletion on focus. Logging out on desktop denied further desktop access while mobile remained signed in. All five pages opened and all four collections passed create, edit and delete checks. |
| Setup tools | Credential generation and the read-only configuration checker passed against the temporary restricted role. No real credentials were printed in the report. |
| Production build | `npm run build` passed. |
| Dependencies | The full `npm audit` check returned zero known vulnerabilities after removing unused tooling. |
| Lint | Project-wide ESLint passed with zero warnings. |

## Remaining limitations

- The online check uses the local configuration. It cannot verify the Vercel dashboard, every hosted policy or a particular phone. Use the [sync check](DEPLOYMENT.md#8-check-sync-across-devices) to verify that each browser can read and save changes.
- One account means one shared planner. Everyone with the password can modify all records. There is no separate per-person workspace. Backgrounded phones can delay polling. Records are shared, while device-local display preferences and calendar context can differ.
- Saving requires connectivity. There is no durable offline copy of private study data. A lost response can leave a write uncertain until the next refresh. A changed revision reloads the full dataset in pages, which costs more as history grows.

## Engineering references

The changes follow [Supabase pooler guidance](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api), [Vercel response limits](https://vercel.com/docs/functions/limitations), [Vercel request headers](https://vercel.com/docs/headers/request-headers), [Next.js authentication guidance](https://nextjs.org/docs/app/guides/authentication), [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [OWASP cross-site request guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
