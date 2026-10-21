# Set up Calendar App on Unraid

This guide uses your actual project: [jdk231/CalendarApp](https://github.com/jdk231/CalendarApp), with image **`ghcr.io/jdk231/calendarapp:latest`**. Install that image directly; the server does not need the application's source code.

Start with step 1. Then choose **either** the standard Unraid Docker screen (step 2A) **or** Compose (step 2B). Both run the same application. The standard Docker screen requires no Compose plugin.

**A home password is required.** Choose a unique password of at least 12 characters. Everyone with it can view and change the calendar, tasks, and lists. If upgrading an older installation, add `APP_PASSWORD` before pulling/recreating the container; the app now refuses to start with an empty or short password.

## 1. Allow Unraid to download the image

The image currently requires GitHub authentication. Choose one of these access methods before installing it.

### Public image: simplest for a home-server install

1. While signed into GitHub, open [the calendarapp package](https://github.com/users/jdk231/packages/container/package/calendarapp).
2. Open **Package settings**.
3. Find **Change package visibility** and select **Public**, completing GitHub's confirmation.

This lets anyone download the application image. It does not include your server's calendar database or settings, and the source repository can remain private. Package visibility and repository visibility are separate. [GitHub's package access documentation](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

### Private image: use a registry login

If you want to keep the image private, create a GitHub personal access token **(classic)** with `read:packages` permission using [GitHub token settings](https://github.com/settings/tokens). Then open the **Unraid terminal** and run:

```sh
docker login ghcr.io -u jdk231
```

At the password prompt, paste the token. It is not your GitHub account password. Keep the token out of the Compose file and out of this repository. Run the login as the same Unraid user that will pull the container.

## 2A. Install through Unraid's Docker screen

Open the Unraid web interface → **Docker → Add Container**. Start with an empty template and enter:

| Field | Value |
| --- | --- |
| Name | `calendar-app` |
| Repository | `ghcr.io/jdk231/calendarapp:latest` |
| Network Type | `Bridge` |
| Privileged | `Off` |
| WebUI (Advanced View) | `http://[IP]:[PORT:3000]/` |

Use **Add another Path, Port, Variable, Label or Device** to add these mappings. Set the container side exactly as shown:

| Type | Name | Container path / port / variable key | Host path / port / value |
| --- | --- | --- | --- |
| Port | Web interface | `3000` (TCP) | `3080` |
| Path | App data | `/data` | `/mnt/user/appdata/calendar-app` (Read/Write) |
| Variable | Time zone | `TZ` | `America/Chicago` |
| Variable | User ID | `PUID` | `99` |
| Variable | Group ID | `PGID` | `100` |
| Variable, required | Home password | `APP_PASSWORD` | Your unique password of at least 12 characters |

Apply/Create the container, wait for the image to download, and return to the Docker tab. Turn **Auto-Start** on for `calendar-app`. [Unraid's container settings reference](https://docs.unraid.net/unraid-os/using-unraid-to/run-docker-containers/managing-and-customizing-containers/).

Continue at step 3. If you use this method, you do not need the Compose installation below.

## 2B. Install with Docker Compose

Use this option if Docker Compose or a Compose management plugin is already available on your Unraid server. If `docker compose version` reports that Compose is unavailable, use step 2A or install a maintained Compose plugin from Unraid Apps. [Compose Manager project](https://github.com/mstrhakr/compose_plugin).

### Compose Manager interface

Create a stack named **calendar-app**. In its Compose/YAML editor, paste the following. Then create the private environment file described just below it; Compose reads the password from that file.

```yaml
services:
  calendar-app:
    image: ghcr.io/jdk231/calendarapp:latest
    container_name: calendar-app
    init: true
    restart: unless-stopped
    ports:
      - "3080:3000"
    environment:
      TZ: America/Chicago
      PUID: "99"
      PGID: "100"
      APP_PASSWORD: ${APP_PASSWORD:?Set APP_PASSWORD in the private .env file (at least 12 characters)}
      COOKIE_SECURE: ${COOKIE_SECURE:-false}
    volumes:
      - /mnt/user/appdata/calendar-app:/data
    stop_grace_period: 15s
    labels:
      net.unraid.docker.managed: composeman
      net.unraid.docker.webui: "http://[IP]:[PORT:3000]/"
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
```

In the stack's **.env / environment-file editor**, add `APP_PASSWORD='your chosen password'`, replacing the text inside the single quotes with your own unique password of at least 12 characters. The example is an instruction, not a password to reuse. Use single quotes to preserve `$`, `#`, and spaces; a generated hexadecimal password avoids quoting issues. Save both files, then use the plugin's pull/start controls to start the stack. Button labels vary between plugin versions. If you kept the image private, complete the registry login in step 1 before pulling it.

If the plugin does not provide a `.env` editor, create `.env` beside the stack's Compose file using the terminal instructions below. Keep that file on Unraid and out of GitHub.

### Terminal instead of a Compose editor

In the Unraid terminal:

```sh
mkdir -p /mnt/user/appdata/calendar-app-compose
cd /mnt/user/appdata/calendar-app-compose
nano compose.yaml
```

Paste the YAML above. In nano, press **Ctrl+O**, Enter, then **Ctrl+X** to save and exit. Next generate a random home password and save it privately:

```sh
[ -e .env ] || (umask 077; set -C; printf "APP_PASSWORD='%s'\n" "$(openssl rand -hex 24)" > .env)
chmod 600 .env
nano .env
```

The command creates `.env` only if it does not already exist. For an existing file, use the editor to add or update `APP_PASSWORD` with your own unique password of at least 12 characters. Save the password in your password manager so you can enter it on the tablet. Close nano, then run:

```sh
docker compose pull
docker compose up -d
docker compose ps
```

Pasting the Compose configuration works with a private or public source repository and avoids needing a Git checkout or source-repository token on Unraid.

## 3. Open Calendar App

On your computer or tablet, open:

```text
http://YOUR-UNRAID-IP:3080
```

Replace `YOUR-UNRAID-IP` with the address you use to open your Unraid server. For example, if its address is `192.168.1.20`, open `http://192.168.1.20:3080`. If you changed the **host** port, use that number instead. The container port remains `3000`.

Enter the home password you set as `APP_PASSWORD`. This is separate from any GHCR token used to download the image. Then:

1. Open **Settings** and set your household name and home time zone.
2. Choose your preferred default calendar view, week start, and clock style.
3. Select **Connect a calendar** to add Apple, Google, or an `.ics` file. [Calendar connection instructions](../README.md#connect-google-calendar).
4. Try creating one local event. Reload the page to confirm that it is saved.

The defaults are port `3080`, time zone `America/Chicago`, and storage folder `/mnt/user/appdata/calendar-app`. `TZ` initializes the home time zone on first startup; after that, change the time zone inside the app's Settings.

## 4. Set up your Fire tablet

Use your Fire HD 10 (T76N2B), connect it to the same home Wi-Fi, and open the Unraid URL in an updated Silk browser.

- **Landscape:** choose Day, Week, Month, or Schedule in the compact top toolbar. Day and Week use a scrollable 24-hour grid, with all-day events above it and a line showing the current home time. Overlapping events display side by side. Tap an empty hour to create an event at that time; tap a day heading to open that day.
- **Portrait:** rotating the tablet automatically switches the calendar to a single Day view. Use Previous, Today, and Next to navigate. Rotating back restores your selected landscape view. Browser fullscreen still requires tapping the fullscreen button.
- **Menu:** the top-left menu button opens calendar filters, connections, and Settings. Close it to keep a narrow rail with Calendar, Tasks, and Shopping list icons. The calendar uses the remaining screen area. Day can be chosen as the default landscape view in Settings.
- **After updating:** refresh the tablet browser to load the new layout. Existing calendars, events, tasks, and lists stay in the same data folder.

Tap the app's fullscreen button if supported. For a permanent wall display, configure a compatible kiosk browser's start URL, preferred orientation, and keep-screen-on option. Browser wake-lock support usually requires HTTPS, so the plain-HTTP home-network URL cannot reliably prevent Fire OS from sleeping. Configure screen timeout or kiosk keep-awake on the tablet itself.

The app adapts to the browser's usable viewport, including display scaling and browser controls. Final screen-sleep, startup, and Silk behavior should be checked on the actual tablet.

## Network access and HTTPS

Keep port `3080` on your trusted home network. **Do not forward it through your router or enable public tunnel access to the plain-HTTP app.** HTTP does not encrypt the home password or calendar traffic. For access away from home, use a VPN into your home network, or a properly secured HTTPS reverse proxy with a valid certificate.

For an HTTPS reverse proxy, preserve the original `Host` header, point its upstream at the calendar container's port `3000` (or Unraid host port `3080`), and restrict direct access to the upstream. Add environment variable `COOKIE_SECURE=true` to the container, or add it to the Compose `.env` file. Recreate the container and always open the **HTTPS** URL, including on the tablet. This makes the login cookie HTTPS-only without trusting client-supplied proxy headers. Leave it `false` when using the LAN's HTTP URL; a Secure cookie will not work there.

The home password protects the app, but does not provide separate users or administrator permissions. Unraid administrators and anyone with access to its appdata/backups can read the database, saved calendar links, and container configuration. Keep those locations private. [Security and publication notes](../SECURITY.md).

## Update Calendar App

Before the first update from a version with optional passwords, configure `APP_PASSWORD` with at least 12 characters in your container template or private Compose `.env` file. Back up the data folder as described below.

After a new [GitHub Actions build](https://github.com/jdk231/CalendarApp/actions) finishes successfully:

- **Unraid Docker screen:** use its check-for-updates/update action for `calendar-app`.
- **Compose Manager:** pull the new image and recreate/start the stack using its update controls.
- **Compose terminal:** from the directory containing `compose.yaml`, run:

```sh
docker compose pull
docker compose up -d
```

Do not run `--build` for a normal installation; GitHub has already built the image. Data persists in the mapped `/data` folder when the container is replaced.

To change a forgotten home password, edit `APP_PASSWORD` in the Unraid template or `.env`, then recreate the container. A restart/recreation clears existing login sessions, so every browser signs in again. A password change does not erase calendar data.

## Back up or upgrade an existing installation

Stop the container and back up the **whole host data folder**, then start it again. Stopping first ensures the SQLite database and its WAL files form a consistent backup. Local `.ics` export contains local events only and is not a full backup.

If you already used an earlier version, keep the same host folder mapped to `/data` even if its name differs from the new default. The app automatically copies an old-format database in that folder to `calendar-app.sqlite`, including pending WAL changes, and retains the original as a recovery copy. Changing the host mapping to an empty folder starts a new calendar instead of moving existing data.

When switching an existing installation to the new `calendar-app` container name, stop the old container first so both versions do not use the same host port or write the same data simultaneously. Restore a backup with the container stopped.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `unauthorized`, `denied`, or `failed to authorize` during pull | Complete step 1. Image access is controlled by the **calendarapp package** visibility or your GHCR login. |
| `manifest unknown` | Use `ghcr.io/jdk231/calendarapp:latest` exactly and check that the latest Actions run finished successfully. |
| Compose says `Set APP_PASSWORD`, or startup says `Set APP_PASSWORD` | Set a unique password of at least 12 characters in the private `.env` beside Compose, or in the Unraid container's `APP_PASSWORD` variable; recreate the container. |
| Login succeeds but returns to the password screen | If `COOKIE_SECURE=true`, use the HTTPS URL. For a LAN HTTP installation, set it to `false` and recreate the container. |
| Port `3080` is already allocated | Change only the host port, e.g. `3081:3000`, then open port `3081` in the browser. |
| Page will not open | Confirm the container is running, use the server's LAN IP, and check the TCP port mapping. |
| Startup reports a database permission error | Map `/data` Read/Write; use `PUID=99`, `PGID=100` for the normal Unraid appdata share, or IDs matching your custom folder owner. |
| The updated name does not appear | Pull/recreate the container after the successful build, then refresh the browser page. |
| Existing events disappeared after changing the container | Check that `/data` still maps to the original host data folder. |

To see logs in the Unraid terminal:

```sh
docker logs --tail=100 calendar-app
```

To check the app's health locally on the server:

```sh
curl -f http://127.0.0.1:3080/api/health
```

A healthy response is `{"status":"ok"}`. This endpoint does not require the home password. Use your chosen host port if it differs from `3080`.

## Repository Compose configuration

The repository's `compose.yaml` supports these `.env` values. `APP_PASSWORD` is required; the rest have defaults:

```dotenv
CALENDAR_APP_IMAGE=ghcr.io/jdk231/calendarapp:latest
CALENDAR_APP_PORT=3080
CALENDAR_APP_DATA_DIR=/mnt/user/appdata/calendar-app
TZ=America/Chicago
PUID=99
PGID=100
APP_PASSWORD=
COOKIE_SECURE=false
```

Fill in `APP_PASSWORD` before starting; there is no shipped password. The pasted YAML in step 2B reads `APP_PASSWORD` and `COOKIE_SECURE` from `.env` and uses direct values for the other settings. Edit those values in the YAML, or use the repository's `compose.yaml` for the full set of overrides. Never upload `.env`, the appdata folder, backups, calendar feed links, or GHCR tokens to GitHub. Making the source or image public does not make server data public by itself.
