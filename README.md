<h1 align="center">Study Planner</h1>

<p align="center">Turn a reading list into a week you can follow.</p>

<p align="center">
  <a href="#try-a-week">Try the demo</a> ·
  <a href="#your-first-planner">Plan your first week</a> ·
  <a href="UI_REPORT.md">Screenshots</a> ·
  <a href="CHANGELOG.md">What changed</a> ·
  <a href="DEPLOYMENT.md">Deploy</a> ·
  <a href="REPORT.md">Security and tests</a>
</p>

[![Study Planner’s weekly calendar with six subjects and sessions linked to chapters and books](docs/previews/planner.jpg)](docs/previews/planner.jpg)

“Study biology” is easy to put off. “Thursday, 4–5 pm · Cell division · Chapter 4 practice questions” gives you a place to start. Study Planner keeps the chapter, book and notes with the session. If you miss it, reschedule it from **Backlogs**.

Each account starts empty. The [public demo](docs/previews/demo.jpg) uses fictional data and never imports it into your planner.

## Try a week

For a local preview, use **Node.js 24** and a clean checkout without production credentials. The homepage and demo work without a database.

```sh
npm ci
npm run dev
```

Open [the homepage](http://localhost:3000/) or [jump straight to the demo](http://localhost:3000/#demo). If the terminal reports a different port, use that port instead.

| [The opening sequence](docs/previews/eclipse.jpg) | [The interactive demo](docs/previews/demo.jpg) |
| --- | --- |
| [![Solar eclipse behind the Study Planner wordmark](docs/previews/eclipse.jpg)](docs/previews/eclipse.jpg) | [![A sample week with controls to add tasks and move missed work](docs/previews/demo.jpg)](docs/previews/demo.jpg) |

Choose **Try the planner**. Switch between **Week**, **Day** and **Agenda**. Add a task, edit a time, check off a session or move the missed genetics review to tomorrow. **Reset demo** restores the sample. Leaving the page or refreshing discards changes.

Click or press **Esc** to skip the eclipse. Refreshing the homepage returns to the top. Direct section links skip the intro. The site follows the device’s reduced-motion setting.

**Want to save your work?** Set up [local accounts](DEPLOYMENT.md#local-development) or [a hosted installation](DEPLOYMENT.md). If you already host the app, follow [Deploy a code change](DEPLOYMENT.md#deploy-a-code-change). Database setup runs once per installation.

## Your first planner

1. **Create an account.** Choose a display name, username and password. Save your username and five recovery codes privately, then log in. There is no default account.
2. **Start with one session.** Select **Plan without a subject** or create a course under **Subjects**. Add chapters there and books under **Library**.
3. **Set aside time.** Select a calendar slot, choose **New task** or press **N**. Give the task a date and time. You can link a chapter and book from the same subject. A session can cross midnight. On desktop, dragging a session opens a draft to review before saving.
4. **Review the week.** Mark work complete, keep reminders in **Quick notes** and use **Backlogs** to move, finish or skip overdue tasks. **Dashboard** summarizes completed work and study time.

| [Subjects and chapters](docs/previews/subjects.jpg) | [Progress and upcoming work](docs/previews/dashboard.jpg) |
| --- | --- |
| [![Subjects with chapter progress](docs/previews/subjects.jpg)](docs/previews/subjects.jpg) | [![Study time and completion charts](docs/previews/dashboard.jpg)](docs/previews/dashboard.jpg) |
| [Library](docs/previews/library.jpg) · [Task editor](docs/previews/editor.jpg) | [Backlogs](docs/previews/backlogs.jpg) · [Phone layout](docs/previews/phone.jpg) |

### Changing semesters

Archive a subject to keep earlier work and remove it from new assignments. Restore it when needed. Archived names stay reserved in your account. Remove references before deleting a subject. Deleting a linked book or chapter clears its link on the task.

### Print a schedule

Select the printer icon, choose **Day** or **Week**, then pick a date and theme. Include notes, chapters, books or writing space as needed. **Print / Save PDF** opens the browser print dialog. Keep exported schedules private.

[Print preview](docs/previews/print-preview.jpg) · [Daily PDF](docs/previews/daily-plan.pdf) · [Weekly PDF](docs/previews/weekly-plan.pdf)

## Profile and settings

| Layout | Open account settings |
| --- | --- |
| [Collapsed sidebar](docs/previews/profile.jpg) | Select your initials near the bottom, then **Account settings**. |
| [Expanded sidebar](docs/previews/profile-expanded.jpg) | Select the row with your name and the gear icon. |
| [Phone](docs/previews/profile-phone.jpg) | Tap **Profile** in the bottom navigation, then **Account settings**. |

In [Settings](docs/previews/settings.jpg) you can change your display name or password, replace recovery codes, review active sessions and log out everywhere. Permanent account deletion requires your password, username and the word `DELETE`. It removes your planner records.

## Account recovery

Usernames are normalized to lowercase and use 3–32 ASCII letters, digits, underscores, periods or hyphens. Start with a letter, digit or underscore. The name `admin` is reserved. Passwords accept 15–256 Unicode code points.

**Save your username and recovery codes somewhere you can reach without this device.** Recovery uses a single-use code. There is no email reset.

- **Forgot your password?** Choose **Forgot password?** on the login page. Enter your username and one unused code. Verification spends the code. Complete the reset within ten minutes in the same tab.
- **Lost your codes?** If you know your password, sign in and replace them under **Settings → Recovery codes**. Save the new set immediately. Leaving, reloading or waiting ten minutes closes the codes screen.
- **Changed or reset your password?** Sign in again and use the replacement codes from now on. The previous sessions and codes are invalid.
- **Lost both?** There is no self-service recovery without either your password or an unused code.

[Registration](docs/previews/register.jpg) · [Login](docs/previews/login.jpg) · [Recovery](docs/previews/forgot-password.jpg) · [Signed out](docs/previews/signed-out.jpg)

## How sync works

Sign in separately on each device. The visible planner checks for changes about every 15 seconds and checks again on focus or reconnect. Edits appear locally while saving. If another device changed a record, review the latest version before applying your edit again. Wait for saves before closing the tab. There is no durable offline write queue.

A quick reload can resume the same tab when session storage is available. A new tab needs a fresh login, which can replace the previous browser session. Inactivity locks the planner after 15 minutes, with a one-minute warning. A session lasts at most 12 hours. If logout cannot reach the server, reconnect and use **Log out everywhere** on a trusted device.

## Development

The app uses Node.js 24, Next.js 16 App Router, React 19, Jotai and PostgreSQL 15 or later. [package.json](package.json) defines the runtime and scripts. [package-lock.json](package-lock.json) pins the dependency tree.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` then `npm start` | Build and serve the production app locally |
| `npm run check` | Run lint, Node tests and the production build |
| `npm run test:integration` | Run the [disposable PostgreSQL, pooler and browser suite](REPORT.md#reproduce-the-checks) after `npm run check` |
| `npm run test:integration -- --direct --screens` | Run directly against disposable PostgreSQL and capture selected browser views without PgBouncer |
| `npm run db -- --help` | List operator commands without connecting |
| `npm run config:check` | Validate private runtime settings locally. Add `-- --online` for a read-only database inspection. |
| `npm run auth:generate` | Generate a private signing secret for deliberate rotation |

## Architecture

```mermaid
flowchart LR
  Visitor --> Demo["Demo in browser memory"]
  Visitor --> Account["Registration, login or recovery"]
  Account --> API["Next.js route handlers"]
  Workspace["Signed-in planner"] --> API
  API --> Pool["Restricted PostgreSQL role"]
  Pool --> Data["Session-bound transactions and owner policies"]
  Operator["One-time setup"] --> Data
```

| Source | Responsibility |
| --- | --- |
| [Public routes](src/app/%28public%29) and [visual components](src/components/public) | Homepage, demo, account screens and the eclipse |
| [Workspace routes](src/app/%28workspace%29) | Planner, subjects, library, backlogs, dashboard and settings |
| [API](src/app/api) and [shared logic](src/lib) | Authentication, validation, transactions and sync |
| [Database](database) and [operator scripts](scripts) | Schema, restricted login, privilege checks and access controls |
| [Unit tests](tests) and [integration checks](integration) | Node, PGlite, PostgreSQL, PgBouncer, Playwright and axe |

[Interface tour](UI_REPORT.md) · [Public design notes](docs/public-design.md) · [Deployment and maintenance](DEPLOYMENT.md) · [Security and verification](REPORT.md)
