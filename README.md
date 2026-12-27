<h1 align="center">
  <img src="docs/day-planner.svg" width="100%" alt="Day Planner — A study week in five colors">
</h1>

<p align="center">
  <strong>Plan a study session on your laptop. Pick it up on your phone. See where your week went.</strong>
</p>
<p align="center">
  <a href="DEPLOYMENT.md"><strong>Set up your planner</strong></a> &nbsp; · &nbsp;
  <a href="#plan-your-first-week">Take a tour</a> &nbsp; · &nbsp;
  <a href="#how-devices-stay-in-sync">How sync works</a> &nbsp; · &nbsp;
  <a href="#setup-questions">Setup questions</a> &nbsp; · &nbsp;
  <a href="DEPLOYMENT.md#troubleshooting">Troubleshooting</a>
</p>

[![A Monday-to-Sunday timetable with color-coded tasks, completion circles and compact navigation](docs/previews/planner.jpg)](docs/previews/planner.jpg)

<p align="center">
  <strong>🟡 Physics &nbsp; 🩷 Chemistry &nbsp; 🔴 Maths &nbsp; 🟢 Biology &nbsp; 🔵 English</strong><br>
  <sub>Example records throughout. Select a screenshot to open it at full size.</sub>
</p>

Day Planner is a private study planner for one shared account. A task can carry its time, subject, chapter, textbook, priority and notes. That same task appears in your calendar, feeds your dashboard when you finish it and shows up in Backlogs if you miss it.

The app runs locally or on Vercel. Both servers can connect to the same Supabase PostgreSQL database. Use the production HTTPS address on your phone and the planner keeps working when your computer is off.

## Start here

| I want to… | Where to go |
| --- | --- |
| Install Day Planner on my computer | [Clone and check the project](DEPLOYMENT.md#1-clone-and-check-the-project) |
| Set up storage and sign-in | [Create the database](DEPLOYMENT.md#2-create-a-supabase-project) · [Generate the planner login](DEPLOYMENT.md#5-prepare-the-planner-login) |
| Host the planner online | [GitHub Desktop and Vercel](DEPLOYMENT.md#7-host-the-planner-on-vercel) |
| Use one planner across devices | [Check sync on a phone and computer](DEPLOYMENT.md#8-check-sync-across-devices) |
| Find a command or recover a lost login | [Commands](#commands) · [Password recovery](DEPLOYMENT.md#forgotten-passwords) |

> [!IMPORTANT]
> Cloning the repository gives you the code and example screenshots. Each independent installation needs its own database and credentials. Anyone with the shared `admin` password can change **all** records in that installation.

### Local quick start

With Node.js **24.x** installed, open a terminal in the folder containing [package.json](package.json). For a new checkout, install the locked dependencies and validate the code first.

```sh
npm ci
npm run check
```

These checks work without credentials. Next, [create a Supabase project](DEPLOYMENT.md#2-create-a-supabase-project), run the [schema script](supabase-scheme.sql) and generate the database and planner passwords as described in steps 3–5. Follow [local configuration](DEPLOYMENT.md#6-configure-the-local-server) to fill in the ignored `.env.local`. You can run the app locally without a Vercel account.

Once the settings are in place, run these commands in order.

```sh
npm run config:check
npm run config:check -- --online
npm run dev -- --hostname 127.0.0.1
```

Open [the local planner](http://127.0.0.1:3000) or the port shown by Next.js. Sign in with `admin` and your **plain planner password**. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm`.

## Plan your first week

On desktop, the sidebar starts collapsed. Use **Expand menu** at the top to see page names and your study streak. It stays open as you switch pages and resets when you reload or sign in again.

### 01 · Build a syllabus and bookshelf

| [Subjects](docs/previews/subjects.jpg) | [Library](docs/previews/library.jpg) |
| --- | --- |
| [![Chapter tracker with subject progress](docs/previews/subjects.jpg)](docs/previews/subjects.jpg) | [![Library of subject-colored book covers](docs/previews/library.jpg)](docs/previews/library.jpg) |
| The tracker summarizes all five subjects. Choose **Add chapter** on a subject card and set its status to **Not started**, **In progress** or **Completed**. Each card shows its own progress. | Add a title, subject, author and publisher. Search by title, author or publisher, or filter by subject. Select a cover to edit it. |

Try adding **Wave optics** under Physics and a Physics book you already use. When you select Physics in the task editor, both references become available. Switching subjects clears incompatible selections. Deleting a linked book or chapter leaves the study task in place and clears that link.

### 02 · Schedule a session

1. Open **Planner**. Pick a date and select a free hour, or press <kbd>N</kbd>.
2. Enter **Solve five interference problems**. Select Physics, your chapter and your book.
3. Set the time to **7:15 PM–8:00 PM**, category to **Practice** and priority to **High**. Put the page numbers in Notes.
4. Save the session. The calendar places it a quarter of the way through the 7 PM hour. If plans change, drag it onto a free hour on desktop and confirm the move, or edit its date and times directly.
5. Select the completion circle when finished. Your dashboard gains **45 minutes** of completed study time. Mark the chapter complete separately when you finish the material.

[![Task editor with subject choices, exact times, category, priority, status and study materials](docs/previews/editor.jpg)](docs/previews/editor.jpg)

**Week** shows Monday through Sunday. **Day** isolates one date. **Agenda** lists the week in order and gives crowded sessions more space. All 24 hours are available. Scroll up to reach the early morning if the calendar opens at 6 AM.

| Action | How to do it |
| --- | --- |
| Jump to a date | Select the date above the calendar. **Today** returns to the current date. |
| Navigate by keyboard | Focus a time cell, move with the arrow keys and press <kbd>Enter</kbd>. <kbd>Esc</kbd> dismisses a dialog. |
| Skip, restore or reprioritize | Open the three-dot menu. For compact blocks, open the task editor. |
| Plan a non-subject activity | Choose **Others**. A subject is optional for that category. |
| Handle overlapping work | Events sharing a time range display side by side. Use Agenda for full titles. |
| Study past midnight | Set an earlier end time. A session from 11 PM to 1:15 AM spans two calendar days and contributes 2h 15m once, on its starting date. |

### 03 · Keep the day close

<table>
  <tr>
    <td width="30%" align="center">
      <a href="docs/previews/phone.jpg"><img src="docs/previews/phone.jpg" width="215" alt="Mobile day view with weekday selector and bottom navigation"></a>
    </td>
    <td valign="top">
      <h4>On your phone</h4>
      <p>Use the weekday strip to switch dates and the bottom bar to move between pages. Switch to Agenda to scan the whole week.</p>
      <h4>Quick notes</h4>
      <p>Open the note icon from any page to capture a question, tick off a reminder or edit its text. The badge counts unfinished notes. Task-specific notes stay with their session.</p>
      <h4>Print a day or a week</h4>
      <p>Open the printer icon to <a href="docs/previews/print-preview.jpg">preview your schedule</a>. Pick a date and choose <b>Day</b> for a detailed portrait plan or <b>Week</b> for a Monday–Sunday landscape table. Overnight sessions appear on their starting date with a +1 day label.</p>
    </td>
  </tr>
</table>

Choose **Sunrise**, **Lagoon** or **Lavender**. The daily plan includes task notes, linked chapters and books, and ruled writing space by default. Week starts compact. You can change these options separately for each layout. Use **Print / Save PDF**, then choose your printer or **Save as PDF** in the browser. Check the final page breaks and turn off browser headers and footers for a clean copy.

[Sample daily PDF](docs/previews/daily-plan.pdf) · [Sample weekly PDF](docs/previews/weekly-plan.pdf)

### 04 · Recover missed work

Unfinished tasks dated before today appear in **Backlogs**, along with tasks explicitly flagged as backlog. You can open one task for a precise change or select several and choose **Done**, **Today**, **Tomorrow**, **Skip** or **Delete**. Bulk rescheduling keeps the original clock times. Check for overlaps afterwards.

Long lists show 50 rows at a time. **Select shown** applies to the visible rows. Use **Show more** to include older work. Completed and skipped tasks leave this list.

<details>
<summary><strong>View the backlog screen</strong></summary>

[![Backlog entries with dates, subject colors and selection controls](docs/previews/backlogs.jpg)](docs/previews/backlogs.jpg)

</details>

### 05 · Read your progress

[![Dashboard with daily hours, weekly progress, subject breakdown and upcoming tasks](docs/previews/dashboard.jpg)](docs/previews/dashboard.jpg)

Hover, tap or focus a bar for its exact value. Switch between **14 days** and **4 weeks** to compare your recent days with longer trends. Select an upcoming task to edit it.

| Measure | Calculation |
| --- | --- |
| Studied time | Sum of scheduled durations for tasks marked done. There is no stopwatch. Two completed overlapping tasks each count in full. |
| Task completion | Completed tasks divided by all tasks in the selected period. Skipped tasks stay in the denominator. |
| Study streak | Consecutive dates with a completed task, starting today if you have finished something or yesterday if you have yet to finish today. |
| Chapter progress | Completed chapters divided by total chapters for the subject. This is independent of the number of study sessions. |
| Subject time | Completed minutes per subject in the current Monday–Sunday week. Subject-free activities can contribute to the overall total. |

## How devices stay in sync

```mermaid
flowchart LR
    Phone["Phone browser"] --> Hosted["Vercel · Next.js"]
    Laptop["Laptop browser"] --> Hosted
    Laptop --> Local["Local · Next.js"]
    Hosted --> DB[("Supabase PostgreSQL")]
    Local --> DB
    Git["GitHub · code"] -.->|Deploy| Hosted
    style Phone fill:#193144,stroke:#79baff,color:#ffffff
    style Laptop fill:#193144,stroke:#79baff,color:#ffffff
    style Hosted fill:#302351,stroke:#b7a3ff,color:#ffffff
    style Local fill:#302351,stroke:#b7a3ff,color:#ffffff
    style DB fill:#11372f,stroke:#56dfb3,color:#ffffff
    style Git fill:#372636,stroke:#f889ce,color:#ffffff
```

1. **Save.** The browser reflects an edit immediately. The [sync layer](src/lib/sync.mjs) queues changes for each record. A failed write reports the problem and restores the confirmed state.
2. **Check.** A visible tab checks the server revision about every 15 seconds and when it regains focus. A backgrounded phone can delay that check.
3. **Refresh.** When the revision changes, the app reads all four collections in pages and checks that the pages agree on a revision. It retries inconsistent reads and retains the previous snapshot if a refresh fails.
4. **Resolve.** If two devices edit the same record, the server checks its last update timestamp. A stale write receives a conflict. Copy your unsaved text before closing, reopen the latest record and reapply what you still need.

**Shared** · Saved tasks, chapter status, books and notes.

**Local to the open page** · Selected date, Library search and book filter, sidebar position and unsaved drafts.

**Sign-in** · Refreshing the planner in the same tab keeps you signed in. Closing it or opening a new tab requires your password again. Signing in there replaces the previous login in that browser. Other browsers and devices stay independent.

The planner warns you a minute before sign-out. After 15 minutes of inactivity or 12 hours total, sign in again. Save your changes before leaving. On a shared device, use **Log out** to revoke the session immediately.

A date and clock time keep their entered values. The device’s local date determines what counts as today. Check both devices’ dates when comparing screens. This is an online app. Wait for a successful save before leaving a session.

## Setup questions

<details>
<summary><strong>Which password gets me into the planner?</strong></summary>

Use `admin` and the random plain password printed by `npm run auth:generate`. Save it privately. The separate `v1.…` verifier goes into `PLANNER_PASSWORD_HASH`. The password from `database/rotate-login.sql` belongs inside `PLANNER_DATABASE_URL`. [See the credential map and recovery steps](DEPLOYMENT.md#5-prepare-the-planner-login).

</details>

<details>
<summary><strong>What does Supabase handle?</strong></summary>

One [Supabase project](DEPLOYMENT.md#2-create-a-supabase-project) stores the records for one planner. All devices that use that planner share the same data. The app manages sign-in through its server routes. No Supabase Auth signup or public API keys are required.

</details>

<details>
<summary><strong>What about the SQL Editor’s RLS warning?</strong></summary>

For the complete, unchanged [schema script](supabase-scheme.sql), let the script manage row level security. It enables RLS on seven runtime tables and installs policies before committing. See the [exact prompt and verification query](DEPLOYMENT.md#rls-prompt) before running it.

</details>

<details>
<summary><strong>Why does the local check pass but the online check report SELF_SIGNED_CERT_IN_CHAIN?</strong></summary>

The first check validates settings. The second opens a verified connection to PostgreSQL. If the root is missing, install the official Supabase root for this application through `PLANNER_DATABASE_CA` on each server that needs it. [Follow the certificate walkthrough](DEPLOYMENT.md#certificate-setup). Keep TLS verification on.

</details>

<details>
<summary><strong>Which settings does Vercel need?</strong></summary>

Set `PLANNER_DATABASE_URL`, `PLANNER_PASSWORD_HASH` and, when required, `PLANNER_DATABASE_CA` for Production. Leave **Enable access to System Environment Variables** checked. [See the Vercel settings table](DEPLOYMENT.md#vercel-settings).

</details>

<details>
<summary><strong>Do I need to push every time I change my timetable?</strong></summary>

No. Save in the app. Supabase holds your planner records. GitHub holds the code and documentation. [See how devices stay in sync](#how-devices-stay-in-sync).

</details>

## Inside the repository

| Layer | Implementation | Where to start |
| --- | --- | --- |
| Pages and navigation | Next.js 16 App Router, React 19, shared layout and dialogs | [Planner](src/app/page.js) · [Layout](src/components/client-layout.jsx) · [Shared controls](src/components/shared.jsx) |
| State and calendar | Jotai, Day.js, minute-based scheduling and overlap lanes | [Atoms](src/lib/atoms.js) · [Derived state](src/lib/view.js) · [Schedule](src/lib/schedule.mjs) |
| Appearance | Plain CSS, bundled Inter, Lucide icons and a static [twilight illustration](public/twilight.webp) | [Theme](src/app/globals.css) · [Shell](src/app/shell.css) · [Calendar](src/app/calendar.css) · [Forms](src/app/forms.css) · [Collections](src/app/collections.css) |
| Client and API | Same-origin requests, server validation with Zod, record version checks | [API client](src/lib/api.js) · [Route handlers](src/app/api) · [Schemas](src/lib/records.mjs) |
| Storage | PostgreSQL via `pg`, verified TLS and the Supabase shared transaction pooler | [Connection](src/lib/supabase-server.js) · [Queries](src/lib/database.mjs) · [Schema](supabase-scheme.sql) |
| Tests | Node test runner, isolated PGlite database and simulated competing writes | [Test suite](tests) · [Database fixture](tests/fixture.mjs) |

### Access and privacy

- [Session routes](src/app/api/session) verify the password on the server with a salted scrypt verifier. Every data request requires a valid database session, a session cookie and a matching short-lived tab key. Production cookies are Secure, HttpOnly and SameSite Strict.
- The server checks request origin, throttles login attempts and validates record shapes. The restricted `day_planner_app` role accesses the private schema. The browser receives neither the PostgreSQL URL nor the password verifier.
- The four user collections are `tasks`, `chapters`, `books` and `notes`. Three additional runtime tables manage sessions, login limits and sync revisions. An owner-only archive stores unresolved book and chapter references.
- This is a shared workspace. Giving someone the login grants access to every subject and record. For a separate student with private data, use a separate installation.

> [!WARNING]
> Never commit `.env.local`, database exports or live credentials. A trusted local copy pointed at Production can modify live records. Keep experiments and unreviewed previews on separate credentials and data.

## Commands

Run commands from the repository root. Node.js 24 and the npm lockfile are the supported baseline.

| Command | When to use it |
| --- | --- |
| `npm ci` | Install the locked dependencies after cloning or changing the lockfile. |
| `npm run check` | Run lint, tests and a production build in order. This does not test a hosted connection. |
| `npm run lint` | Check JavaScript and React with zero warnings allowed. |
| `npm test` | Test dates, overnight scheduling, migration, record validation, permissions, sessions and sync conflicts in isolation. |
| `npm run auth:generate` | Generate a new admin password and matching verifier in a private terminal. Keep both outputs secure. |
| `npm run config:check` | Validate local settings without opening a database connection. |
| `npm run config:check -- --online` | Read the configured database’s permissions, sync state, triggers and record counts. |
| `npm run dev -- --hostname 127.0.0.1` | Start the development server on this computer. |
| `npm run build` | Create a production build. |
| `npm start -- --hostname 127.0.0.1` | Serve the production build locally after building it. |

### Further reading

- **[Deployment and recovery](DEPLOYMENT.md)** — Windows setup, GitHub Desktop, Supabase, Vercel, phone verification and troubleshooting.
- **[Backend and security review](REPORT.md)** — Access boundaries, migration behavior, conflict handling and limitations.
- **[Interface and performance review](UI_REPORT.md)** — Design decisions, browser measurements, test conditions and screenshots.
- **[Sign-in screen](docs/previews/login.jpg)** · **[Phone layout](docs/previews/phone.jpg)** · **[All previews](docs/previews)**

---

<p align="center"><strong>Day Planner</strong> &nbsp; · &nbsp; Private project. All rights reserved.</p>
