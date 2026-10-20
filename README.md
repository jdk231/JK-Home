# Hearth · Your family, in sync

A self-hosted family calendar inspired by the shared wall-calendar experience. Cream, forest green, color-coded calendars, and a landscape layout for a Fire HD 10. Runs in one Docker container with SQLite storage on your own server. No subscription or cloud service is required by Hearth.

## What works

- Week, month, and 14-day schedule views; calendar filters; home time zone; Sunday/Monday week start; 12/24-hour clock.
- Apple iCloud and Google subscription links, automatically refreshed on the server every 15 minutes. A manual refresh button is also available. Browsers check for changes every minute and when returning from sleep.
- One-time `.ics` file import, including recurring events, exclusions, recurrence overrides, all-day and multi-day events, and daylight-saving transitions.
- Local calendars and event creation, editing, deletion, daily/weekly/monthly repetition, and `.ics` export. Editing or deleting a recurring local event affects the whole series.
- Shared tasks with calendar assignments and a shared shopping list.
- Fullscreen button, optional shared password, persistent SQLite storage, and preservation of the last saved feed when an upstream refresh fails.
- An explicitly labeled sample preview at `/?demo=1`. Sample events are never saved into your calendars.

**Calendar subscriptions and imported files are read-only in Hearth.** Change subscribed events in Apple or Google; they appear after a refresh. Files are snapshots and do not auto-update. Google OAuth, private iCloud CalDAV access, two-way account sync, invitations, reminders, and per-user permissions are not implemented. Monthly local events repeat on the same date number; dates missing from a month are skipped.

## Run on Unraid

For GitHub-hosted source and a ready-to-pull Docker image, follow the [GitHub deployment guide](docs/github-deployment.md). The included Actions workflow tests the application and builds, smoke-tests, and publishes the container to GitHub Container Registry. The image-based deployment uses `compose.ghcr.yaml`; the original `compose.yaml` below builds from local source.

Docker Compose must be available on the server (for example through the Compose Manager plugin). Run these commands in the Unraid terminal after copying this project into `/mnt/user/appdata/hearth-source`:

```sh
cd /mnt/user/appdata/hearth-source
cp .env.example .env
# Edit .env for your time zone, optional password, or a different port.
docker compose up -d --build
```

Open `http://YOUR-UNRAID-IP:3080` on a computer or the tablet. The default host port is **3080**; the container port is **3000**. Persistent data lives in `/mnt/user/appdata/hearth-calendar`. Keep the source folder and data folder separate. This local-source method builds the image on the server; the GitHub method builds and publishes it using Actions.

On first start, the entrypoint makes `/data` and Hearth's SQLite files writable by PUID/PGID (default Unraid `99:100`) and then runs the application as that user. The Docker engine is the only required service. No separate database is needed.

If you prefer the Unraid Docker UI, build the image first from the project directory:

```sh
docker build -t hearth-calendar:local .
```

Add a container using repository `hearth-calendar:local`, bridge networking, host port `3080` mapped to container TCP port `3000`, and host path `/mnt/user/appdata/hearth-calendar` mapped read/write to `/data`. Add variables `TZ=America/Chicago`, `PUID=99`, `PGID=100`, and optionally `APP_PASSWORD`. Set its WebUI URL to `http://[IP]:[PORT:3000]/`. Leave Privileged disabled and set a restart policy of `unless-stopped`.

Useful commands:

```sh
docker compose logs --tail=100 hearth
docker compose ps
docker compose down
# Rebuild after updating the source:
docker compose up -d --build
```

The health endpoint is `/api/health`. Host port conflicts can be resolved with `HEARTH_PORT` in `.env`. Set your home time zone in Hearth's Settings; after the database has been initialized, this setting takes precedence over the initial `TZ` environment variable.

## Connect Google Calendar

1. In a desktop browser, open Google Calendar → Settings.
2. Under **Settings for my calendars**, select a calendar → **Integrate calendar**.
3. Copy its **Secret address in iCal format**.
4. In Hearth select **Connect a calendar → Google**, paste the link, give it a name and color, and save.
5. Repeat for additional calendars or household members.

Treat the secret link like a password. Some managed work/school accounts do not provide one. See [Google's calendar subscription instructions](https://support.google.com/calendar/answer/37648).

## Connect Apple Calendar

For an iCloud calendar: on iPhone open Calendar → Calendars → ⓘ next to the calendar → enable **Public Calendar** → **Share Link** → copy the `webcal://` link. In Hearth choose **Apple**, paste the link, choose its name/color, and save. Only an owner can publish a calendar.

**Anyone who obtains an iCloud public link can read that calendar.** If you do not want to publish the calendar, export it as an `.ics` file from Calendar on a Mac and use Hearth's **.ics file** option instead. That is a one-time snapshot. Private iCloud account login is not supported. An Apple Calendar account backed by Google should use the Google calendar link instead. See [Apple's sharing instructions](https://support.apple.com/guide/iphone/iph7613c4fb/ios).

Subscription requests run on your server, avoiding browser CORS restrictions. HTTPS and `webcal://` links are supported; `webcal://` is converted to HTTPS. Private/LAN destinations and nonstandard ports are blocked. Files are limited to 5 MB; there is a maximum of 32 calendars.

## Fire tablet setup

The T76N2B corresponds to the Fire HD 10 (2021) family. [Amazon's specifications](https://www.developer.amazon.com/docs/device-specs/ft-device-specifications-firehd-models.html) list a 1920 × 1200, 16:10 display. Browser scaling means the usable CSS viewport may be closer to 1280 × 800; browser controls can reduce its height further. Hearth adapts to the actual viewport.

1. Mount in **landscape**, connect to home Wi-Fi, and open the Unraid URL in an updated Silk browser.
2. Choose **Week** for everyday use; **Schedule** offers larger rows when viewing from farther away. Month is a compact overview and can scroll vertically. Busy days in Week scroll independently.
3. Tap the fullscreen icon. Support varies by browser. For a permanent display, use a compatible kiosk browser and configure its start URL, landscape orientation, and keep-screen-on settings there.
4. If `APP_PASSWORD` is set, sign in once on the tablet. Sessions last 30 days and reset when the server restarts. A session expiry prompts for the password again.
5. Set your household name, time zone, week start, clock style, and default view under Settings.

Screen Wake Lock is attempted when supported after entering fullscreen, but it typically requires HTTPS. A plain-HTTP LAN page cannot reliably prevent Fire OS sleep. Configure screen timeout or kiosk keep-awake on the device. The app itself does not control Fire OS brightness, lock screen, orientation lock, or reboot startup. Fonts and assets are served locally; no remote fonts or analytics are used.

This app has been checked in desktop browser landscape viewports. Final Silk/kiosk behavior must be checked on your actual Fire tablet.

The production frontend build and test suite pass, a live Google public subscription was imported through the interface, and `docker compose config --quiet` validates. The local Docker engine did not respond during development, so the container image has not been built or run here. Verify the build and health status on your Unraid server using the commands above.

## Privacy and backups

The default is access by anyone on your trusted home network. Set `APP_PASSWORD` for a shared access gate. Use a VPN or an HTTPS reverse proxy with appropriate authentication for access away from home; do not port-forward the unauthenticated app directly to the internet. A same-host HTTPS reverse proxy can forward requests to port 3000. It must preserve the incoming Host header for the app's request-origin checks.

Subscription URLs and event data are stored in the SQLite database on your Unraid volume. URLs stay on the server and are omitted from browser state responses. Protect the appdata folder and backups because subscription links contain access secrets. The calendar export contains local events only; it does not replace a full backup.

For a complete backup, stop the container, copy the whole data directory to your backup destination, then start the container again. Stopping first ensures SQLite's database and WAL files form a consistent snapshot. Restore with the container stopped and keep the same `/data` mapping. Removing a calendar or event in Hearth deletes its local stored data; restoring a backup is the recovery path. A subscription deletion does not delete anything at Google or Apple.

## Local development and verification

Requires **Node.js 24+** (uses built-in SQLite):

```sh
npm ci
npm run dev
# UI: http://localhost:5173, proxied API: http://localhost:3001
npm test
npm run build
npm start
# Production UI + API: http://localhost:3000
```

The API integration tests use temporary databases and a loopback server. They verify persistence, authorization, request-origin checks, imported/read-only calendars, cached feeds after sync failure, tasks, and local export. Calendar tests cover recurrence across DST, exclusions, overrides, all-day ranges, and URL restrictions. Live account connections require your own subscription links.

The `data/` development directory, `.env`, build output, and dependencies are excluded from Git. Do not commit feed links, database files, or household data.
