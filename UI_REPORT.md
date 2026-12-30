# Study Planner interface and browser review

[Product tour](README.md) · [Public design](docs/public-design.md) · [Test setup](REPORT.md#reproduce-the-checks) · [Deployment](DEPLOYMENT.md)

## From the public demo to a private planner

[![Study Planner homepage with the title above the open book](docs/previews/home.jpg)](docs/previews/home.jpg)

The [eclipse](docs/previews/eclipse.jpg) settles into the homepage title. **Esc**, **Tab**, a click, a tap or a scroll skips it. Refreshing the homepage returns to the top. A direct visit to `/#demo` opens the [sample timetable](docs/previews/demo.jpg). The device’s reduced-motion setting skips the opening and removes transitions.

Use the **Day** and **Week** cards to preview the layouts. The editable demo starts in Week on larger screens and Day on narrow screens. Add a task, edit its time, complete it and move the missed genetics task to tomorrow. **Reset demo** restores the fictional week. Demo edits stay in browser memory and are never transferred into a new account.

## Account screens

| Screen | What to expect |
| --- | --- |
| [Create account](docs/previews/register.jpg) · `/register` | Enter a display name, username and password, then confirm the password. A new account starts with an empty planner. |
| Save codes · `/recovery-codes` | Copy or download five codes. Confirm you saved them and your username. The screen expires after ten minutes and cannot be recovered by reloading. |
| [Log in](docs/previews/login.jpg) · `/login` | Password visibility and autofill are available. A successful login can return to the requested workspace page. |
| [Forgot password](docs/previews/forgot-password.jpg) · `/forgot-password` | Verify the username and one unused code. This consumes that code. |
| Reset password · `/reset-password` | Finish in the same tab within ten minutes. Save the replacement codes, then sign in again. |
| [Signed out](docs/previews/signed-out.jpg) | Logging out of the workspace returns to the login form with a confirmation. The private workspace is cleared immediately. |

The gallery omits recovery-code and reset-proof contents. If you leave the code screen before saving, sign in with your current password and replace the batch under **Settings → Recovery codes**.

## Profile and settings

| [Collapsed sidebar](docs/previews/profile.jpg) | [Expanded sidebar](docs/previews/profile-expanded.jpg) |
| --- | --- |
| [![Initials button with the account settings menu open](docs/previews/profile.jpg)](docs/previews/profile.jpg) | [![Profile row with initials, display name, username and settings gear](docs/previews/profile-expanded.jpg)](docs/previews/profile-expanded.jpg) |
| Select **Profile** near the bottom, then **Account settings**. Press **Esc** to dismiss the menu. | Select **Expand menu** to show the sidebar. The profile row opens settings directly. |

On phones, tap **Profile** at the right of the bottom navigation. **Log out** is in the top bar on phones and at the bottom of the sidebar on desktop.

[Settings](docs/previews/settings.jpg) groups the display name, recovery codes, password, active sessions and account deletion. **End session** targets a different session. **Log out everywhere** includes the current device. Sensitive actions ask for the current password.

## Workspace

[![Weekly calendar with six subjects and a mixture of pending and completed sessions](docs/previews/planner.jpg)](docs/previews/planner.jpg)

| View | Interaction |
| --- | --- |
| [Planner](docs/previews/planner.jpg) · `/planner` | Choose Week, Day or Agenda on desktop. Jump to a date or return to **Today**. Pick **Plan without a subject** to start with an empty workspace. |
| [Task editor](docs/previews/editor.jpg) | Press **N**, select a time slot or open a task. Dragging on desktop opens a draft. Review the date, time, chapter and book before saving. |
| [Subjects](docs/previews/subjects.jpg) · `/subjects` | Select a name, color and icon. Track chapter status, reorder subjects, archive finished courses and restore them later. |
| [Library](docs/previews/library.jpg) · `/library` | Search or filter books. A book stays with its original subject when edited. |
| [Backlogs](docs/previews/backlogs.jpg) · `/backlogs` | Select unfinished work. Mark it done, move it to today or tomorrow, skip it or delete it. Check individual results after a bulk change. |
| [Dashboard](docs/previews/dashboard.jpg) · `/dashboard` | Switch between 14 days and four weeks. Study time sums the scheduled duration of completed sessions. Check chapter progress and upcoming work. |
| Quick notes | Select the note icon in the top bar to record a reminder without leaving the current workspace view. |

<p align="center">
  <a href="docs/previews/phone.jpg"><img src="docs/previews/phone.jpg" width="31%" alt="Daily schedule and bottom navigation on a phone"></a>
  <a href="docs/previews/subjects-phone.jpg"><img src="docs/previews/subjects-phone.jpg" width="31%" alt="Chapter progress and subject cards on a phone"></a>
  <a href="docs/previews/profile-phone.jpg"><img src="docs/previews/profile-phone.jpg" width="31%" alt="Phone profile menu with Account settings"></a>
</p>

On phones the planner offers Day and Agenda. The day view includes a row of dates for the week. Keyboard users can skip to the main content, move between calendar slots with arrow keys and dismiss dialogs with **Esc**. A renewable session shows **Stay signed in** in the final minute before the idle timeout.

## Printed plans

[![Daily print preview showing chapter and book links, task details and theme controls](docs/previews/print-preview.jpg)](docs/previews/print-preview.jpg)

Choose **Print schedule** and select Day or Week. Pick a date and one of three themes, Sunrise, Lagoon or Lavender. Toggle task notes, reading materials and writing space. **Print / Save PDF** becomes available when the selection contains tasks. The day layout prints in portrait and the week in landscape. Check page breaks in your browser’s print preview.

[Example daily PDF](docs/previews/daily-plan.pdf) · [Example weekly PDF](docs/previews/weekly-plan.pdf)

## Browser checks

The [Playwright suite](integration/browser.mjs) ran against a production build on local HTTPS with disposable accounts. See the [verification report](REPORT.md#verification-record) for the environment and limits.

| Scope | Verified locally |
| --- | --- |
| Chromium, Firefox and WebKit | Eclipse completion and skip, refresh from a scrolled position and the FAQ, direct links to the demo, changes to device motion preferences, account sign-in and profile settings |
| Chromium | Mobile registration, storage denial, empty workspace, same-tab reload, separate tabs, session expiry, sync across contexts, recovery, offline logout, keyboard and drag interactions, both print layouts and responsive widths from 320 px |
| Automated accessibility | axe checks for WCAG 2.0 and 2.1 A/AA rules on the homepage, registration, login, subjects and settings found no violations in the states tested. |

Browser emulation does not cover every phone, screen reader, keyboard or printer. Check the actual deployment with zoom, autofill, long names, a lost connection and print preview. Follow the [deployment checklist](DEPLOYMENT.md#verify-the-site) for live checks.

## Visual assets

The public site uses [custom lettering](src/components/public/wordmark.jsx), a [corona texture](src/app/%28public%29/corona.webp) and an [animated book](src/components/public/book.jsx). The [twilight illustration](public/twilight.webp) appears on the workspace streak and chapter cards. The [repository banner](docs/study-planner.svg) is available separately.

All [preview files](docs/previews) use fictional data. The workspace gallery shows a populated example, while a newly registered account has no subjects or tasks. The PDF samples were printed from Chromium with CSS page sizing and backgrounds enabled.
