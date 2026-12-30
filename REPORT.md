# Study Planner security and verification

[Product tour](README.md) · [Deployment](DEPLOYMENT.md) · [Browser checks](UI_REPORT.md#browser-checks)

## Verification record

**30 December 2026 · application revision `2d6cfea` · package `study-planner` 0.1.0 · database schema 3**

The checks ran from a clean export of the application on Windows with Node.js 24.24.0, Next.js 16.5.3 and PostgreSQL 17.12 on loopback. The installed versions come from [package.json](package.json) and [the lockfile](package-lock.json).

| Check | Result |
| --- | --- |
| `npm run check` | ESLint passed with zero warnings, all 56 Node tests passed and the production build completed. |
| `npm run test:integration -- --direct --screens` | Passed with a disposable local PostgreSQL cluster. Covered setup, access switches, privilege checks, account isolation, transactions, concurrent recovery, snapshots and local HTTPS browser journeys. |
| [Browser checks](UI_REPORT.md#browser-checks) | Chromium, Firefox and WebKit passed the opening, reload, section link, reduced-motion and profile journeys. Chromium also ran the full workspace and accessibility checks. |

PgBouncer was unavailable for this run. The direct run does not establish behavior through a transaction pooler. No hosted database, deployed Vercel environment, production credentials or backup restoration was tested. The [reproduction steps](#reproduce-the-checks) include the pooled path.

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

- **Boundary.** For private planner data, the browser never chooses an owner or connects directly to PostgreSQL. [Record schemas](src/lib/records.mjs) reject extra fields including `user_id`. The [collection handler](src/lib/database.mjs) restricts methods, table names, columns and cursors. It binds data values as parameters. Unknown or foreign IDs cannot produce a foreign conflict payload.
- **Pool reuse.** [Server connections](src/lib/supabase-server.js) accept the restricted role on the approved hosted pooler, require verified TLS and reject query string overrides. A transaction uses one checked-out client. The database binds a session digest and transaction ID locally. Rollback failures discard the connection. Each Node pool permits two connections, so multiple server instances can still create more load.
- **Database.** Subjects, tasks, books, chapters, notes and state use forced [PostgreSQL row-level security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). The restrictive ownership policy relies on an active, unexpired, version-matched session. Composite keys include the owner. Linked book and chapter keys also include the subject. Triggers reject identity reassignment, stamp changes and increment one account's revision. New assignments require active subjects.
- **Privileged paths.** The runtime has no direct account, limiter, deployment or recovery table access. Selected functions expose operations such as login candidate lookup and session creation to the trusted server. [Privilege checks](scripts/verify-privileges.mjs) examine execution grants, function owner and search path, schema access, data grants and policies before access opens. Keep the role URL private. A compromised server or privileged database operator is outside the row-isolation guarantee.

The database identifiers `day_planner` and `day_planner_v2` remain the schema and restricted runtime role for existing installations. [Runtime checks](src/lib/deployment.mjs) verify the role and schema version. The public name Study Planner does not require a database rename.

## Authentication and recovery

| Interface | Behavior |
| --- | --- |
| `POST /api/register` | Registration needs both gates open. Normalized names are unique, `admin` is reserved, and the account, initial state and five codes are created together. |
| `/api/session` | POST signs in, GET checks, PATCH renews on activity and DELETE revokes a matching session. Polling alone does not renew access. |
| `GET /api/db/snapshot` | Confirms the cookie and tab proof, locks the session and returns account details, revision and the first page of each collection. This private read never renews the session. |
| `POST /api/recovery/verify` and `POST /api/recovery/reset` | Verification consumes a code atomically. Reset requires both a short-lived cookie and an in-memory proof. A successful reset replaces the password and codes and invalidates existing sessions. |
| `/api/account` | PATCH updates the display name. DELETE requires fresh password verification, the account username and `DELETE`. Account rows cascade to the owner's planner records. |
| `/api/account/sessions` | GET lists the caller's active sessions. DELETE requires password confirmation and targets another session of the same account. |
| `POST /api/account/codes` | Replaces all recovery codes and cancels pending reset grants after password confirmation. |
| `POST /api/account/password` | Verifies the current password, changes it, replaces codes and ends all sessions. |
| `POST /api/account/sign-out-all` | Requires the current password and ends all sessions, including the caller’s. |

The [password implementation](src/lib/password.mjs) uses a SHA-256 prehash followed by salted scrypt. Each new verifier uses a random 16-byte salt, scrypt with N = 131072, r = 8 and p = 1, and a constant-time key comparison. New passwords use 15–256 Unicode code points.

In production a host-only Secure, HttpOnly, SameSite=Strict cookie carries a random session token. The server stores its digest and signs a matching deadline-bound `X-Planner-Session` proof. The browser keeps that proof in memory apart from a [single-use handoff](src/lib/tab-session.js) through session storage. Only a direct reload within the ten-second handoff window can pick it up. A fresh visit, history restoration or blocked storage requires a new login. The idle window is 15 minutes and the database maximum is 12 hours. A separate session secret signs proofs and rate-limit keys. Rotate it deliberately across all instances.

Each recovery code contains 128 random bits. The database stores code digests. Grants expire after ten minutes, are tied to the account's credential version and cannot authorize planner requests. Taking another code invalidates a prior grant. The app does not store plaintext codes for later retrieval. Copies, downloaded files and browser printouts are the user's responsibility.

The request layer checks origin and fetch metadata, bounds actual bytes and rejects malformed JSON. Account bodies are capped at 8 KiB, planner writes at 64 KiB and subject moves at 1 KiB. The [database limits](database/schema.sql) use separate one-minute buckets by operation, global demand, address and identifier. Only the Vercel path uses the platform address header. Other deployments share the local address bucket. One scrypt operation runs per worker. Busy workers may respond with 429 even before a database limit is reached.

## Planner data and sync

| Endpoint | Behavior |
| --- | --- |
| `GET /api/db/snapshot` | Starts the workspace with subjects, tasks, books, chapters and notes at a single revision. |
| `/api/db/[table]` | GET reads an allowed collection. POST, PATCH and DELETE create, update and remove records. Updates and deletions check the saved version. |
| `POST /api/db/subjects/order` | Reorders the caller’s subjects after checking the requested items and their versions. |

The public demo holds fictional entries in component state. [Browser tests](integration/browser.mjs) exercise edits and reset while checking that the demo makes no private API calls. Device motion preferences are read from the browser. The app does not persist an animation override.

## Consistency and operations

The login form [prefetches the workspace route](https://nextjs.org/docs/app/guides/prefetching) while credentials are checked. The server commits the rate limit and conditional account lookup together before password verification. A successful login opens the session in a second transaction. The browser then confirms the new cookie and tab proof with the snapshot request. A same-tab reload with a valid handoff starts at that request. Logout clears the workspace immediately. A new login waits for the previous save queue and the revocation attempt to finish. If the server cannot be reached, local sign-out still takes effect. Use **Log out everywhere** from a trusted device once connected.

[Sync](src/lib/sync.mjs) serializes writes per record, checks server timestamps and publishes the five collections together. One [PostgreSQL statement snapshot](https://www.postgresql.org/docs/current/transaction-iso.html) covers the initial reads. Each collection can return up to 512 rows and 800,000 bytes of row data. Larger collections continue by ID with `after` and `batch=1` for up to 512 rows and 4,000,000 bytes per request. Ordinary single-collection reads retain the 48-row limit. Mixed revisions trigger a fresh snapshot, with at most three attempts. HTTP 409 provides only the caller's current row or null. Disconnected queues cannot update a replacement workspace. Bulk actions can issue multiple independent writes. Check individual failures before retrying.

[Database operations](scripts/database.mjs) take a transaction-scoped advisory lock. Setup refuses an existing planner schema or runtime role. Access changes check the installation ID. Opening access checks user state, role attributes, privileges and forced row policies. Maintenance closes both login and registration. Database password rotation requires maintenance and invalidates sessions and password reset grants.

## Login performance

The browser suite checks the request count on an empty planner. Login needs two API requests and a same-tab reload needs one. A separate database test verifies that the snapshot plus two continuation requests return the same 1,501 short notes as 32 ordinary pages.

The following historical measurements compare commit `e13a197` with the introduction of batched reads. The current checks verify request counts and data consistency. They do not rerun this timing comparison. Each value is the median of five fresh Chromium contexts against a local production build with Node 24 and disposable PostgreSQL 17. The timer ran from form submission until the workspace shell appeared in the DOM. The delayed run used a local TCP proxy that held each database response chunk for 20 ms.

| Empty planner | Before | After |
| --- | ---: | ---: |
| Direct loopback | 404 ms | 372 ms |
| Simulated database delay | 1,666 ms | 785 ms |

Local logout took 22 ms in both direct runs from the click to the login field appearing. Server revocation finishes separately. These are local samples. Function startup, database region, network conditions and account history affect deployed timings.

## Reproduce the checks

Use a clean checkout without production environment files or exported credentials. **Never point tests at a hosted database or an existing installation.** The test runner creates its own temporary cluster on loopback. Do not run `npm run db -- setup` as a test prerequisite.

1. Install Node.js 24 and run `npm ci`. The basic check runs lint, Node tests with PGlite and the production build.
2. For integration tests, put PostgreSQL 15 or newer (`initdb` and `pg_ctl`) and `openssl` on PATH. Install [PgBouncer](https://www.pgbouncer.org/downloads/) for the pooled path. Use a regular OS account that can create temporary files and bind loopback ports.
3. Install the [Playwright browser binaries](https://playwright.dev/docs/browsers) for this checkout. Run the basic check before the integration suite so the browser tests use the current production build.

```sh
npm ci
npx playwright install chromium firefox webkit
npm run check
npm run test:integration
```

If PgBouncer is unavailable, use the following command after `npm run check` to run the direct subset and capture screenshots.

```sh
npm run test:integration -- --direct --screens
```

The [cluster helper](integration/cluster.mjs) creates a new data directory and credentials. The default [runner](integration/run.mjs) starts PgBouncer in transaction mode with a one-connection pool. The direct option skips that pool. Both paths exercise the restricted runtime role, configuration checks and a production Next.js server behind temporary local HTTPS. Test contexts accept the local certificate. The hosted app still verifies TLS.

The optional `--screens` flag writes selected fictional browser views to OS temporary storage. It leaves the checked-in [gallery](docs/previews) unchanged. Review images before sharing. Run `npm audit` separately for a current registry advisory check.

## What to verify

| Area | Expected behavior |
| --- | --- |
| Database setup | A new database contains zero accounts. Repeating setup leaves the database untouched. Unexpected privileges block opening access. |
| Accounts | Registration creates an empty planner and five codes. Only one concurrent use of a code succeeds. Password changes invalidate sessions. |
| Isolation | Three accounts exercise all collections, identical record IDs, links between subjects, stale edits and forged ownership fields. Foreign requests cannot read or modify another account’s data. |
| Transactions | Reused connections release identity on commit, rollback and timeout. Access changes and session revocation wait for admitted work. |
| Browser | [Browser checks](UI_REPORT.md#browser-checks) exercise account creation, demo behavior, recovery, responsive layouts and printing. |

The local suite uses disposable credentials. A successful build cannot verify the deployed environment, hosted connection limits, production TLS or recovery from backup. Test the [deployed site](DEPLOYMENT.md#verify-the-site) separately. Repeat access tests after changes to permissions, identity binding or account handling.
