<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Study Planner

Read [README.md](README.md) for the product and [DEPLOYMENT.md](DEPLOYMENT.md) for setup and access controls. Use [REPORT.md](REPORT.md) for the security model and test prerequisites. Keep database setup separate from builds. Never run setup against an existing installation or connect tests to a hosted database.

The [interface gallery](UI_REPORT.md) covers the planner and profile navigation. The [public design notes](docs/public-design.md) cover the eclipse, reduced motion and account screens. See [CHANGELOG.md](CHANGELOG.md) for recent changes.

Each registered account starts empty. Preserve session-bound transactions, owner predicates, row policies and account-scoped foreign keys. Keep `database/schema.sql` and the setup tests in sync. Use disposable credentials for tests and fictional data for previews. Keep connection strings, password verifiers, session secrets, recovery codes and backups private.

Run `npm run check` before `npm run test:integration`. State which checks ran and which environment they covered.
