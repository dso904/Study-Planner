# Day Planner security and verification report

**29 December 2026 · Schema 3 · Next.js 16.5.3 · Node 24**

[Owner procedure](DEPLOYMENT.md) · [UI evidence](UI_REPORT.md) · [Test handoff](IMPLEMENTATION_PLAN.md#p9-evidence-and-handoff)

## Release status

The isolated Phase 9 run passed lint, 52 Node tests with zero skipped, the production build and the separate PostgreSQL and browser suite. The dependency audit reported zero known vulnerabilities at the time. The Phase 9 corrections are in `eeef936`. Production database readiness remains an owner check.

## Vercel verification

On 29 December 2026, GitHub's combined commit status and Production deployment records reported **success** for both `7754f96` (through Phase 8) and `eeef936` (Phase 9 fixes and tests). The public checks below were repeated after the newer deployment appeared. Its generated deployment URL returned HTTP 302 to Vercel SSO. The separate production domain listed in repository settings was accessible.

| Read-only check on the listed domain | Observation |
| --- | --- |
| `/`, `/login`, `/register`, `/forgot-password`, `/planner` and `/settings` | HTTP 200, Vercel request identifier, Next.js content, CSP, `DENY` frame protection and `nosniff`. The five non-home pages included `noindex`. |
| Anonymous `GET /api/session` | HTTP 401, `no-store` and no session cookie issued. Missing credentials are rejected before database access. |
| Clean Chromium at 1366px and 390px | Added, completed and reset a fictional demo session. Login, registration and forgotten-password forms rendered. |
| Signed-out navigation to all six workspace routes | Each went to login with the expected internal return path and no workspace shell. The browser allowed same-origin GET requests only, with API paths blocked. Zero browser API attempts and zero page errors were observed. |

A 200 on a workspace URL serves the page shell. Authorization happens at the private endpoints. The public checks did not submit credentials, register users, inspect Vercel secrets, query hosted Supabase or change any deployment. They cannot prove the live schema, exact active domain commit, private login or registration state. Compare the **Current** deployment to the intended release and repeat the [owner smoke checks](DEPLOYMENT.md#10-open-access-in-order) after rollout. The generated URL and project host are intentionally omitted.

## How a request gets its owner

```mermaid
sequenceDiagram
    participant T as Authenticated tab
    participant A as Next.js API
    participant C as Checked-out database client
    participant D as PostgreSQL
    T->>A: Cookie and signed tab proof
    A->>A: Check origin, proof, method and input
    A->>C: Begin transaction and set local timeouts
    C->>D: Check deployment and bind live session digest
    D-->>C: Account UUID or rejection
    C->>D: Lock session and query with owner predicate
    D->>D: Apply row policies and composite constraints
    D-->>C: Owner-scoped fields and record versions
    C->>D: Commit or roll back
    A-->>T: Private response or sanitized error
```

- **Boundary.** The browser never chooses an owner or connects directly to PostgreSQL. [Record schemas](src/lib/records.mjs) reject extra fields including `user_id`. The [collection handler](src/lib/database.mjs) restricts methods, table names, columns and cursors. It binds data values as parameters. Unknown or foreign IDs cannot produce a foreign conflict payload.
- **Pool reuse.** [Server connections](src/lib/supabase-server.js) accept the restricted role on the approved hosted pooler, require verified TLS and reject query string overrides. A transaction uses one checked-out client. The database binds a session digest and transaction ID locally. Rollback failures discard the connection. Each Node pool permits two connections, so multiple server instances can still create more load.
- **Database.** Subjects, tasks, books, chapters, notes and state use forced row-level security. The restrictive ownership policy relies on an active, unexpired, version-matched session. Composite keys include the owner. Linked book and chapter keys also include the subject. Triggers reject identity reassignment, stamp changes and increment one account's revision. New assignments require active subjects.
- **Privileged paths.** The runtime has no direct account, archive, limiter, deployment or recovery table access. Selected functions expose operations such as login candidate lookup and session creation to the trusted server. [Privilege checks](scripts/verify-privileges.mjs) examine execution grants, function owner and search path, schema access, data grants and policies before access opens. Keep the role URL private. A compromised server or privileged database operator is outside the row-isolation guarantee.

## Authentication and recovery

| Interface | Behavior |
| --- | --- |
| `POST /api/register` | Registration needs both gates open. Normalized names are unique, `admin` is reserved, and the account, initial state and five codes are created together. |
| `/api/session` | POST signs in, GET checks, PATCH renews on activity and DELETE revokes a matching session. Polling alone does not renew access. |
| `POST /api/recovery/verify` and `POST /api/recovery/reset` | Verification consumes a code atomically. Reset requires both a short-lived cookie and an in-memory proof. A successful reset replaces the password and codes and invalidates existing sessions. |
| `/api/account` | PATCH updates the display name. DELETE requires fresh password verification, the account username and `DELETE`. Account rows cascade to the owner's planner records. |
| `/api/account/sessions` | GET lists the caller's active sessions. DELETE requires password confirmation and targets another session of the same account. |
| `POST /api/account/codes`, `/password` and `/sign-out-all` under `/api/account` | Password-confirmed operations replace codes, change credentials or end all sessions. |

The [password implementation](src/lib/password.mjs) preserves the original salted scrypt verifier format, including its SHA-256 prehash. Each new verifier uses a random 16-byte salt, scrypt with N = 131072, r = 8 and p = 1, and a constant-time key comparison. New passwords use 15–256 Unicode code points. Login retains compatibility with older passwords.

In production a host-only Secure, HttpOnly, SameSite=Strict cookie carries a random session token. The server stores its digest and signs a matching deadline-bound `X-Planner-Session` proof. The browser keeps that proof in memory apart from a short, single-use session-storage handoff for a direct reload. The idle window is 15 minutes and the database maximum is 12 hours. A separate session secret signs proofs and rate-limit keys. Rotate it deliberately across all instances.

Each recovery code contains 128 random bits. The database stores code digests. Grants expire after ten minutes, are tied to the account's credential version and cannot authorize planner requests. Taking another code invalidates a prior grant. The app does not store plaintext codes for later retrieval. Copies, downloaded files and browser printouts are the user's responsibility.

The request layer checks origin and fetch metadata, bounds actual bytes and rejects malformed JSON. Account bodies are capped at 8 KiB, planner writes at 64 KiB and subject moves at 1 KiB. The [database limits](database/migrations/004-auth.sql) use separate one-minute buckets by operation, global demand, address and identifier. Only the Vercel path uses the platform address header. Other deployments share the local address bucket. One scrypt operation runs per worker. Busy workers may respond with 429 even before a database limit is reached.

## Consistency and migration

[Sync](src/lib/sync.mjs) serializes writes per record, checks server timestamps and publishes the five collections together. Reads page by ID with up to 48 rows and a response-size guard. Mixed revisions retry up to three times. HTTP 409 provides only the caller's current row or null. Disconnected queues cannot update a replacement workspace. Bulk actions can issue multiple independent writes. Check individual failures before retrying.

[Migration](scripts/migrate.mjs) checks the source, takes an advisory lock and runs installation in one transaction. The archive is a separate protected file. [Reconciliation](database/import-owner.sql) compares unchanged fields, IDs, timestamps, subject mappings, links, archived references and owner state before retiring source tables. Migration metadata and the historical link archive remain restricted to operators. Retain backups only as long as operationally necessary and account for them in deletion and incident procedures.

## Reproduce the checks

Use a clean checkout with no real credentials or production environment files. Install Node 24, PostgreSQL server and client tools, [PgBouncer](https://www.pgbouncer.org/downloads.html) and OpenSSL. Put `initdb`, `pg_ctl`, `pg_dump`, `pg_restore`, `pgbouncer` and `openssl` on PATH. Use a regular OS account authorized to create temporary files and bind loopback ports.

```powershell
npm.cmd ci
npx.cmd playwright install chromium firefox webkit
npm.cmd run check
npm.cmd audit
npm.cmd run test:integration
```

The [integration runner](integration/run.mjs) provisions separate disposable clusters. It builds a local transaction pool, runs the migration and configuration commands and starts the already-built Next.js app behind temporary loopback TLS. Playwright accepts the test certificate inside disposable contexts. Hosted database certificate validation is unchanged. The `--direct` option is a diagnostic subset. The `--screens` option writes selected fictional screenshots to OS temporary storage.

| Phase 9 evidence | Result |
| --- | --- |
| Windows, Node 24.24.0, npm 11.21.3, Next.js 16.5.3 | ESLint passed, 52 Node tests passed, zero skipped, production build generated 26 static outputs plus dynamic handlers |
| PostgreSQL 17.7, PgBouncer 1.26.1 | Fresh install, schema 2 update, both legacy layouts and retries passed. Both custom legacy archives restored into isolated databases and matched the originals. |
| Migrated account plus two new accounts | All five collections, shared IDs, linked records, forged ownership, stale edits, deletion, simultaneous subject moves and single-use recovery passed. |
| Concurrent clients on one pooled backend | Reused backend PID, identity reset after commits, errors, rollback and timeout. Maintenance and revocation locks held during admitted work. Additional grants blocked reopening. |
| Local performance observations | An indexed 1,501-note history loaded over 32 pages in 129 ms. Process peak RSS moved from 191 to 192 MiB during the concurrent password check. These are observations from one run, not capacity targets. |
| Playwright 1.66.1 and axe | See the [browser and accessibility results](UI_REPORT.md#what-was-checked). |

## Remaining risks

The tests used synthetic credentials and fixtures. They cannot certify the owner's database contents, managed pooler behavior, TLS chain, actual regional latency, serverless concurrency limits or recovery of a lost production verifier. Offline logout locks the tab but may fail to revoke the remote session. Use a trusted device to end other sessions. The application has no email fallback or durable offline queue. A dependency audit is time-specific. Review advisories and repeat the rehearsal before releasing future schema or authorization changes.
