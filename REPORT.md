# Day Planner security and verification

[Product tour](README.md) · [Deployment](DEPLOYMENT.md) · [Browser checks](UI_REPORT.md#browser-checks)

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
- **Privileged paths.** The runtime has no direct account, limiter, deployment or recovery table access. Selected functions expose operations such as login candidate lookup and session creation to the trusted server. [Privilege checks](scripts/verify-privileges.mjs) examine execution grants, function owner and search path, schema access, data grants and policies before access opens. Keep the role URL private. A compromised server or privileged database operator is outside the row-isolation guarantee.

## Authentication and recovery

| Interface | Behavior |
| --- | --- |
| `POST /api/register` | Registration needs both gates open. Normalized names are unique, `admin` is reserved, and the account, initial state and five codes are created together. |
| `/api/session` | POST signs in, GET checks, PATCH renews on activity and DELETE revokes a matching session. Polling alone does not renew access. |
| `POST /api/recovery/verify` and `POST /api/recovery/reset` | Verification consumes a code atomically. Reset requires both a short-lived cookie and an in-memory proof. A successful reset replaces the password and codes and invalidates existing sessions. |
| `/api/account` | PATCH updates the display name. DELETE requires fresh password verification, the account username and `DELETE`. Account rows cascade to the owner's planner records. |
| `/api/account/sessions` | GET lists the caller's active sessions. DELETE requires password confirmation and targets another session of the same account. |
| `POST /api/account/codes`, `/password` and `/sign-out-all` under `/api/account` | Password-confirmed operations replace codes, change credentials or end all sessions. |

The [password implementation](src/lib/password.mjs) uses a SHA-256 prehash followed by salted scrypt. Each new verifier uses a random 16-byte salt, scrypt with N = 131072, r = 8 and p = 1, and a constant-time key comparison. New passwords use 15–256 Unicode code points.

In production a host-only Secure, HttpOnly, SameSite=Strict cookie carries a random session token. The server stores its digest and signs a matching deadline-bound `X-Planner-Session` proof. The browser keeps that proof in memory apart from a short, single-use session-storage handoff for a direct reload. The idle window is 15 minutes and the database maximum is 12 hours. A separate session secret signs proofs and rate-limit keys. Rotate it deliberately across all instances.

Each recovery code contains 128 random bits. The database stores code digests. Grants expire after ten minutes, are tied to the account's credential version and cannot authorize planner requests. Taking another code invalidates a prior grant. The app does not store plaintext codes for later retrieval. Copies, downloaded files and browser printouts are the user's responsibility.

The request layer checks origin and fetch metadata, bounds actual bytes and rejects malformed JSON. Account bodies are capped at 8 KiB, planner writes at 64 KiB and subject moves at 1 KiB. The [database limits](database/schema.sql) use separate one-minute buckets by operation, global demand, address and identifier. Only the Vercel path uses the platform address header. Other deployments share the local address bucket. One scrypt operation runs per worker. Busy workers may respond with 429 even before a database limit is reached.

## Consistency and operations

[Sync](src/lib/sync.mjs) serializes writes per record, checks server timestamps and publishes the five collections together. Reads page by ID with up to 48 rows and a response-size guard. Mixed revisions retry up to three times. HTTP 409 provides only the caller's current row or null. Disconnected queues cannot update a replacement workspace. Bulk actions can issue multiple independent writes. Check individual failures before retrying.

[Database operations](scripts/database.mjs) take a transaction-scoped advisory lock. Setup refuses an existing planner schema or runtime role. Access changes check the installation ID. Opening access checks user state, role attributes, privileges and forced row policies. Maintenance closes both login and registration. Database password rotation requires maintenance and invalidates sessions and password reset grants.

## Reproduce the checks

Use a clean checkout with no real credentials or production environment files. Install Node 24, PostgreSQL 15 or newer, [PgBouncer](https://www.pgbouncer.org/downloads.html) and OpenSSL. Put `initdb`, `pg_ctl`, `pgbouncer` and `openssl` on PATH. Use a regular OS account authorized to create temporary files and bind loopback ports.

```powershell
npm ci
npx playwright install chromium firefox webkit
npm run check
npm audit
npm run test:integration
```

The [integration runner](integration/run.mjs) provisions a disposable cluster. It builds a local transaction pool, runs the database setup and configuration checks and starts the already-built Next.js app behind temporary loopback TLS. Playwright accepts the test certificate inside disposable contexts. Hosted database certificate validation is unchanged. The `--direct` option is a diagnostic subset. The `--screens` option writes selected fictional screenshots to OS temporary storage.

## What to verify

| Area | Expected behavior |
| --- | --- |
| Database setup | A new database contains zero accounts. Repeating setup leaves the database untouched. Unexpected privileges block opening access. |
| Accounts | Registration creates an empty planner and five codes. Only one concurrent use of a code succeeds. Password changes invalidate sessions. |
| Isolation | Three accounts exercise all collections, identical record IDs, links between subjects, stale edits and forged ownership fields. Foreign requests cannot read or modify another account’s data. |
| Transactions | Reused connections release identity on commit, rollback and timeout. Access changes and session revocation wait for admitted work. |
| Browser | [Browser checks](UI_REPORT.md#browser-checks) exercise account creation, demo behavior, recovery, responsive layouts and printing. |

The local suite uses disposable credentials. A successful build cannot verify the deployed environment, hosted connection limits, production TLS or recovery from backup. Test the [deployed site](DEPLOYMENT.md#verify-the-site) separately. Repeat access tests after changes to permissions, identity binding or account handling.
