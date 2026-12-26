# Day Planner UI and performance review

26 December 2026 · Local production build

[Weekly planner](docs/previews/planner.jpg) · [Phone](docs/previews/phone.jpg) · [Editor](docs/previews/editor.jpg) · [Dashboard](docs/previews/dashboard.jpg) · [Subjects](docs/previews/subjects.jpg) · [Library](docs/previews/library.jpg) · [Backlogs](docs/previews/backlogs.jpg) · [Sign-in](docs/previews/login.jpg)

The screenshots use fictional records. The redesign is in the workspace. The hosted Vercel application and Supabase project were left unchanged.

## Assessment

I reviewed the five pages, login, navigation, status display, task editor, notes, print flow and shared state. My subjective rating of the previous version is **8/10 for visual direction and 4/10 for interaction quality**. The subject colors made a dense week easy to recognize. Constantly moving glows competed with the schedule. Opening a task could feel disconnected from the click, and geometry in the calendar code had drifted from the CSS. A long list of style rules also made it difficult to change one component safely.

The new design keeps the midnight background, violet gradients and familiar subject colors. The strongest contrast goes to the active day, task title and primary action. A static alpine illustration carries the sunset colors into the sign-in page and the streak card. Motion is limited to short transitions with a reduced-motion override.

## What changed

| Area | Behavior |
| --- | --- |
| Calendar | One hour height controls the grid and task placement. Earlier hours remain reachable above 6 AM. Overlaps split into lanes. Overnight sessions continue on the next day. Scroll position survives edits and filtering. |
| Interaction | Create from a free hour or press **N**. Navigate focused cells with the arrow keys. Click a task to edit, check it off, or open priority and skip controls. Drag a desktop task onto a free hour to preview a move and confirm or cancel. |
| Mobile | A weekday strip, single-day calendar, agenda, subject filter and bottom navigation replace the cramped week. The same records and forms are available on both layouts. |
| Task editor | Native modal focus and Escape handling, subject-linked book and chapter choices, duration feedback and failed-save handling. The form keeps the draft on a failed write. A stale record requires reopening to review the current version. |
| Dashboard | Daily and weekly charts respond to touch, hover and keyboard focus. The overview includes weekly completion, streak, subject and category breakdowns, chapters, upcoming tasks and backlogs. Completed hours use scheduled durations. |
| Collections | Chapter status controls, search and subject filters for book covers, bulk rescheduling and completion for overdue tasks. Large backlogs start with 50 items and reveal more on request. Selection applies to displayed rows. |
| Shared components | Consistent dialogs, quick notes, daily print sheet, login errors, connection status and recovery screen. The date updates across midnight and on tab visibility changes. |

## Performance evidence

I compared local production builds in headless Chrome using the same 17-task example week at 1440 × 900 and 4× DevTools CPU slowdown. The browser used local API fixtures so server timing did not determine the result. Each sample starts at click dispatch on the empty Monday 6 AM cell and ends at the second animation-frame callback. The editor was verified open and closed with Escape between attempts.

| Measurement | Original | Redesigned |
| --- | ---: | ---: |
| Five samples in milliseconds | 429, 276, 274, 260, 229 | 202, 87, 87, 87, 83 |
| Median | 274 ms | **87 ms** |
| Active animations while idle | 7 | **0** |
| Chrome main-thread task duration in a 2-second idle sample | 1,976 ms | **3 ms** |

The measured median fell about **68%**. With an additional 5,000 historical tasks, the five samples were 181, 92, 83, 83 and 80 ms, with an 83 ms median. Small variations between runs are expected. The first opening is still the slowest. The larger test measures interaction after loading. It excludes downloading and synchronizing that history over a real network.

The work removed continuously animated gradients and borders, scroll-driven React updates, the global page transition, Framer Motion and Recharts. The calendar renders the selected dates, the task menu mounts on demand, and typing in the editor leaves the grid alone. A phone renders 24 time cells instead of 168. The shared illustration is a 179 KB WebP. Styles are divided by responsibility.

These are small, controlled samples. They do not measure field Interaction to Next Paint, GPU time, battery consumption or memory pressure on physical 8 GB hardware. Changing records still requires network access. Dense simultaneous events have less room on the grid. Agenda provides the full list. Before judging production responsiveness, test a real low-end device with a typical account, including cold load, long scrolling and saves over mobile data.

The performance decisions draw on [web.dev guidance on interaction latency](https://web.dev/articles/optimize-inp), [animation rendering costs](https://web.dev/articles/animations-guide) and [Chrome performance profiling](https://developer.chrome.com/docs/devtools/performance/reference).

## Verification

- The production build, full ESLint check and 35 Node tests passed after repository cleanup. The full npm audit returned zero known vulnerabilities at the time of the check. An isolated copy of the upload files passed `npm ci` and `npm run check` without any credentials.
- Browser checks covered five pages at 320, 390, 780, 1080 and 1440 CSS pixels, with no horizontal overflow detected in the primary layouts. They exercised task creation after scrolling, editing, completion, priority, skipping, deletion, drag cancel and save, filters, keyboard navigation, notes, print layout, charts, chapter status, book search and backlog actions.
- Two isolated browser sessions against a temporary PostgreSQL 17 database signed in through the real Next.js routes. The desktop session created a chapter, a book and a linked 11 PM to 1:15 AM task. The phone viewport read and edited the task. The desktop session completed it and showed 2h 15m. Notes and deletion also synchronized after focus refreshes. Quick notes refreshed with the panel open. A simultaneous edit from a second session kept the unsaved draft and showed a conflict. The temporary server was stopped.
- Browser checks used Chrome on Windows. Native pickers, printing and touch behavior on Safari and Firefox remain unverified. The screenshots and fixture timing runs contain no private planner data.

## Release

The UI adds no environment variables or database migration. For the earlier backend upgrade, follow [DEPLOYMENT.md](DEPLOYMENT.md) before deploying this workspace. Use the same production URL on all devices. See the [backend report](REPORT.md) for migration and credential rotation details. The local tests do not verify the production settings or revoke any old hosted credentials.

## Illustration

Built-in image generation was used for the [static landscape](public/twilight.webp), encoded as a 1536 × 1024 WebP. The final prompt was

> An original premium editorial digital landscape illustration wallpaper for a calm, modern study app. Horizontal 3:2 artwork, full bleed, cinematic composition. A small cozy A-frame cabin glowing with warm golden light on a rocky overlook on the RIGHT lower third surrounded by near-black indigo pine silhouettes, looking over a tranquil reflective winding alpine lake disappearing between layers of jagged blue-violet mountains in a misty valley. The distant horizon glows peach pink, magenta lavender fading to a saturated rich violet then dark midnight indigo starry sky at the top. A single delicate luminous ivory crescent moon in the upper right above the cabin, two diagonal fine shooting stars, many tiny scattered delicate stars. The bottom quarter fades to almost black navy silhouettes. Very intentional clean layered shapes, painterly anime background like a screen printed travel poster with a light fine grain and sharp edges, nuanced atmospheric perspective, lush colors and warm/cool contrasts. Gorgeous, elegant and inspiring, legible even in a small crop. No people. Absolutely no text or typography, no graphic borders, no user interface, no icons, no logo.
