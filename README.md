<h1 align="center"><img src="docs/study-planner.svg" alt="Study Planner • Your subjects. Your study week." width="100%"></h1>

<p align="center">
  <a href="#try-a-week">Try a week</a> ·
  <a href="#your-first-planner">Your first planner</a> ·
  <a href="#account-recovery">Account recovery</a> ·
  <a href="DEPLOYMENT.md">Deploy your own</a> ·
  <a href="REPORT.md">Verification</a>
</p>

Study Planner turns a reading list, chapter goals and deadlines into a weekly schedule. Each person has an independent workspace. Try a sample day on the homepage, then build your own plan and check it from your phone.

[![Study Planner’s homepage and interactive demo](docs/previews/home.jpg)](docs/previews/home.jpg)

**Hosting your own planner?** Follow [Set up Study Planner](DEPLOYMENT.md). Each person registers through the same form and starts with an empty workspace. There is no default account.

## Try a week

On `/` choose **Try the planner**. Switch between Week, Day and Agenda. Add a sample session, edit its time, check it off or move the missed task to tomorrow. **Reset demo** restores the sample. Leaving or refreshing discards changes. The demo uses fictional data and never imports it into an account.

Click or press **Esc** to skip the eclipse. Select **Day** or **Week** in the preview cards to turn them over. The **Motion** switch controls animations across the public site, including account pages. Turning it off also skips the opening on future visits in that browser. Visitors who prefer reduced motion start with a still view.

For a local public preview, use a clean checkout with Node.js 24 and no production environment files.

```powershell
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Account and storage features need a [configured database](DEPLOYMENT.md#local-development). Use a separate local instance for development.

## Your first planner

1. **Create your account.** Choose a display name, username and password. Use 3–32 letters, digits, underscores, periods or hyphens for the username, starting with a letter, digit or underscore. Usernames use lowercase ASCII. Passwords accept 15–256 Unicode characters. Save the five recovery codes privately, then log in.
2. **Choose your subjects.** In **Subjects** select **New subject**. Pick a name, color and icon, then add chapters. Use the arrows to reorder subjects. Add books under **Library**. You can also plan an **Others** task without any subjects.
3. **Block out time.** Choose a slot, press **N** or use **New task**. Set a title, subject, date and start and end times. You can link a chapter or book from the same subject. A session can cross midnight. Dragging a desktop task opens a draft for confirmation.
4. **Review your week.** Mark finished sessions complete, keep short reminders in **Quick notes**, and use **Backlogs** to reschedule or resolve missed work. **Dashboard** shows study time, completions and progress. Select the printer icon for a day or week.

[![A weekly timetable with six personal subjects, study sessions and completion controls](docs/previews/planner.jpg)](docs/previews/planner.jpg)

| Organize the syllabus | Review progress |
| --- | --- |
| [![Chapter tracker](docs/previews/subjects.jpg)](docs/previews/subjects.jpg) | [![Study dashboard](docs/previews/dashboard.jpg)](docs/previews/dashboard.jpg) |
| [Reading list](docs/previews/library.jpg) · [Task editor](docs/previews/editor.jpg) | [Backlogs](docs/previews/backlogs.jpg) · [Phone view](docs/previews/phone.jpg) |

### Changing semesters

Rename, recolor or change the icon on any subject. Archive a subject to keep previous work and remove it from new assignments. Restore it when needed. Archive names stay reserved in your account. Remove references before deleting a subject. Deleting a linked book or chapter clears that link on the task.

### Print a schedule

Choose a date, layout and theme, then select the details to include. **Print / Save PDF** opens the browser print dialog. PDFs contain the visible planner data you chose, so keep exports private.

[Print preview](docs/previews/print-preview.jpg) · [Daily PDF](docs/previews/daily-plan.pdf) · [Weekly PDF](docs/previews/weekly-plan.pdf)

## Account recovery

Open **Profile** at the bottom of the sidebar or in the phone navigation, then choose **Account settings**. In the expanded sidebar, select the row with your name and the gear icon to open settings directly.

**Keep your username and recovery codes somewhere you can access without this device.** Study Planner uses no email, OTP provider or paid reset service.

- If you forgot your password, open **Forgot password?**, enter your username and one unused code, and complete the reset within ten minutes in the same tab. Verification spends the code. A completed reset signs out existing sessions and replaces all codes.
- If you still know your password, use **Settings** to replace lost codes. Save the new set immediately. Reloading or leaving the codes screen hides it. The screen also expires after ten minutes.
- If you lose both your password and every code, there is no self-service recovery path.
- Settings also supports display name changes, session revocation, password changes and permanent account deletion. Deletion requires your password, username and the word `DELETE`.

[Registration](docs/previews/register.jpg) · [Login](docs/previews/login.jpg) · [Recovery](docs/previews/forgot-password.jpg) · [Settings](docs/previews/settings.jpg)

## How sync works

Sign in separately on each device. The planner checks for changes about every 15 seconds while visible and refreshes on focus or reconnect. Edits appear locally while saving. If another device changed a record, review the latest version and apply your edit again. Wait for saves before closing a tab. There is no durable offline write queue.

Access requires a session cookie and a matching tab proof. A prompt reload can resume the same tab if session storage is available. A new tab needs a fresh login, which can replace the previous session in that browser. Inactivity ends a session after 15 minutes, with a one-minute warning. A session lasts at most 12 hours. If offline logout cannot confirm server revocation, reconnect and use **Log out everywhere** on a trusted device.

## Architecture

```mermaid
flowchart LR
  Visitor --> Demo["Public demo in browser memory"]
  Visitor --> Account["Login, signup or recovery"]
  Account --> API["Next.js route handlers"]
  Workspace["Per-login workspace"] --> API
  API --> Pool["Restricted PostgreSQL role"]
  Pool --> Data["Transaction-bound session and owner policies"]
  Operator["Local setup command"] --> Data
```

| Entry point | Responsibility |
| --- | --- |
| `src/app/(public)` | Homepage, login, registration, verification, reset and recovery-code screens |
| `src/app/(workspace)` | `/planner`, `/subjects`, `/library`, `/backlogs`, `/dashboard` and `/settings` |
| `src/app/api` and `src/lib` | Next.js handlers, account checks, strict request schemas, isolated transactions and sync |
| `database` and `scripts` | Account and planner schema, restricted database login, privilege checks and access controls |
| `tests` and `integration` | Node, PGlite, PostgreSQL, PgBouncer, Playwright and axe tests |

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` then `npm start` | Build and serve the production app locally |
| `npm run check` | Run lint, Node tests and a production build |
| `npm run test:integration` | Run the [isolated database and browser suite](REPORT.md#reproduce-the-checks) after a build |
| `npm run auth:generate` | Generate a private server session secret |
| `npm run db -- --help` | List setup and access commands without connecting |
| `npm run config:check` | Validate runtime settings locally. Add `-- --online` for a read-only database check |

See the [deployment guide](DEPLOYMENT.md), [security and verification report](REPORT.md) and [interface review](UI_REPORT.md). All previews use fictional records.
