# Day Planner

A private study planner with a 24-hour calendar, progress dashboard, chapter tracker, library, backlogs, notes and printable daily schedules. The app uses a shared login and saves records to PostgreSQL through Next.js server routes.

![Weekly planner with example sessions](docs/previews/planner.jpg)

[Mobile view](docs/previews/phone.jpg) · [Dashboard](docs/previews/dashboard.jpg) · [UI review and measurements](UI_REPORT.md) · [Backend and security](REPORT.md) · [Deployment](DEPLOYMENT.md)

## Getting started

Use Node.js 24 and `npm ci`. Run `npm run check` to validate the repository without credentials. Follow [the deployment guide](DEPLOYMENT.md) for the database migration, login generation, GitHub Desktop and Vercel setup.

To see the same planner locally and online, point your trusted local server and Vercel Production at the same Supabase database. Keep `PLANNER_DATABASE_URL` and `PLANNER_PASSWORD_HASH` in the ignored `.env.local` locally and in Vercel Secrets online. Local edits then affect live records. Use an isolated database for development experiments and previews.

| Command | Purpose |
| --- | --- |
| `npm run auth:generate` | Generate an admin password and verifier privately |
| `npm run config:check` | Check the settings without connecting |
| `npm run config:check -- --online` | Check the role, triggers and table counts |
| `npm run check` | Run lint, tests and the production build in order |
| `npm run dev` | Start the development app |
| `npm run lint` · `npm test` | Run ESLint and Node tests, including isolated database tests |
| `npm run build` · `npm start` | Build and serve the production app |

## Using the planner

- Choose **Week**, **Day** or **Agenda**. On narrow screens use the weekday strip or agenda. The date above the grid opens a date picker. Scroll up from 6 AM to see earlier hours.
- Click a free hour or press **N**. Use the arrow keys on a focused time cell and press **Enter** to create a task. Set exact minutes in the editor. **Escape** dismisses the dialog.
- Open a task to edit it. On desktop, drag it to a free hour to preview a move. Save to confirm. The circle toggles completion. The three-dot menu changes priority or skips and restores tasks. Narrow blocks keep these actions in the full editor.
- Filter by subject in the sidebar or the mobile subject picker. Attach chapters and books from the same subject. Use **Backlogs** for overdue work and bulk actions.
- Review completed study time in **Dashboard**. Hover, tap or focus a bar for the exact duration. Overnight work spans both days on the grid and counts once under its starting date in reports.

## Implementation

Next.js 16 and React 19 render the app. Jotai provides shared state. Day.js handles local calendar dates. [Schedule helpers](src/lib/schedule.mjs) handle clock minutes and overlapping events. The app uses bundled Inter fonts, Lucide icons and plain CSS. Styles are split across [global tokens](src/app/globals.css), [navigation](src/app/shell.css), [forms](src/app/forms.css), [calendar](src/app/calendar.css) and [collections](src/app/collections.css).

[Session routes](src/app/api/session) authenticate the shared account. [Database routes](src/app/api/db) serve validated records through a restricted database role. [The sync layer](src/lib/sync.mjs) queues writes per record, detects conflicts and retrieves consistent snapshots. Changes require connectivity. Phones can use the production HTTPS address. GitHub stores code and Supabase stores planner records. The sidebar preference and current calendar view are local.

## License

Private project. All rights reserved.
