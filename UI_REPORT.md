# Day Planner interface and browser review

**29 December 2026** · [Product tour](README.md) · [Security and deployment evidence](REPORT.md) · [Owner checklist](DEPLOYMENT.md)

## From the public demo to a private planner

[![The landscape homepage, navigation and first rows of the interactive planner](docs/previews/home.jpg)](docs/previews/home.jpg)

The homepage explains the study planner above a working sample schedule. The same Week, Day and Agenda concepts carry into the private planner. On narrow screens the demo starts with a day view. A visitor can edit a session, mark work complete, move a missed task to tomorrow and reset the schedule. Sample subjects and times belong only to the demo. The demo needs no account, storage permission or private API.

| Screen | What to expect |
| --- | --- |
| [Create account](docs/previews/register.jpg) | Display name, username, password and confirmation. A warning explains the recovery-code requirement before submission. |
| [Login](docs/previews/login.jpg) | Password visibility control, password-manager fields and a recovery link. A successful login can return to a recognized private route. |
| [Forgot password](docs/previews/forgot-password.jpg) | One saved code and username, followed by a reset form. Proofs stay out of navigation URLs. |
| [Settings](docs/previews/settings.jpg) | Profile, code replacement, password change, device sessions and account deletion. Sensitive actions ask for the current password. |

The code screen supports copy and download. The user confirms that the codes and username are saved before continuing. No real codes or valid credentials are shown in the gallery. If the screen is closed before saving, log in with the current password and replace the batch in Settings.

## Workspace

[![Weekly calendar with a personal set of six subjects](docs/previews/planner.jpg)](docs/previews/planner.jpg)

A new planner starts empty. The first action can be to create a subject or plan an unassigned task. The calendar keeps its dark layout and compact navigation. Each color is chosen by the person using it. The workspace can lighten an accent for contrast while retaining the saved value.

| View | Interaction |
| --- | --- |
| [Subjects](docs/previews/subjects.jpg) | Select a name, color and icon. Add chapters, change their status and reorder subjects. Archive finished courses and restore them later. |
| [Library](docs/previews/library.jpg) | Filter or search books. The subject stays fixed when editing an existing book. |
| [Editor](docs/previews/editor.jpg) | Press **N**, choose a time slot or open a task. A drag opens a move draft. Check start and end times and choose related chapters and books. |
| [Backlogs](docs/previews/backlogs.jpg) | Select unfinished work and mark it done, skip it, move it or delete it. Review interrupted saves after reconnecting. |
| [Dashboard](docs/previews/dashboard.jpg) | Switch between 14 days and four weeks. Compare subjects, completed categories and upcoming sessions. |

<p align="center">
  <img src="docs/previews/phone.jpg" width="32%" alt="Day planner on a narrow phone screen with bottom navigation">
  &nbsp;&nbsp;
  <img src="docs/previews/subjects-phone.jpg" width="32%" alt="Chapter progress and subject controls on a phone">
</p>

The mobile planner keeps the selected day beside an Agenda option. The mobile subject list stacks cards. Native dialogs handle focus and Escape. Keyboard users can reach the main content via the skip link and move between calendar slots with arrow keys. The session warning offers **Stay signed in** when renewal is available.

## Printed plans

[![Print dialog showing a daily schedule with tasks, chapter names, books and a notes area](docs/previews/print-preview.jpg)](docs/previews/print-preview.jpg)

Use **Print schedule** to change date, Day or Week layout, and Sunrise, Lagoon or Lavender colors. Toggle notes, reading materials and writing space. Export using **Print / Save PDF**. Print settings and page breaks can differ across browsers. Review the preview before sharing.

[Open the example daily PDF](docs/previews/daily-plan.pdf) · [Open the example weekly PDF](docs/previews/weekly-plan.pdf)

## What was checked

| Scope | Evidence |
| --- | --- |
| Phase 9 local Chromium | Public demo edits and reset, desktop and phone signup, account locking, new tabs, history navigation, offline logout, idle timeout, recovery, settings, same-account sync between browser contexts, subject and book links, drag, keyboard creation, charts and two PDF layouts |
| Phase 9 local Firefox and WebKit | Touch interaction with the demo and migrated owner login over local HTTPS |
| Accessibility | Automated axe WCAG A/AA checks on home, registration, login, subjects and settings found no violations in the tested states. Keyboard and modal interactions, reduced motion, touch, storage denial and widths from 320px were exercised. |
| Visual review | Compared the planner and print view with the earlier repository previews. Refreshed all gallery screenshots and PDFs from a local production build with fictional data in Phase 10. |
| Phase 10 public Vercel domain | Clean Chromium demo interaction at 1366px and 390px, three account forms rendered, six private routes redirected to login. No intercepted API calls or page errors in that browser pass. [Verification scope](REPORT.md#vercel-verification) |

In the final Phase 9 local run, the browser recorded 24 resource entries totaling 514,394 transferred bytes, a 228 ms load event and approximately 0.006 accumulated layout shift without recent input. These measurements came from local TLS and the scripted demo sequence. They are not field measurements or a score for the deployed domain.

Browser emulation does not cover every physical keyboard, phone, screen reader, network or print driver. Before opening registration, check the actual domain on desktop and phone, including password-manager autofill, zoom, long subject labels, a lost connection during editing and the resulting print layout. Use disposable test accounts and keep private data out of screenshots.

## Visual assets

[Day Planner banner](docs/day-planner.svg) · [Original twilight illustration](public/twilight.webp) · [Preview directory](docs/previews)

The original generated twilight landscape remains the backdrop for the public and account pages. Inter is served from the project's bundled font package. The screenshots use fictional courses and a temporary local account. The desktop previews use a 1440 × 950 viewport, and the phone previews use 390 × 844. The two PDFs were printed from Chromium with print backgrounds and the app's CSS page sizing.
