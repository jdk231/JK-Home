# Calendar App

A self-hosted family calendar with a cream and forest-green interface, designed for a Fire HD 10 in landscape or portrait. Combine Apple and Google calendars, create local events, and share tasks and a shopping list. Your data is stored on your own server.

## Install on Unraid

**[Start here: Unraid setup guide](docs/unraid.md)** — exact instructions for this repository and its published image, with both the standard Unraid Docker interface and Compose options.

| Setting | Value |
| --- | --- |
| GitHub repository | [jdk231/CalendarApp](https://github.com/jdk231/CalendarApp) |
| Docker image | `ghcr.io/jdk231/calendarapp:latest` |
| Container name | `calendar-app` |
| Host port → container port | `3080` → `3000` TCP |
| Host data folder → container folder | `/mnt/user/appdata/calendar-app` → `/data` read/write |
| Time zone | `America/Chicago` |
| User / group | `PUID=99`, `PGID=100` |
| Required home password | `APP_PASSWORD`, unique and at least 12 characters |

The image requires GHCR access unless you make the package public. The guide explains both choices. The source repository can stay private. You do not need to copy the application source to Unraid or install Node.js there.

`compose.yaml` now pulls the published image by default. `compose.ghcr.yaml` is an equivalent compatibility filename. To build from source instead, use `docker compose -f compose.build.yaml up -d --build`.

## Features

- Hourly Day and Week views, Month, and a 14-day Schedule. Timed events follow the hour grid, overlapping events appear side by side, and all-day events have a separate row. A line marks the current home time.
- A compact toolbar and collapsible navigation menu. The collapsed menu keeps Calendar, Tasks, and Shopping list icons available. Portrait orientation automatically shows Day view; returning to landscape restores the selected landscape view.
- Calendar colors and filters, home time zone, Sunday/Monday week start, and a 12/24-hour clock. Day is also available as the default view in Settings.
- Apple iCloud and Google subscription links, refreshed on the server every 15 minutes. Browsers check for changes every minute and when returning from sleep. Failed refreshes retain the last saved events.
- One-time `.ics` imports, recurring events, exclusions, moved occurrences, all-day and multi-day events, and daylight-saving handling.
- Local event creation, editing, deletion, daily/weekly/monthly repetition, and `.ics` export. Editing or deleting a recurring local event affects the whole series. Monthly repetitions skip months without that date number.
- Shared tasks, shopping list, fullscreen button, required shared password, and persistent SQLite storage.
- A labeled sample preview at `/?demo=1`; sample plans are not saved into your calendars.

**Imported calendars are read-only.** Edit subscription events in their original Apple/Google calendar and refresh. An imported file is a snapshot. Google OAuth, private iCloud CalDAV login, two-way account sync, invitations, reminders, and per-user permissions are not implemented.

## Connect Google Calendar

In Google Calendar on a computer, open Settings → your calendar → Integrate calendar. Copy the **Secret address in iCal format**. In Calendar App choose **Connect a calendar → Google**, paste it, and choose a name and color. Repeat for additional calendars.

Keep that link secret. Some managed work/school accounts do not provide one. [Google's instructions](https://support.google.com/calendar/answer/37648).

## Connect Apple Calendar

For an iCloud calendar, open Calendar on your iPhone → Calendars → ⓘ beside the calendar → enable **Public Calendar** → Share Link. Copy the `webcal://` link and add it under **Connect a calendar → Apple**.

Anyone with an iCloud public link can read that calendar. To avoid publishing a calendar, export an `.ics` file from Calendar on a Mac and use **.ics file** in Calendar App; this is a one-time snapshot. An Apple Calendar account backed by Google should use the Google link instead. [Apple's instructions](https://support.apple.com/guide/iphone/iph7613c4fb/ios).

Subscriptions are downloaded by the server. HTTPS and `webcal://` URLs are supported; the latter are converted to HTTPS. Private/LAN destinations and nonstandard ports are blocked. Calendar files are limited to 5 MB, with up to 32 calendars.

## Tablet, storage, and updates

See the [Unraid guide](docs/unraid.md) for the landscape Fire tablet setup, screen timeout, health checks, updates, backups, and troubleshooting. Existing installations should retain their current host data folder. An older database in that folder is automatically copied to the renamed `calendar-app.sqlite` database, with the original retained as a recovery copy.

Calendar App has no required cloud subscription. The server must be online to receive subscription updates. Fonts and assets are served locally; there are no remote fonts or analytics. The required home password is shared by all users, who can view and edit data. Keep the default HTTP service on your trusted LAN. Use a VPN or secured HTTPS proxy for remote access; configure `COOKIE_SECURE=true` when using HTTPS. See [security and publication notes](SECURITY.md).

## Development and publishing

Requires Node.js 24+. Copy `.env.example` to `.env` and set a unique `APP_PASSWORD` of at least 12 characters before starting. `npm run dev` and `npm start` load that private file automatically; existing shell environment values take precedence.

```sh
npm ci
npm run dev
# Frontend: http://localhost:5173, API: http://localhost:3001
npm test
npm run build
npm start
# Production frontend and API: http://localhost:3000
```

The [publishing guide](docs/github-deployment.md) describes the existing GitHub connection and updates. Pushes to `main` check dependencies, run the tests, build and smoke-test a Linux AMD64 container, then publish `ghcr.io/jdk231/calendarapp:latest`. [View builds](https://github.com/jdk231/CalendarApp/actions).

Tests cover calendar recurrence and time zones, imports, authentication and origin checks, persistence, cached feeds after sync failures, exports, tasks, and upgrades from the old database. `.env`, data files, dependencies, build output, and local artifacts are excluded from Git.
