# Study Planner changes

[Product tour](README.md) · [Screenshots](UI_REPORT.md) · [Deployment](DEPLOYMENT.md)

## 30 December 2026

This summary covers the application through commit `2d6cfea`. The package version remains `0.1.0`.

### Public site and accounts

- Study Planner is the name shown in the site, workspace, browser titles, link previews, printed schedules and recovery-code downloads.
- The [eclipse](docs/previews/eclipse.jpg) opens into the homepage. Refresh starts at the top. Direct links to sections such as `/#demo` still open the requested section.
- The public site follows the device’s reduced-motion setting. There is no separate animation switch. You can skip the intro and still use the interactive demo.
- Login, registration, recovery and sign-out share the public design. A [signed-out message](docs/previews/signed-out.jpg) confirms when you leave the workspace using **Log out**.

### Planner

- Open [account settings](README.md#profile-and-settings) from the sidebar profile or phone navigation. The expanded sidebar shows your initials, display name, username and settings gear.
- Calendar and demo date headers have been refreshed. Each new account still starts empty.
- The first workspace request now batches all five collections into a session snapshot. Larger collections load additional pages as needed. See [login performance](REPORT.md#login-performance) for the measurements and their limits.

### Existing installations

The branding and interface changes preserve the schema version, database role and environment variable names. Follow [Deploy a code change](DEPLOYMENT.md#deploy-a-code-change) for a configured installation. Use the [verification record](REPORT.md#verification-record) to distinguish local checks from production checks.
