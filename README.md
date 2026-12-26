<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Supabase-Cloud-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Framer_Motion-12-FF0050?style=for-the-badge&logo=framer&logoColor=white" alt="Framer Motion" />
  <img src="https://img.shields.io/badge/Jotai-Atoms-000?style=for-the-badge" alt="Jotai" />
</p>

<h1 align="center">
  📅 Day Planner
</h1>

<p align="center">
  <strong>A premium, neon-infused study planner</strong> with a weekly timetable grid, interactive dashboard analytics, subject & chapter tracking, a book library, backlog management, quick notes, and print-ready schedules — all powered by Supabase cloud sync.
</p>

<p align="center">
  <a href="#-features">Features</a> •
  <a href="#-tech-stack">Tech Stack</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#%EF%B8%8F-getting-started">Getting Started</a> •
  <a href="#-database-schema">Database</a> •
  <a href="#-ui-design-system">Design System</a> •
  <a href="#-project-structure">Project Structure</a>
</p>

---

## ✨ Features

### 🗓️ Weekly Planner (Home Page)
The heart of the app — a Google Calendar-style **time-grid** spanning 6 AM → Midnight (18 hours) across 7 days.

| Feature | Description |
|---|---|
| **Absolute-positioned task blocks** | Tasks span multiple time slots based on their start/end times, rendered as absolutely-positioned overlays on the grid |
| **Subject color coding** | Each subject (Physics ⚛️, Chemistry 🧪, Maths 📐, Biology 🧬, English 📝) has its own unique gradient + glow color |
| **Priority ribbon flags** | Top-right corner triangle badges with H/M/L initials |
| **Inline status/priority panel** | Expand a task's bottom tab to quickly set ✅ Completed / ⏭️ Skipped status and 🟠🟡🟢 priority levels |
| **Today column glow** | Dual animated saber beams (cyan clockwise + magenta counter-clockwise) wrap the today column using `conic-gradient` animations |
| **Current time indicator** | A red horizontal line showing real-time position, updated every 60s |
| **Week navigation** | Prev/Next arrows + "NOW" button to jump to the current ISO week |
| **Click-to-create** | Click any empty time slot to open the task creation modal pre-filled with that date and time |

### 📊 Dashboard
A comprehensive analytics view with **6 stat cards** and **6 data visualizations**, all with animated loading skeletons.

| Widget | Type | Data |
|---|---|---|
| **Today Progress** | Stat card + SVG ring | Tasks done/total with animated progress circle |
| **Hours This Week** | Stat card | Sum of completed task durations |
| **Total / Completed / Completion Rate** | Stat cards | All-time metrics |
| **Overdue Count** | Stat card | Dynamic red/green color based on count |
| **Daily Study Hours** | Recharts `BarChart` | Last 14 days of study hours |
| **Weekly Progress** | SVG donut chart | Animated progress ring with Framer Motion |
| **Hours by Subject** | Recharts `BarChart` | Subject-colored bars for the current week |
| **Weekly Trend** | Recharts `LineChart` | 4-week trend with neon cyan glow |
| **Category Breakdown** | Recharts `PieChart` | Donut chart of task categories |
| **Upcoming Tasks** | List | Next 8 pending tasks with urgency fading |
| **Subject Progress** | Progress bars | Per-subject completion with animated fills |
| **Chapter Progress** | Grid cards | Per-subject chapter status breakdown |

### 📕 Library
A beautiful, interactive **bookshelf UI** for managing study books per subject.

| Feature | Description |
|---|---|
| **Visual bookshelf** | Books displayed as physical spines on wooden shelves with 3D depth illusion, shadows, and wood-grain textures |
| **Subject-colored spines** | Each subject has a unique spine color palette with deterministic height/width variations for visual interest |
| **Hover tooltip cards** | Hovering a book spine reveals a floating card with title, author, publisher, subject badge, and edit/delete actions |
| **Subject tab filtering** | Tab bar to filter by subject or view the complete "All Books" collection |
| **CRUD modal** | Add/edit books with title, author, publisher fields; subject selector for new books |
| **Task linking** | Books from the library can be linked to tasks in the task modal (for Theory, Revision, Practice, and Others categories) |

### 📚 Subjects & Chapters
A **2×2 quadrant grid** (Physics, Chemistry, Maths, Biology) + a full-width English card.

- **Chapter management** — Add, delete, and track chapters per subject
- **3-state status selector** — ⏸️ Not Started → 📖 In Progress → ✅ Completed — with an animated dropdown
- **Progress bars** — Per-subject completion percentage with gradient fills and glow shadows
- **Visual hierarchy** — Chapters are rendered with fading opacity based on their position

### ⚠️ Backlogs
A dedicated view for managing overdue tasks with **bulk actions**.

| Feature | Description |
|---|---|
| **Urgency badges** | Color-coded: Yellow (< 3 days), Orange (3–7 days), Red (> 7 days overdue) |
| **Bulk selection** | Select all / individual checkboxes |
| **Bulk actions** | ✅ Mark Done, 📅 Reschedule to Today/Tomorrow, ⏭️ Skip, 🗑️ Delete |
| **Empty state** | Celebratory "All caught up!" screen with emerald glow |

### 📝 Quick Notes
A **slide-in panel** accessible from any page via the topbar.

- **Inline editing** — Click a note to edit in place
- **Toggle completion** — Checkbox to mark notes as done
- **Badge count** — Topbar shows undone count with a rose notification pill
- **Cloud sync** — Edits to each note are sent in order.

### 🖨️ Print Modal
Generate print-ready daily routines.

- Opens a new browser window with a clean, styled schedule
- Includes subject colors, chapter names, priority dots, and status icons
- Auto-closes the print window after the user finishes the print dialog

---

## 🛠 Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router) | Server/client rendering, file-based routing |
| **UI Library** | [React 19](https://react.dev/) | Component model, hooks |
| **State Management** | [Jotai 2](https://jotai.org/) | Atomic state with `atom`, `atomWithStorage` |
| **Database** | [Supabase](https://supabase.com/) (PostgreSQL) | Cloud-first data persistence with RLS |
| **Styling** | [Tailwind CSS 4](https://tailwindcss.com/) + Vanilla CSS (~1800 lines) | Utility classes + custom neon design system |
| **Animations** | [Framer Motion 12](https://www.framer.com/motion/) | Page transitions, progress bars, staggered lists |
| **Charts** | [Recharts 3](https://recharts.org/) | Bar, Line, Pie charts with custom tooltips |
| **UI Primitives** | [Radix UI](https://www.radix-ui.com/) + [shadcn/ui](https://ui.shadcn.com/) | Dialog, Select, Dropdown, Tooltip, Checkbox, etc. |
| **Icons** | [Lucide React](https://lucide.dev/) | 40+ clean, consistent SVG icons |
| **Dates** | [Day.js](https://day.js.org/) | Lightweight date manipulation with ISO week support |
| **Fonts** | Inter (UI), JetBrains Mono (monospace), Orbitron (display) | Typography hierarchy |
| **Notifications** | [Sonner](https://sonner.emilkowal.dev/) | Toast notifications with rich styling |

---

## 🏗 Architecture

### Data Flow

The existing login form calls `/api/session`. The server verifies the single admin account and sets an expiring HttpOnly cookie backed by a revocable database session. The client checks the database revision on focus and every 15 seconds while visible.

```mermaid
flowchart LR
    A[Planner] --> B[Jotai store]
    B --> C[Per-record write queue]
    C --> D[Authenticated Next.js API]
    D --> E[(Supabase)]
    E --> D
    D --> B
```

### State Management (Jotai)

| Atom | Type | Persistence | Purpose |
|---|---|---|---|
| `tasksAtom` | `atom([])` | Cloud-only | All tasks (fetched from Supabase) |
| `chaptersAtom` | `atom([])` | Cloud-only | All chapters |
| `notesAtom` | `atom([])` | Cloud-only | Quick notes |
| `booksAtom` | `atom([])` | Cloud-only | Library books |
| `hydrationStatusAtom` | `atom('idle')` | Memory | Loading state: idle → loading → done/error |
| `sidebarCollapsedAtom` | `atomWithStorage` | localStorage | Sidebar expanded/collapsed |
| `notesPanelOpenAtom` | `atom(false)` | Memory | Quick notes panel visibility |
| `currentWeekStartAtom` | `atom(...)` | Memory | Currently viewed week (ISO Monday) |

### Custom Hooks

| Hook | File | Description |
|---|---|---|
| `useTaskActions()` | `lib/atoms.js` | CRUD operations for tasks with ordered cloud sync |
| `useChapterActions()` | `lib/atoms.js` | CRUD for chapters |
| `useNoteActions()` | `lib/atoms.js` | CRUD for notes (add, toggle, delete, edit) |
| `useBookActions()` | `lib/atoms.js` | CRUD for library books |
| `useWeekNavigation()` | `lib/atoms.js` | Navigate between ISO weeks |

---

## ⚙️ Getting Started

### Prerequisites

- **Node.js** 22.12+ or 24 LTS
- **npm** ≥ 9
- A **Supabase** project (free tier works)

### 1. Clone & Install

```bash
git clone https://github.com/dso904/Study-Planner.git
cd Study-Planner
npm ci
```

### 2. Configure the backend

Follow [the deployment guide](DEPLOYMENT.md) to upgrade the existing database and configure Vercel. The only required server settings are `PLANNER_DATABASE_URL` and `PLANNER_PASSWORD_HASH`. Use the restricted PostgreSQL role and a separate development database for local testing. Keep real credentials outside Git.

### 3. Check configuration

Copy [.env.example](.env.example) to `.env.local` if needed and fill in your local settings. Run `npm run config:check -- --online` to verify the connection, triggers and record counts.

### 4. Run the Dev Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and you're live. 🎉

### 5. Build for Production

```bash
npm run build
npm start
```

---

## 🗄 Database Schema

### Tables and access

The private `day_planner` schema contains tasks, chapters, notes and books. The server connects to PostgreSQL using the restricted `day_planner_app` role. Sessions and login limits are stored in the database. Each authenticated browser accesses the same planner.

See [supabase-scheme.sql](supabase-scheme.sql) for the schema, row policies, triggers and upgrade checks. [The engineering report](REPORT.md) lists what was verified and the remaining limitations.

---

## 🎨 UI Design System

### Color Palette

The app uses a **neon-on-dark** aesthetic with these primary accent colors:

| Color | Hex | CSS Variable | Usage |
|---|---|---|---|
| 🟣 Violet | `#8b5cf6` | `--color-neon-violet` | Primary accent, sidebar active states |
| 🔵 Cyan | `#22d3ee` | `--color-neon-cyan` | Today highlights, in-progress states |
| 🩷 Pink | `#f472b6` | `--color-neon-pink` | Chemistry subject, category charts |
| 🟠 Orange | `#fb923c` | `--color-neon-orange` | Backlog urgency, upcoming tasks |
| 🟢 Green | `#34d399` | `--color-neon-green` | Completed states, Biology subject |
| 🔴 Red | `#f43f5e` | `--color-neon-red` | Destructive actions, critical priority |
| 🟡 Yellow | `#facc15` | `--color-neon-yellow` | Physics subject, medium priority |

### Subject Color Map

| Subject | Emoji | Color | Gradient |
|---|---|---|---|
| Physics | ⚛️ | `#facc15` | Golden amber |
| Chemistry | 🧪 | `#f472b6` | Pink rose |
| Maths | 📐 | `#ef4444` | Crimson red |
| Biology | 🧬 | `#34d399` | Emerald green |
| English | 📝 | `#60a5fa` | Sky blue |

### Typography

| Font | Variable | Usage |
|---|---|---|
| **Inter** | `--font-inter` | Body text, headings |
| **JetBrains Mono** | `--font-mono` | Monospace labels, badges, stats |
| **Orbitron** | (imported) | Time labels in the weekly grid |

### Visual Effects

| Effect | Implementation | Used In |
|---|---|---|
| **Glassmorphism** | `backdrop-filter: blur(20px)` + translucent backgrounds | Sidebar, topbar, status bar, panels |
| **Neon glow text** | Multi-color gradient with `background-clip: text` | Dashboard stats |
| **Animated mesh background** | 6 radial gradients + SVG noise texture + floating blobs with `meshDrift` keyframes | Body background |
| **Dual saber border** | `conic-gradient` with `@property --angle` animation (clockwise cyan + counter-clockwise magenta) | Today column |
| **Shimmer bars** | `linear-gradient` horizontal sweep animation | In-progress task blocks |
| **Progress pulse** | `box-shadow` keyframe animation | In-progress task glow |
| **Striped overlay** | `repeating-linear-gradient(-45deg, ...)` | Skipped task blocks |
| **Staggered entrance** | Framer Motion with delay multiplied by index | Dashboard cards, backlog list, subject chapters |
| **Custom scrollbar** | 6px width, transparent track, translucent thumb | Global |
| **Dot grid pattern** | 24×24px repeating radial gradient | Body overlay |

### Task Status Visual States

| Status | Border Color | Special Effect |
|---|---|---|
| `pending` | Subject color | Normal — subtle left border glow |
| `in_progress` | Cyan `#22d3ee` | Pulsing glow animation + animated shimmer bar at bottom |
| `done` | Green `#34d399` | Emerald glow + green tint overlay + strikethrough title |
| `skipped` | Slate `#64748b` | Diagonal stripes + blue-gray tint + strikethrough title |
| `missed` | Red `#f43f5e` | Red inset shadow + tinted overlay |

---

## 📁 Project Structure

```
Day-Planner/
├── tests/                       # Node regression tests
├── src/
│   ├── app/                     # Next.js App Router pages
│   │   ├── api/                 # Session and planner record routes
│   │   ├── layout.js            # Root layout (fonts, metadata)
│   │   ├── globals.css          # 1800-line design system
│   │   ├── page.js              # 📅 Weekly Planner (home)
│   │   ├── dashboard/page.js    # 📊 Dashboard analytics
│   │   ├── subjects/page.js     # 📚 Subject & chapter tracking
│   │   ├── library/page.js      # 📕 Book library with bookshelf UI
│   │   └── backlogs/page.js     # ⚠️ Backlog management
│   │
│   ├── components/
│   │   ├── client-layout.jsx    # App shell (Sidebar + Topbar + StatusBar)
│   │   ├── store-hydrator.jsx   # Supabase data loader on mount
│   │   ├── error-boundary.jsx   # React error boundary
│   │   ├── print-modal.jsx      # Print-ready schedule generator
│   │   │
│   │   ├── layout/
│   │   │   ├── sidebar.jsx      # Collapsible navigation sidebar
│   │   │   ├── topbar.jsx       # Header with notes/print toggles
│   │   │   ├── status-bar.jsx   # Bottom bar (streak, today stats, date)
│   │   │   └── page-transition.jsx  # Framer Motion route wrapper
│   │   │
│   │   ├── tasks/
│   │   │   └── task-modal.jsx   # Create/edit task dialog
│   │   │
│   │   ├── quick-notes/
│   │   │   └── quick-notes.jsx  # Slide-in notes panel
│   │   │
│   │   └── ui/                  # 15 shadcn/Radix primitives
│   │       ├── badge.jsx        ├── button.jsx
│   │       ├── card.jsx         ├── checkbox.jsx
│   │       ├── dialog.jsx       ├── dropdown-menu.jsx
│   │       ├── input.jsx        ├── label.jsx
│   │       ├── progress.jsx     ├── select.jsx
│   │       ├── separator.jsx    ├── sheet.jsx
│   │       ├── sonner.jsx       ├── textarea.jsx
│   │       └── tooltip.jsx
│   │
│   ├── hooks/
│   │   └── use-mobile.js        # Mobile breakpoint hook
│   │
│   └── lib/
│       ├── atoms.js             # Jotai atoms + CRUD hooks + Supabase sync
│       ├── auth.js              # Browser session state
│       ├── api-auth.js          # Server session verification
│       ├── database.mjs         # Versioned writes and paginated reads
│       ├── records.mjs          # Request schemas
│       ├── sync.mjs             # Write ordering and hydration
│       ├── dates.js             # Day.js utilities (week, format, position)
│       ├── supabase-server.js   # Server-only PostgreSQL pool
│       └── utils.js             # Utility functions (cn)
│
├── supabase-scheme.sql          # Database DDL + RLS + triggers
├── components.json              # shadcn/ui configuration
├── next.config.mjs              # Next.js config (security headers)
├── package.json                 # Dependencies & scripts
├── postcss.config.mjs           # PostCSS (Tailwind)
├── eslint.config.mjs            # ESLint configuration
└── .env.local                   # Environment variables (gitignored)
```

---

## 🧠 Key Design Decisions

### Cloud storage and synchronization

The client loads all four collections at login, on reconnect and when another device changes the database revision. The API pages through records in a stable order, so dashboards and backlogs can use older tasks. Each mutation updates memory immediately. Writes to the same row run in order. The server uses `updated_at` from the last confirmed version to guard edits and deletes. On conflicts the client loads the current row. On request failure it rolls back and reports an error. Unsaved changes have no durable offline queue.

See [the engineering report](REPORT.md) for deployment requirements, verification and outstanding work.

---

## 🧪 Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server with hot reload |
| `npm run build` | Create optimized production build |
| `npm start` | Start production server |
| `npm run lint` | Run ESLint checks |
| `npm test` | Run local regression tests |
| `npm run auth:generate` | Generate a private admin password and verifier |
| `npm run config:check` | Check server settings without printing their values |

---

## 📐 Layout Dimensions

| Element | Size | CSS Variable |
|---|---|---|
| Sidebar (expanded) | 240px | `--sidebar-w` |
| Sidebar (collapsed) | 64px | `--sidebar-collapsed-w` |
| Topbar height | 64px | `--topbar-h` |
| Status bar height | 32px | `--statusbar-h` |
| Time slot cell height | 120px | — |

---

## 📄 License

This project is private and not open-sourced.

---

<p align="center">
  Built with ❤️ using Next.js, Supabase & a lot of neon gradients ✨
</p>
