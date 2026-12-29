<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Multi-user upgrade

Read [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for the upgrade handoff and [DEPLOYMENT.md](DEPLOYMENT.md) for the owner procedure. Keep production operations separate from implementation. Use disposable credentials for tests and fictional data for previews. Never publish owner URLs, verifiers, session secrets, recovery codes or backups.

Preserve the session-bound transaction and owner predicates for all planner operations. Run `npm run check` before `npm run test:integration`. See [REPORT.md](REPORT.md) for prerequisites and limits. Keep historical SQL fixtures under tests separate from installation scripts.
