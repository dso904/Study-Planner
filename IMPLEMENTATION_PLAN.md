# Day Planner multi-user implementation plan

**Last updated 2026-12-29 · Baseline `main` at `6bd411c` · P1–10 complete**

**Owner handoff.** Read [DEPLOYMENT.md](DEPLOYMENT.md) before making any production changes. The multi-user implementation and Phase 9 corrections are recorded in `7754f96` and `eeef936`. Vercel reported Production success for both. [Public verification](REPORT.md#vercel-verification) passed on the listed domain. Hosted database inspection was excluded by request. Migration status, real owner login, account data reconciliation and the decision to open signup remain with the owner.

## Working agreement and handoff

This file preserves the approved plan and historical handoffs. Use the current [tour](README.md), [deployment procedure](DEPLOYMENT.md), [security report](REPORT.md) and [UI review](UI_REPORT.md) for the delivered application. Read [AGENTS.md](AGENTS.md) and the relevant guides in `node_modules/next/dist/docs/app/` before writing code. Respect the installed version and its upgrade notices.

| Phase | Deliverable | Status |
| --- | --- | --- |
| P1 | Account and planner schema, ownership constraints, restricted roles and policies | Verified in P9 locally |
| P2 | Owner migration, fresh installation, rollback and configuration tooling | Verified in P9 locally |
| P3 | Registration, sessions, recovery codes and account operations | Verified in P9 locally |
| P4 | Authorized planner API, safe database transactions and per-user sync | Verified in P9 locally |
| P5 | Route separation, private state lifecycle and account switching | Verified in P9 locally |
| P6 | Editable subjects throughout the existing planner | Verified in P9 locally |
| P7 | Public website and interactive temporary planner | Verified in P9 locally |
| P8 | Login, registration, recovery, onboarding and account settings screens | Verified in P9 locally |
| P9 | Complete test suite, migration rehearsal, security review, debugging and cleanup | Passed locally |
| P10 | Repository documentation, examples and release handoff | Complete |

**Phase order is a user requirement.**

Work in pairs only (P1–2, P3–4, P5–6, P7–8, P9–10). Stop after each pair. Wait for the user's instruction to start the next two phases.

- P1–P8 are implementation only. Read dependencies and write the planned code, SQL, and tooling. Keep a list of issues for P9. Defer test development and execution, linting, builds, local previews, browser checks, migration runs, configuration probes, security scans, full code review, debugging and cleanup to P9. Do not trigger automated test or deployment pipelines early. Keep unfinished code away from production.
- Mark coding phases **Written, unverified** when their deliverables are present. This status carries no assurance that the code runs. Perform all integration checks and corrective passes together in P9. P10 follows only after P9 passes. If P10 exposes a code defect, reopen P9 and repeat affected checks before finishing P10.
- On every pause or phase transition, update the table, the resume paragraph above and the log below. Record the exact last completed item, files touched, pending decisions, deferred issues, and the next concrete action. Include a commit reference if available. Never store credentials, recovery codes, private data or connection strings here.
- On resumption, read this file, inspect the current working tree and existing changes, and continue at the first unfinished item. Preserve unrelated work. Track partial progress even when there is no commit. Only report verified behavior with P9 evidence.

| Date | Phase | Handoff |
| --- | --- | --- |
| 2026-12-29 | Plan | Recorded approved scope and sequence. Added a discovery link in AGENTS.md. Next action is P1 when implementation is requested. |
| 2026-12-29 | P1 | Wrote database/migrations/001-accounts.sql, 002-planner.sql and 003-isolation.sql. Use a single owner transaction with the import between 002 and 003. No execution. P9 must cover grants, RLS, cross-account constraints, triggers and transaction reuse. Next is P2. |
| 2026-12-29 | P2 | Wrote scripts/migrate.mjs, scripts/migration-source.mjs, database/import-owner.sql and src/lib/deployment.mjs. Updated supabase-scheme.sql, database/rotate-login.sql, src/lib/supabase-server.js, scripts/check-config.mjs, scripts/generate-auth.mjs and package.json. P9 must rehearse both historic layouts, backup and restore, version gates and retries. No pending product decision. Pause before P3–4. |
| 2026-12-29 | P3 | Wrote database/migrations/004-auth.sql, src/lib/{auth-support.mjs,api-auth.js,recovery.mjs,account.mjs}, session/register/recovery/account route handlers. Updated deployment.mjs, migrate.mjs, migration-source.mjs and rotate-login.sql for schema 3. P9 must include credential races, concurrent code use, cross-tab reset and session revocation. Next is P4. |
| 2026-12-29 | P4 | Updated src/app/api/db/[table]/route.js, src/lib/{database.mjs,records.mjs,api-auth.js,deployment.mjs,supabase-server.js} and 004-auth.sql. Planner CRUD now uses a bound, locked session with explicit ownership and per-user revisions. P9 must cover concurrent maintenance, revocation, scope of conflicts and pooled sessions. No pending product decisions. Stop before P5–6. |
| 2026-12-29 | P5 | Split src/app routes into (workspace) and (public). Updated root layout, session-root, client-layout, login-page, navigation, store-hydrator and src/lib/{auth,api,atoms,view,tab-session,sync}. New per-session store and sync queue. P9 must cover concurrent logout, reload, history, cross-tab replacement, late callbacks and five-collection snapshots. Next is P6. |
| 2026-12-29 | P6 | Updated all five planner pages, shared components, print and task editors, subject-editor, workspace CSS, subjects.mjs, records.mjs, atoms.js, database.mjs and sync.mjs. Added /api/db/subjects/order for atomic adjacent moves. P9 must cover gaps and ties in order, simultaneous moves, archival and referenced deletion, zero/many subjects, accessibility, print and mobile. No pending product decisions. Pause before P7–8. |
| 2026-12-29 | P7 | Wrote src/app/(public)/{layout.js,page.js,public.css,home.css,opengraph-image.js}, src/components/{site-nav,planner-demo}.jsx. Demo uses local fictional sample sessions. P9 to cover navigation, temporary state disposal, keyboard and touch interactions, share image and responsive layout. Next is P8. |
| 2026-12-29 | P8 | Wrote public account routes and styles, account-fields, save-codes, login-page, account-client and settings. Updated auth, recovery, session-root, client-layout, planner, subjects, task-modal and calendar styles. Paused after implementation. Next is the comprehensive P9 review, testing and correction phase, followed by P10. |
| 2026-12-29 | P9 | Updated tests, frozen SQL fixtures, integration scripts, dependencies, Vercel exclusions, migration and privilege guards, account validation, library, shared UI, demo, root metadata and styles. Final clean run passed including concurrent moves with tied positions, revocation and maintenance locking. See P9 evidence below. |
| 2026-12-29 | P10 | Updated README, DEPLOYMENT, REPORT, UI_REPORT, AGENTS, .env.example, script help, SQL usage notes, banner, 14 screenshots and two PDFs. Verified the public deployment, CLI help, offline configuration, lint, PowerShell syntax, links and preview files. No production writes. Owner to follow the runbook starting with source discovery and protection of the original verifier. |

### P7–8 implementation handoff

- The home redirect and temporary Settings page described in the earlier handoff have been replaced. P7 uses bundled Inter with display optical sizing and the existing twilight artwork. Verify layout and live interaction across screen sizes, the static share image and demo isolation, including router history. Inspect browser requests on a clean signed-out visit.
- P8 uses /register, /login, /forgot-password, /reset-password and /recovery-codes. One-time handoffs live only in account-client.js memory with page navigation guards and a ten-minute deadline. In P9 explicitly verify reload, Back/Forward, hidden routes, simultaneous tabs, grant replacement, failed responses, one-time downloads, settings password change and navigation after revocation. Include signup gates, expired sessions, account deletion and the migrated owner's first recovery setup. Review all modified and untracked files, including those from earlier pairs. No unresolved product decisions.
- P9 needs isolated configuration and disposable database instances. Never run the migration or destructive checks against the owner's live database. P10 must deliver the requested step-by-step rollout procedure based on actual rehearsal results.

### P5–6 implementation handoff

- SessionRoot runs the lifecycle monitor across routes. The private ClientLayout alone mounts the session's Jotai store and hydrator. Keep the public demo independent from these. Public / currently redirects to login until P7. Keep the common Next.js root when moving between login and workspace so the tab proof survives.
- P8 should replace the existing login presentation, add the remaining account screens under src/app/(public)/(account), and complete the account overview at src/app/(workspace)/settings/page.js. Preserve login's allowlisted next destination. useSession() returns null while checking, false while locked or an object with id, account and store. verifyCredentials performs login plus an authenticated GET. Use sessionRevoked(capturedSessionId) for an already revoked session. Keep one-time codes outside the retiring workspace and guard account responses by session identity.
- P6 exposes useSubjects() with all, active, archived and byId. Each derived subject has a readable tint as well as its original saved color. Persist only schema fields. P8 can extend the existing empty planner prompt for first use. Keep public demo records out of workspace stores. P10 must include the detailed procedure requested by the owner.

### P3–4 implementation handoff

- Current **schema version 3** still uses role day_planner_v2. Fresh and legacy installs automatically include 004-auth. Only a previously installed intermediate schema 2 uses the separate --update command with maintenance, backup and installation ID. Do not execute before P9. P10 must deliver the detailed owner procedure requested by the user.
- P5 uses the existing session POST with username/password, followed by GET for account.username, account.displayName, account.needsCodes and version. PATCH renews the tab proof, DELETE signs out. Use the same X-Planner-Session proof on protected requests. Keep proof across internal navigation and reset private state on every session change. Load subjects with the other four collections. Existing bulk actions use individual scoped writes.
- P6 uses UUID links and nullable subject_id for Others. Never submit subject_name. Subjects require id, name, color, icon, sort_order and archived_at (null for active). Use subjectIcons from records.mjs or move that constant to a browser-safe module without importing server dependencies. Preserve the returned updated_at string exactly for edits and deletes.
- P8 sends JSON with no extra fields. POST /api/register takes username, displayName and password. Validate confirmation locally. New passwords allow 15–256 Unicode code points. Registration returns codes, then the user signs in. POST /api/recovery/verify takes username and code, returns an in-memory proof and sets a reset cookie. POST /api/recovery/reset takes that proof and password, returns replacement codes. Preserve the proof in memory between reset steps, never in URLs or persistent storage.
- Account PATCH /api/account takes displayName. GET /api/account/sessions returns sessions with is_current. Other actions require currentPassword. DELETE /api/account/sessions adds sessionId for another session. POST /api/account/sign-out-all and POST /api/account/codes take just currentPassword. POST /api/account/password adds newPassword. DELETE /api/account adds confirmUsername and confirm set to DELETE. Respect signedOut and display returned codes exactly once, including after password changes. P9 must exercise lost responses and expired proofs.

### P1–2 implementation handoff

- The old SQL bootstrap now refuses execution. The migration entry point is `npm run db:migrate --` with one of `--status`, `--fresh`, `--upgrade`, `--maintenance`, `--owner-access` or `--enable-signup`. Do not run it before P9. The schema starts closed with a new NOLOGIN role `day_planner_v2`. The old runtime credential cannot serve v2. Issue a new **database role** credential in maintenance via database/rotate-login.sql. The personal planner password stays unchanged. Existing UI/API code is intentionally incompatible until later phases.
- Owner tooling runs separately from Vercel with an isolated `PLANNER_MIGRATION_URL` for postgres (local, Supabase direct or session connection), optional `PLANNER_MIGRATION_CA_FILE`, `PLANNER_MAINTENANCE=1`, `PLANNER_SIGNUP_ENABLED=0`, and for upgrade the original `PLANNER_PASSWORD_HASH` plus `PLANNER_BACKUP_DIR` outside the repository. Provide compatible pg_dump and pg_restore binaries on PATH and a private backup directory. Controls require the installation UUID from status as `PLANNER_INSTALLATION_ID`. Owner access clears maintenance while keeping registration closed. Opening signup is separate. No hosted owner credentials belong in runtime config.
- Rehearse restoring the custom archive in isolation with matching source roles and any before-restore.sql dependency, then pg_restore --exit-on-error --single-transaction. Archive listing alone is insufficient evidence of restoration. In P9 use the frozen source schemas from commits 6bd411c and de98489 as private fixtures with **all embedded historical credentials redacted**. Existing tests that load supabase-scheme.sql and expect the old role must be updated in P9.
- Runtime uses the v2 role URL, optional existing CA, `PLANNER_SESSION_SECRET` (64 lowercase hex from the private generator) and explicit 0/1 maintenance and signup switches. Both server and database must allow access. P10 updates .env.example and deployment docs. P3 must enforce the signup gate inside the registration function and use `database().transaction(work, { signup: true })`. Add narrow account functions with fixed search paths and revocations in the same transaction. Runtime has no direct grants on users, sessions, recovery, limits or deployment. User creation seeds state automatically. Password changes invalidate sessions and reset grants.
- P3–4 must verify tab proof first and pass the cookie token's SHA-256 hex digest to `select day_planner.bind_session($1)` inside `database().transaction(async client => ...)`. Reject null. Use the returned UUID for explicit owner predicates on the **same** client. Do not use separate pool queries for binding and access. Propagate transaction failures for rollback. Make all ID conflicts composite. subject_name is absent from the new tasks table. Read subjects by UUID. Align P6 icon keys with 002-planner.sql.

## Decisions that carry across every phase

1. Keep Next.js App Router, React, Jotai, the same-origin server API, `pg`, Supabase PostgreSQL and Vercel. Accounts use **username, password and offline recovery codes only**. No email field, email delivery, OTP, external identity provider, authenticator integration, separate registration or paid authentication service. Hosting and database usage remain subject to their existing limits.
2. Preserve the existing `admin` username, password, planner history, links and timestamps. Reserve that username before enabling signup. It identifies a personal workspace with the same permissions and customization as every other account. There is no administrative view into other users' planners.
3. Every private record belongs to a single account. Derive identity on the server for every request. Enforce access again at the database. Scope synchronization, conflict recovery, derived statistics, printing and browser memory to that identity.
4. Subjects are editable database records. The five legacy subjects exist only as migration input for the existing owner. New users start empty. Fictional public demo fixtures are isolated from every real account.
5. Design a new public website, interactive demo and account screens. Preserve the authenticated planner's visual design, layout, workflows, shortcuts, mobile navigation, calendar and print themes. Limit workspace UI changes to necessary routing, account controls, subject management, dynamic rendering and empty states.
6. Keep public signup disabled by default until the complete suite passes, the production migration is authorized and the owner can access the migrated planner. Planning, coding and rehearsal do not authorize a production cutover.

## P1 · Database ownership and schema

Start with [supabase-scheme.sql](supabase-scheme.sql) and [database/rotate-login.sql](database/rotate-login.sql). Use ordered, versioned files under `database/migrations/`. Give fresh setup and upgrades a common final schema. Prevent an older bootstrap path from reinstalling permissive policies. Keep the private `day_planner` schema outside the Data API.

| Relation | Planned contract |
| --- | --- |
| `users` | Server-generated UUID, normalized unique username, display name, salted password verifier, credential version, account status and timestamps. Keep secrets outside all planner response schemas. |
| `recovery_codes` | Account, issuance batch, digest, issuance and consumption metadata. Enforce single use and revoke replaced batches. |
| `reset_grants` | Digest of an opaque temporary token, account, credential version, expiry and consumption state. Restrict to password reset only. |
| `sessions` | Hashed session token, account FK, credential version, creation and expiry, safe metadata for session management. Invalidate all legacy sessions once. |
| `login_limits` | Independent bounded buckets for signup, login and recovery, keyed by action and privacy-preserving account/IP identifiers. Expire stale buckets. |
| `subjects` | Owner, stable UUID, name, validated color, icon key, sort order, archive time, creation and update timestamps. Unique normalized names within one account. |
| `tasks`, `chapters`, `books`, `notes` | Required owner FK, stable record IDs, existing content and version timestamps. Use owner-scoped primary or unique keys for client-generated IDs. |
| `state` | One row per account with monotonically increasing revision. Initialize atomically with registration or owner import. |
| `unresolved_links` | Preserve the historical archive under migration-owner privileges. Keep it inaccessible to planner clients and runtime queries. |

- Replace the existing `planner_runtime` allow-all policies. Check every applicable policy because permissive policies can combine. Enable and force row-level security on private planner relations and state. Apply ownership checks to current and proposed rows. Missing, empty or invalid identity must fail closed. Prevent changing a record's owner.
- Keep the runtime role separate from owners, with no DDL, truncate, role escalation or RLS bypass. Revoke public and Data API access. Restrict credential, recovery, session and limiter operations to narrow server-only interfaces. Never expose these relations through the generic collection API. Harden privileged functions with explicit grants, qualified objects and a fixed search path.
- Use owner and subject in foreign keys for task-to-book and task-to-chapter links. Books and chapters require an owned subject. Allow a subject-free task only under the existing Others rule with no book or chapter. Removing a book or chapter clears just that reference. Block deletion of a referenced subject. Preserve archived links.
- Replace the singleton revision trigger. Increment only affected owners' revisions in the same transaction, including deletes, subject edits, bulk changes and foreign-key cleanup. Retain monotonic row timestamps. Index owner plus pagination ID, date, subject and linked records where needed. Keep session expiry and limiter cleanup efficient.

## P2 · Existing owner and migration tooling

Write the migration runner, schema version guard, preflight and reconciliation logic, backup/restore procedure inputs and fresh-install path. Update `scripts/check-config.mjs`, `scripts/generate-auth.mjs` and the database credential rotation script as needed. **Do not execute them during this phase.**

1. Identify fresh, recognized legacy public, current private and already-upgraded schemas. Reject mixed copies, conflicting owner markers, unknown schemas and ambiguous data. Serialize migrations. Never allow the first public registrant to inherit records.
2. Require an isolated migration connection with the necessary privileges. Import the existing `PLANNER_PASSWORD_HASH` verifier through a private parameterized operation. Preserve the existing scrypt format and password. Never print or embed secrets in SQL, arguments, logs, artifacts or source control. Use a separate server-only session-signing secret. Retire the old environment variable after successful cutover and the rollback window.
3. In maintenance mode, create the owner once and persist the mapping to its UUID. Insert the original five subjects with matching legacy labels, colors, order and icons, including subjects with no records. Map old text IDs to owner-scoped UUIDs. Remap every task, chapter and book. Preserve subject-free tasks, notes, book/chapter relationships and historical archives. Stop on unexplained values instead of discarding them.
4. Backfill ownership before enforcing non-null constraints. Preserve IDs, dates, statuses, time spent, original dates and timestamps without firing normal edit triggers during backfill. Compare per-table counts, ID sets, field values, link mappings and orphan counts against the source. Abort on discrepancies. Install final constraints, policies and triggers, seed state, revoke old sessions and record the migration version atomically.
5. Support safe retries without reassigning rows, resetting passwords or duplicating subjects. New installations have no inherited account or default password. Reserve the legacy name and explicitly distinguish fresh setup from owner import. Keep rotation of database credentials separate from the planner password.
6. Prepare a maintenance switch and signup switch enforced on the server. Refuse incompatible app/schema combinations. Prevent old deployments, previews or local clients using legacy access from writing after cutover. Provide a restore path for a failed upgrade. Never roll back to a shared workspace over multi-user data.

## P3 · Independent authentication and recovery

Work in `src/app/api/`, `src/lib/api-auth.js`, `password.mjs`, `session-policy.js`, `http.mjs` and new server-only account modules. Keep the existing session route semantics. The following paths are proposed interfaces for P5–P8.

| Operation | Server behavior |
| --- | --- |
| `POST /api/register` | Enforce signup switch and limits. Validate display name, username and password. Normalize username consistently, reserve protected names and enforce uniqueness in PostgreSQL. Atomically create user, state and first recovery batch. Return codes once through a private response. |
| `/api/session` | POST signs in, GET checks without extending, PATCH renews after real activity, DELETE revokes the matching session. Return only minimal account details and that user's revision. |
| `POST /api/recovery/verify` | Validate username and one saved code. Atomically consume it and issue a short-lived reset-only grant. Return the same generic failure for missing accounts, wrong or spent codes. |
| `POST /api/recovery/reset` | Require the grant, enforce password policy, consume once, update verifier and credential version, revoke all sessions and remaining grants, rotate codes and require fresh login. |
| `/api/account/*` | Update display name, change password, replace recovery codes, list and revoke own sessions, sign out everywhere and confirm account deletion. Require fresh password verification for sensitive changes. |

- Keep the current salted scrypt verification path for existing passwords. For new passwords use a documented length policy, support passphrases, paste and password managers, bound input size and never silently truncate. Limit expensive checks per worker. Replace the global single-account throttle with shared database limits per operation, account and trusted client address plus aggregate abuse protection. Handle duplicate registration races and avoid disclosing private details in errors.
- Proposed defaults are five independent random codes with at least 128 bits of randomness each and a ten-minute reset grant. Store only digests of codes and tokens. Bind grants to the user, purpose and credential version. Keep grants in Secure, HttpOnly, same-site cookies in production. Keep codes out of URLs, persistent browser storage, logs, analytics and caches. Reject concurrent reuse. Expire stale grants. Permit authenticated regeneration after password confirmation if a response is lost.
- Preserve the host-only session cookie, server revocation, per-tab proof, 15-minute inactivity limit, one-minute warning, 12-hour maximum and reload handoff. Bind proofs to their session and expiry using a separate server secret. Polling and focus cannot extend a session. Reject disabled users, expired credentials or mismatched versions. Prevent stale tabs from revoking a newer login.
- Retain same-origin and fetch metadata checks, strict request shapes and byte limits, private no-store responses and redacted errors. Restrict return destinations to known internal planner routes. Never grant workspace access via a reset credential. Account deletion must only affect the reauthenticated owner and requires explicit confirmation.

## P4 · Protected data access and sync

Update `src/app/api/db/[table]/route.js`, `src/lib/database.mjs`, `records.mjs`, `supabase-server.js` and the session revision lookup together.

1. Validate the request and allowlist tables, methods, columns and cursors. Only subjects, tasks, chapters, books and notes are planner collections. Reject ownership fields, unexpected payloads, invalid icon/color values and unrecognized fields. Bind data values as SQL parameters. Keep identifiers under server control.
2. Use one checked-out `pg` client per protected transaction. Verify the session and credential version before accessing planner data. Establish transaction-local identity from the verified server session. Scope every query explicitly to that owner as well as enforcing RLS. Commit on success, roll back on failure and release or discard the connection safely. Never rely on a session-wide setting surviving the Supabase transaction pooler.
3. Preserve certificate and hostname verification for hosted PostgreSQL, restricted role authentication, server-only secrets, timeouts and private HTTPS responses. PostgreSQL authenticates the application role. The server authenticates each person and binds that identity to the operation. Treat privileged operators and a compromised server as separate risks. Restrict their access and logging accordingly.
4. Scope lists, pagination, inserts, updates, deletes, bulk operations, relationship lookups and conflict recovery. The current 409 fallback fetches by ID alone. Only return an owned current row for a real stale edit. Missing and foreign records must be indistinguishable. Use owner-scoped uniqueness to avoid revealing another account's IDs. Preserve optimistic timestamps, duplicate handling and deletion safety.
5. Get each page and its user's revision in one snapshot. Keep page size and response byte limits, stable ordering and bounded retries. Replace the session cross join with the account-specific revision. A write by B must leave A's revision untouched. Do not cache private data between users.

## P5 · Routes and private browser state

Use a common root layout with public and workspace route groups. Move the current `src/app/page.js` calendar to `/planner`. Update sidebar, topbar, dashboard links, active navigation and route-specific CSS. Keep `/dashboard`, `/subjects`, `/library` and `/backlogs`. Add `/settings`. Public routes are `/`, `/login`, `/register`, `/forgot-password` and `/reset-password` plus the one-time recovery code screen.

- Scope `client-layout.jsx` and `store-hydrator.jsx` to private routes. Preserve the tab proof across client navigation from login to the planner without exposing it in URLs. Keep public pages independent of planner hydration. Signed-out deep links should return to the intended allowed page after login. A locked shell must never paint private data. Mark account and workspace routes noindex.
- Update `auth.js`, `tab-session.js`, `api.js`, `sync.mjs`, `atoms.js` and `view.js`. Create a fresh workspace store and sync lifecycle per authenticated session. Bind every pending request, queue and callback to that session. Ignore late successes, failures, renewals and notifications from older sessions.
- Lock immediately on logout, replacement or timeout. Drain eligible pending writes only with the original credentials, otherwise cancel them. Clear all five collections, revision, drafts, filters, selections, timers, print previews, charts and cached derived state. Ensure browser history, offline expiry, reload and other tabs cannot restore a prior user's screen.
- Preserve focus and 15-second foreground sync, ordered writes, conflict reporting and same-account mobile/desktop behavior. Publish only a consistent five-collection snapshot. Keep a failed refresh's prior data only within the same valid session.

## P6 · Personal subjects and planner integration

- Replace the fixed array in `src/lib/subjects.mjs`, its export in `atoms.js`, the static map in `components/shared.jsx` and the subject enum in `records.mjs`. Use reactive ID lookups and an allowlist of bundled icon keys. Validate names and colors server-side. Use accessible contrast and a safe fallback icon. Subject names are display data, never identifiers.
- Extend the existing Subjects page with create, rename, color, icon, reorder, archive, restore and confirmed deletion controls. Keep keyboard alternatives for reordering. Support zero, one and many subjects. Offer archive for any subject in use. Archived subjects remain visible on historical records and reports, and are excluded from new assignments. Preserve unchanged archived links when editing unrelated fields.
- Resolve names and appearance from the current subject UUID so a rename updates every view without rewriting historical tasks. Eliminate reliance on stale `subject_name` copies after migration. Clear invalid book/chapter choices on subject changes. Remove the Library assumption that `SUBJECTS[0]` exists.
- Wire the calendar, task modal, chapter cards, library filters, backlog labels, dashboard totals and charts, quick actions and daily/weekly print output. Preserve the Others category, overnight tasks, date handling, streaks, rescheduling, drag-and-drop, keyboard shortcuts, bulk actions and existing mobile presentation.
- Provide an empty first-use prompt to create a subject or continue without one. No hidden default subjects, five-card layout assumption or admin-specific behavior may remain in the running planner.

## P7 · Public website and interactive planner demo

Design the homepage for someone who has never used Day Planner. Within the first screen visitors should understand what the product does, see a believable schedule and have a clear way to try it, register or log in. All public content should work without a live planner database.

### Page sequence

| Section | Content and interaction |
| --- | --- |
| Navigation | Day Planner brand, Features, How it works, Try the planner, Log in and a prominent Create account button. Use an accessible compact menu on phones. |
| Hero | Lead with a concrete benefit such as “See your week. Make time for what matters.” Explain how tasks, subjects and progress fit together. Pair the headline with a functional sample schedule. Offer Try the planner and Create account. |
| Interactive tour | Invite the visitor to schedule a study session, complete a task and move missed work to tomorrow. Show the resulting changes in time blocks, completion counts and backlogs. Let visitors explore freely or reset. |
| Product story | Show a realistic workflow from creating a subject and linking a chapter or book to scheduling time, finishing work and reviewing progress. Explain when day, week and agenda views help. |
| Features and benefits | Illustrate custom subjects, library, quick notes, progress and streaks, backlog recovery, device sync and printable day/week plans. Use focused product examples, concise copy and real capabilities. |
| Privacy and FAQ | Explain personal workspaces, temporary demo data, online saving, username login, recovery-code responsibilities and the difference between a demo and an account. Avoid absolute security claims or invented testimonials. |
| Closing and footer | Repeat Create account and Log in after the tour. Include working links to the demo, feature sections and account help. Avoid placeholder destinations. |

### Demo behavior and boundaries

- Mount a separate client component with fictional relative-date fixtures, a small in-memory store and a visible **Temporary demo** label. Use pure scheduling and formatting helpers where useful. Keep all fixture subjects and IDs local to the demo.
- Allow date/view switching, creating or editing a sample task, completing it, rescheduling a backlog item and resetting the sample week. Update at least one meaningful progress visualization live. Provide tap and keyboard controls for every drag interaction.
- Do not mount the authenticated provider, session checks, sync engine or database adapters. No planner API calls, cookies for demo state, persistent storage, personal records or automatic transfer to registration. Discard edits on reset, leaving the demo page or reload, including history restoration. Explain this before accepting input. A real account always starts with its own data.

### Visual direction

Use a midnight canvas, luminous violet and blue accents, crisp high-contrast type, fine calendar lines and restrained twilight imagery. Let the schedule be the main illustration. Pair a distinctive locally bundled display face with the existing Inter body type and tabular time labels. Use generous spacing, responsive type, deliberate section transitions and subtle motion tied to interactions such as completing a task. Keep headings readable over artwork. Avoid autoplay distractions, decorative control lookalikes and horizontal overflow.

Scope new styles to public and account routes. Use semantic sections, visible focus, touch-sized controls, descriptive labels, reduced motion and non-color status cues. Render the core marketing copy and links in HTML, hydrate only interactive areas, size assets to avoid layout shifts and defer below-the-fold media. Include accurate page metadata and a share preview with fictional data only.

## P8 · Account screens and first use

Use the same typography and visual language on all public forms. On wide screens pair a focused form with a small fictional planner illustration or meaningful product tip. On phones prioritize the form and primary action. Support keyboard navigation, autofill, password managers, reveal controls, inline validation, accessible error summaries, loading states, retry and double-submit prevention.

1. **Register.** Display name, unique username, password and confirmation. Explain username rules and offline recovery before submission. Link to login. Handle closed signup, invalid input, unavailable username, throttling and lost connections. Never echo password values into responses.
2. **Save recovery codes.** Show the batch once, with explicit copy and plain-text download actions, a shared-device warning, confirmation of safe storage and a clear explanation of what happens if both password and codes are lost. Clear sensitive state on exit. No codes in page metadata, URLs, history state or public HTML. Returning users can replace a lost batch after reauthentication.
3. **Login.** Accept username and password, including the existing `admin` credentials. Include Forgot password, Create account and home links. Preserve the timeout disclosure and useful generic errors. On the migrated owner's first login prompt for recovery-code setup without requiring a password reset.
4. **Recover.** Ask for username and one recovery code. A valid temporary grant opens the new password and confirmation form. Handle expired grants and consumed codes. Show replacement codes securely and send the user back to login. Explain that a username alone cannot recover an account.
5. **Onboarding and settings.** Guide empty accounts toward their first subject and task. Keep existing users' data visible. Provide profile, password, code regeneration, session list/revocation and deletion controls in Settings. Keep destructive actions separate and explain their consequences. No account may browse another user's profile or sessions.

## P9 · Consolidated engineering review, security suite and debugging

**This is the first and only testing phase.** Begin after P1–P8 are written. Create and update all test fixtures and suites here. Use disposable data and isolated credentials. Keep any real owner secrets and production records out of test systems, screenshots, traces and logs. Never run destructive checks against production.

### Execution sequence

1. Inventory the complete change set, deferred issues, entry points, data flows and dependencies. Review every touched module and its consumers. Trace public action → form → endpoint → authentication → authorization → database → response → client state → derived views. Check error, cancellation and rollback paths as well as success.
2. Extend the existing Node and PGlite tests under `tests/`. Preserve a frozen legacy schema fixture independent of the new bootstrap script. Add real PostgreSQL integration coverage with the restricted role and a representative transaction pooler. Include browser automation and manual visual review. Simulated connections alone cannot establish production pool behavior.
3. Execute the matrix below, including concurrent and negative cases. Record failures with reproduction steps. Fix root causes, remove dead code and stale wiring, add regression coverage and repeat affected checks. Finish with a complete clean run after the last correction.
4. Run the repository's Node 24 lint, test and production build workflow (`npm run check`), new integration/browser suites, isolated configuration checks and dependency/security review. Review installed Next.js notices and build output. Record actual commands, runtime versions, results, unresolved limitations and sanitized evidence in the handoff. Mark unavailable checks as blocked. Do not report a release pass with missing required evidence.

### Required coverage and pass criteria

| Area | Required evidence |
| --- | --- |
| Migration and restore | Fresh install, recognized legacy public tables, populated private schema, empty legacy collections, repeated and interrupted runs, conflicting schemas and invalid links. Compare counts, IDs, timestamps, relationships, archive and original verifier behavior. Demonstrate rollback and backup restoration on disposable infrastructure. |
| Ownership and isolation | Use the migrated owner plus two independent accounts, including identical record IDs across owners. Exercise every method on all five collections, paging, stale conflicts, bulk changes, forged ownership, account operations and linked IDs. Verify zero foreign rows, disclosures, edits, deletions, revision changes or side effects. |
| Database protections | Inspect grants, role flags, policies, function privileges and triggers. Exercise missing context, wrong owner, ownership reassignment, direct restricted-role queries, cross-owner references and denied API roles. Alternate users on reused connections through commit, rollback, errors, timeouts and concurrent requests. Confirm TLS/host failures fail closed. |
| Authentication and recovery | Duplicate and case-variant signups, reserved username, password policy and existing password, throttling across workers, code entropy/storage, replacement and concurrent single use, lost responses, expiry, reset-only scope, session revocation, password changes, deletion and sign-out everywhere. Confirm logs and responses disclose no secrets. |
| HTTP and application security | Review parameter binding, allowlists, malformed and oversized requests, untrusted text rendering, unsafe redirects, cross-origin writes, cookie flags, caching and browser headers. Inspect server/client boundaries, client bundles, error paths, secrets handling and dependency findings. |
| Sessions and browser isolation | Test same-tab reload, new tabs, two browsers, session replacement, back/forward cache, idle warning, 15-minute and 12-hour limits, logout offline, interrupted saves and switching accounts during requests. No previous data may appear even briefly or be submitted under the next account. |
| Sync and concurrency | Multi-page snapshots, overlapping edits, delete conflicts, interrupted refreshes, version changes during reads, retry bounds, queue ordering, reconnect, same-user desktop/phone sync and independent revisions under simultaneous activity. Verify no lost updates or resurrection. |
| Subjects and planner | Zero, one and many subjects, duplicate names across accounts, rename, reorder, recolor, icon validation, archive/restore and linked deletion. Check day/week/agenda, editor, drag, keyboard, overnight dates, chapters, library, notes, backlogs, charts, streaks and PDFs. Compare existing UI and print output with baseline previews. |
| Website and account journey | Desktop and mobile registration through first task, login, recovery, settings, all navigation and deep links. Exercise every demo control and inspect network and storage for isolation. Check reset, reload, history and signed-in visits. Verify public content remains accessible when private storage is unavailable. |
| Accessibility and performance | Keyboard-only flows, screen-reader labels and announcements, modal focus, contrast, reduced motion, touch, narrow widths and zoom. Examine layout shifts, asset weight, load time, request counts, large histories, database query plans, connection pressure and memory use during simultaneous password checks. |
| Whole-repository cleanup | Remove obsolete single-user paths, static subject assumptions, unused assets, dependencies, imports, duplicate helpers, stale routes and permissive configuration. Keep intentional migration compatibility and test fixtures. Trace every link, form, API, SQL grant, trigger, environment setting and deployment script to its consumer. |

**Exit condition.** Record evidence for each row, all fixed defects and any residual risks. Require passing mandatory checks, a demonstrated restore, unchanged legacy login behavior, complete owner data reconciliation, and no unresolved security, isolation or data-loss defects. Keep release blocked if any mandatory condition is unmet.

### P9 evidence and handoff

**Scope.** The integration suite provisions a new PostgreSQL cluster for each scenario, uses only loopback addresses and generates disposable credentials. It never takes a target database URL. The legacy schemas under `tests/` are frozen from `de98489` and `6bd411c` with historical secret literals removed. The owner in the rehearsal used a synthetic verifier in the original format. No production record, verifier or credential was used.

**Reproduction.** On Windows with Node 24.24.0, npm 11.21.3, PostgreSQL 17.7 server and client tools, PgBouncer 1.26.1 and OpenSSL on PATH, install locked dependencies and the Chromium, Firefox and WebKit binaries for Playwright 1.66.1. Use an isolated checkout with test-only configuration. Run `npm run check`, `npm audit`, then `npm run test:integration`. The last command requires the production build. It invokes the real migration CLI, the runtime configuration probe with `--online`, and Next.js through a loopback TLS proxy using an ephemeral certificate. The optional `--direct` diagnostic skips the pooler and part of the migration matrix and is insufficient for sign-off. The optional `--screens` captures fictional previews in the OS temporary directory.

| Check | Evidence |
| --- | --- |
| Build, dependencies and boundaries | ESLint with zero warnings allowed, 52 Node tests with zero skipped, production build of 26 static outputs and dynamic API routes. No npm advisories reported. Reviewed route handlers, query construction, application logging, environment boundaries, public assets and built browser chunks. No planner credential settings or server SQL found in the client build. |
| Migration and restore | Fresh install, intermediate v2 update, public and private upgrades, retries, maintenance, rotation, installation ID and signup gates. Both custom dumps were restored into separate empty databases and compared to source rows. Compared owner IDs, timestamps, subjects, links, invalid-link archive and verifier. Verified login with the original synthetic password. Tested empty collections, mixed schemas, competing migrations and rollback on unmapped data. |
| Data ownership | Migrated owner and two registered accounts exercised all five collections through the production handlers. Checked identical IDs, foreign records and references, forged owners, stale conflicts, concurrent writes, scoped revisions, reorder, archive, restore, linked deletion and account removal. Tested permissions as runtime, anonymous, authenticated, service and legacy roles. |
| Database and concurrency | PgBouncer in transaction mode with one server connection. Two clients confirmed the same backend PID. Checked identity reset on commit, rollback, violations and timeout, concurrent reads, maintenance and session locks, denied direct account access, failed TLS negotiation against a plaintext endpoint, hosted URL and certificate verification settings. Injected excess column and schema grants on disposable clusters and confirmed opening access failed. |
| Accounts and HTTP | Reserved and duplicate names, Unicode passwords, shared rate limits, bounded concurrent scrypt work, cookie attributes, forged proofs, 15-minute idle and 12-hour expiry, password and status changes, lost batches, expired reset grants, simultaneous code consumption, code replacement, revocation and deletion. Invalid payloads, upload size, origin, cache, response redaction and redirect checks. |
| Browser and sync | Chromium desktop and mobile registration through first task, onboarding, protected deep links, settings, replacement codes, password change and reset, reload, new tabs, account replacement, history, offline logout, idle warning, storage denial, reconnect and cross-device notes. Firefox and WebKit touch demo and migrated owner sign-in. Node coverage for interrupted writes, late responses, ordered queues and bounded snapshot retries. |
| Planner and public pages | Checked empty and populated subjects, linked chapter and book creation, day/week/agenda, drag draft, keyboard creation, dashboard charts, bulk backlog action, daily and weekly PDFs. Compared planner and print previews with repository baselines. Verified temporary demo interaction and reset with zero API requests. Reviewed desktop and phone screenshots. |
| Accessibility and performance | Axe WCAG A/AA rules on homepage, registration, login, subjects and settings. Exercised reduced motion, touch, keyboard, narrow widths from 320px and scaled mobile contexts. Indexed pagination and a 1,501-note history across 32 pages. The final local run measured 129 ms for pagination, 192 MiB peak process RSS during concurrent password attempts, and 24 homepage resource requests with 514,394 bytes transferred, 228 ms load time and about 0.006 measured layout shift. These figures depend on the test machine. |

**Corrections.** Running the original suite exposed the retired single-user bootstrap and session contracts. Replaced those fixtures and updated sync tests for one store per login. Real PostgreSQL returned system catalog name arrays differently from PGlite, causing false mixed-schema errors. Casting catalog names to text fixed source and policy recognition. Added a shared privilege audit before opening access and to the runtime probe, and required the explicit closed signup setting on install and update. Tightened password change and display-name validation, retained disabled book subject fields, fixed demo breakpoint changes, scoped SVG IDs, set metadata base and removed obsolete login styles. Excluded integration tooling from Vercel uploads. Browser tests use local HTTPS to exercise production cookie handling consistently.

**Limits and release boundary.** The checks establish behavior on the rehearsed stack and fixtures. They do not establish hosted Supabase pooler behavior, actual owner data reconciliation, Vercel environment correctness, physical-device accessibility or production capacity. No production migration, secret change or deployment was performed in P9. Keep public registration closed during rollout. P10 must cover private backup restoration, real owner reconciliation, hosted TLS and runtime checks, login and recovery setup, rollback and the separate decision to enable registration.

## P10 · Documentation and release handoff

**User deliverable at the end of the project.** Provide the owner a detailed, ordered, hands-on procedure in the repository and link it in the final response. Include Windows/PowerShell commands, tool versions and installation, exact Supabase and Vercel steps, where to run each action, which secrets belong where, backup and isolated restore, source detection, separate upgrade/fresh paths, migration outputs and stop conditions, maintenance, database role rotation, environment changes, deployment ordering, preserved admin login and first recovery codes, data reconciliation, opening registration, troubleshooting, rollback and post-launch monitoring. Explain which actions the user must perform personally and which the agent actually completed. Base instructions on the P9 rehearsal, with placeholders only for secrets.

Update documentation only after P9. Describe the delivered behavior and measured results. Keep historical results clearly dated. Never present planned tests as executed.

- **README.md** — public tour, registration, offline recovery, first subject and task, account settings, sync, privacy boundaries, updated architecture, routes and commands.
- **DEPLOYMENT.md** — separate fresh installation and existing-owner upgrade paths. Include secret ownership and rotation, certificate setup, restricted role, schema version, signup/maintenance switches, rollback, Vercel environment isolation and troubleshooting. Remove old instructions that could recreate a shared account or permissive policy.
- **REPORT.md and UI_REPORT.md** — describe security assumptions, migration evidence, limitations, performance, accessibility, responsive behavior, browser results and outstanding risks. Include reproducible commands and sanitized results from P9.
- **Configuration and visuals** — align `.env.example`, script help, SQL usage notes, repository instructions, diagrams, `docs/day-planner.svg`, screenshots and PDF previews with the final product. Use fictional data only. Update cross-links and remove stale setup guidance. Preserve Next.js-managed AGENTS.md blocks.
- **Closeout** — update this tracker with completed work, P9 evidence references, remaining operational steps and actual deployment state. Keep release approval distinct from implementation completion.

### Production runbook requirements

Production execution is a separate authorized operation. The implementation ends with the documentation handoff. Use only the procedure rehearsed in P9.

1. Confirm the target environment, compatible release, backup and restoration path. Keep registration closed. Pause writes and drain old clients. Isolate previews and old deployments.
2. Take the final backup, run the owner import and migration with private credentials, and enforce the built-in reconciliation and schema guards. Stop on mismatch. Keep access closed while recovering.
3. Activate the compatible server and secrets. Require a fresh sign-in with the unchanged owner credentials. Confirm owner access and migration reconciliation before opening signup. Retire legacy secrets after the rollback window.
4. If failure occurs before reopening writes, restore the matched database and application backup under maintenance. After new user writes exist, preserve them and repair forward or restore into isolation for reconciliation. Never expose multi-user data to the old application or overwrite later work with an old snapshot.

## Engineering references

Use the installed Next.js guides first. Design references include [Next.js authorization](https://nextjs.org/docs/app/guides/authentication), [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [transaction-local settings](https://www.postgresql.org/docs/current/sql-set.html), [node-postgres transactions](https://node-postgres.com/features/transactions), [Supabase pooler behavior](https://supabase.com/docs/guides/database/connecting-to-postgres), [NIST saved recovery codes](https://pages.nist.gov/800-63-4/sp800-63b.html#recovery), [OWASP recovery](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) and [SQL injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html).
