# Study Planner public design

[Product tour](../README.md) · [Interface gallery](../UI_REPORT.md) · [Browser checks](../UI_REPORT.md#browser-checks)

## From the eclipse to the timetable

| Opening | Homepage |
| --- | --- |
| [![Study Planner lettering inside the eclipse](previews/eclipse.jpg)](previews/eclipse.jpg) | [![The wordmark above the open book and two calls to action](previews/home.jpg)](previews/home.jpg) |

The short opening, silver lettering and restrained palette take cues from [NAVA by Project Paravid](https://nava.projectparavid.com/). The Study Planner title moves from the eclipse into the page heading. A book opens beneath it. **Start planning** leads to registration for visitors, while returning users with an active session see **Open planner**. **Try the planner** jumps to the interactive week.

The homepage turns “study biology” into a chapter, a time slot and a task to check off. Select either preview card to turn it over. The [live demo](previews/demo.jpg) below the cards lets visitors edit a fictional schedule.

## Opening and navigation

| Action | Result |
| --- | --- |
| Open `/` or refresh the homepage | The eclipse plays for about 4.2 seconds. A reload clears the old fragment, preserves the query string and returns to the top. |
| Open a direct link such as `/#demo` or `/#faq` | The page skips the opening and goes to the requested section. |
| Click, tap, scroll, press **Tab** or press **Esc** during the opening | The overlay closes early. Tab continues keyboard navigation. |
| Enable reduced motion on the device | The intro is skipped. The book stays still and cards change immediately. Enabling reduced motion during the intro closes it. |
| Return from an account page through in-app navigation | The visitor can continue on the homepage without replaying the opening. |

The site follows the device preference automatically. It has no animation preference in browser storage. The controls labelled **Week**, **Day** and **Agenda** only change the schedule view.

## Account pages

[Login](previews/login.jpg) · [Registration](previews/register.jpg) · [Account recovery](previews/forgot-password.jpg) · [Signed out](previews/signed-out.jpg)

The public account layout puts the form over a dimmer version of the book. The wordmark and close button both return home. Login and registration share tabs. The forgot-password page verifies a code before opening the password form. The code display and reset form need state from the preceding step. Their URLs alone cannot restore that state.

## Where to change the design

| Element | Source |
| --- | --- |
| Homepage copy, section IDs and reload behavior | [Homepage](../src/app/%28public%29/page.js) |
| Eclipse timing, reveal and responsive navigation | [Homepage CSS](../src/app/%28public%29/home.css) and [hero](../src/components/public/hero.jsx) |
| Metallic lettering and open pages | [SVG wordmark](../src/components/public/wordmark.jsx), [book](../src/components/public/book.jsx) and [shared styles](../src/app/%28public%29/public.css) |
| Preview cards and editable example | [Cards](../src/components/public/story.jsx), [demo](../src/components/planner-demo.jsx) and [demo CSS](../src/app/%28public%29/demo.css) |
| Account presentation | [Layout](../src/app/%28public%29/%28account%29/layout.js) and [account CSS](../src/app/%28public%29/%28account%29/account.css) |
| Browser and share titles | [Root metadata](../src/app/layout.js), [homepage metadata](../src/app/%28public%29/page.js) and [social image](../src/app/%28public%29/opengraph-image.js) |

The wordmark uses custom SVG paths. [Michroma](https://fonts.google.com/specimen/Michroma) sets the public navigation brand and display headline. [Geist Sans and Mono](https://vercel.com/font) handle public copy and labels. The signed-in planner uses Inter. The fonts ship with the app.

The hero measures the heading so the last frame matches its size and position after resizing. CSS moves the shadow and flare across a [pre-rendered corona](../src/app/%28public%29/corona.webp). The app bundles that file directly. To regenerate it after changing the [renderer](../scripts/render-corona.mjs), run these commands from the repository root after `npm ci`.

```sh
npx playwright install chromium
node scripts/render-corona.mjs
```

Review the generated WebP at phone and desktop sizes before committing it. Regeneration is independent of the production build.
