# Study Planner public design

[Interface review](../UI_REPORT.md) · [Eclipse](previews/eclipse.jpg) · [Homepage](previews/home.jpg) · [Login](previews/login.jpg) · [Registration](previews/register.jpg)

## From the reading list to the calendar

The design takes its cues from [NAVA by Project Paravid](https://nava.projectparavid.com/). It uses a short introduction, metallic lettering, near-black backgrounds and thin dividers. The homepage walks through a biology assignment, shows day and week views and gives visitors a working sample schedule.

The Study Planner wordmark uses custom SVG lettering. The open book is drawn in two halves. Its pages move around a common spine using CSS perspective. [Michroma](https://fonts.google.com/specimen/Michroma) gives the headline and navigation brand their wide, geometric forms. [Geist Sans and Mono](https://vercel.com/font) handle longer passages, controls and small labels. The app serves these fonts locally.

## Motion and navigation

The homepage opens with a solar eclipse. CSS moves the shadow and flare across a pre-rendered corona as the lettering settles into the page heading. To regenerate the bundled texture locally with Playwright Chromium, run `node scripts/render-corona.mjs`. The production build uses the checked-in WebP file.

Click, scroll, press Tab or press Escape to skip the opening. A refresh returns to the top and replays the eclipse when motion is enabled. A direct link such as `/#demo` skips the opening and lands on that section.

The **Motion** switch controls page animations, including the book, preview cards and account transitions. On phones it appears in the homepage menu. Turning it off also skips future openings in this browser when storage is available. A device set to reduced motion always starts with a still view. Turning motion on enables animations for the current visit without replaying the eclipse.

Account forms appear in a centered panel. Login, registration, verification, reset and recovery codes retain their own routes. The signed-in application keeps its existing workspace layout and fonts.
