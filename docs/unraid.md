# Set up Calendar App on Unraid

This guide uses your actual project: [jdk231/CalendarApp](https://github.com/jdk231/CalendarApp), with image **`ghcr.io/jdk231/calendarapp:latest`**. Install that image directly; the server does not need the application's source code.

Start with step 1. Then choose **either** the standard Unraid Docker screen (step 2A) **or** Compose (step 2B). Both run the same application. The standard Docker screen requires no Compose plugin.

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
| Variable, optional | Home password | `APP_PASSWORD` | A shared password you choose, or omit for trusted LAN access |

Apply/Create the container, wait for the image to download, and return to the Docker tab. Turn **Auto-Start** on for `calendar-app`. [Unraid's container settings reference](https://docs.unraid.net/unraid-os/using-unraid-to/run-docker-containers/managing-and-customizing-containers/).

Continue at step 3. If you use this method, you do not need the Compose installation below.

## 2B. Install with Docker Compose

Use this option if Docker Compose or a Compose management plugin is already available on your Unraid server. If `docker compose version` reports that Compose is unavailable, use step 2A or install a maintained Compose plugin from Unraid Apps. [Compose Manager project](https://github.com/mstrhakr/compose_plugin).

### Compose Manager interface

Create a stack named **calendar-app**. In its Compose/YAML editor, paste the following. These defaults do not require a separate `.env` file:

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
      # Optional: uncomment and choose a shared home password.
      # APP_PASSWORD: "choose-a-home-password"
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

Save it, then use the plugin's pull/start controls to start the stack. Button labels vary between plugin versions. If you kept the image private, complete the registry login in step 1 before pulling it.

### Terminal instead of a Compose editor

In the Unraid terminal:

```sh
mkdir -p /mnt/user/appdata/calendar-app-compose
cd /mnt/user/appdata/calendar-app-compose
nano compose.yaml
```

Paste the YAML above. In nano, press **Ctrl+O**, Enter, then **Ctrl+X** to save and exit. Then run:

```sh
docker compose pull
docker compose up -d
docker compose ps
```

The source repository is private, so anonymous `curl` downloads of its raw files will not work. Pasting the small Compose configuration avoids needing a Git checkout or source-repository token on Unraid.

## 3. Open Calendar App

On your computer or tablet, open:

```text
http://YOUR-UNRAID-IP:3080
```

Replace `YOUR-UNRAID-IP` with the address you use to open your Unraid server. For example, if its address is `192.168.1.20`, open `http://192.168.1.20:3080`. If you changed the **host** port, use that number instead. The container port remains `3000`.

If you set `APP_PASSWORD`, enter that home password. Then:

1. Open **Settings** and set your household name and home time zone.
2. Choose your preferred default calendar view, week start, and clock style.
3. Select **Connect a calendar** to add Apple, Google, or an `.ics` file. [Calendar connection instructions](../README.md#connect-google-calendar).
4. Try creating one local event. Reload the page to confirm that it is saved.

The defaults are port `3080`, time zone `America/Chicago`, and storage folder `/mnt/user/appdata/calendar-app`. `TZ` initializes the home time zone on first startup; after that, change the time zone inside the app's Settings.

## 4. Set up your Fire tablet

Use your Fire HD 10 (T76N2B) in **landscape**, connect it to the same home Wi-Fi, and open the Unraid URL in an updated Silk browser. Start with Week view; Schedule uses wider rows for reading from farther away. Month is a compact overview.

Tap the app's fullscreen button if supported. For a permanent wall display, configure a compatible kiosk browser's start URL, landscape mode, and keep-screen-on option. Browser wake-lock support usually requires HTTPS, so the plain-HTTP home-network URL cannot reliably prevent Fire OS from sleeping. Configure screen timeout or kiosk keep-awake on the tablet itself.

The app adapts to the browser's usable viewport, including display scaling and browser controls. Final screen-sleep, startup, and Silk behavior should be checked on the actual tablet.

## Update Calendar App

After a new [GitHub Actions build](https://github.com/jdk231/CalendarApp/actions) finishes successfully:

- **Unraid Docker screen:** use its check-for-updates/update action for `calendar-app`.
- **Compose Manager:** pull the new image and recreate/start the stack using its update controls.
- **Compose terminal:** from the directory containing `compose.yaml`, run:

```sh
docker compose pull
docker compose up -d
```

Do not run `--build` for a normal installation; GitHub has already built the image. Data persists in the mapped `/data` folder when the container is replaced.

## Back up or upgrade an existing installation

Stop the container and back up the **whole host data folder**, then start it again. Stopping first ensures the SQLite database and its WAL files form a consistent backup. Local `.ics` export contains local events only and is not a full backup.

If you already used an earlier version, keep the same host folder mapped to `/data` even if its name differs from the new default. The app automatically copies an old-format database in that folder to `calendar-app.sqlite`, including pending WAL changes, and retains the original as a recovery copy. Changing the host mapping to an empty folder starts a new calendar instead of moving existing data.

When switching an existing installation to the new `calendar-app` container name, stop the old container first so both versions do not use the same host port or write the same data simultaneously. Restore a backup with the container stopped.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `unauthorized`, `denied`, or `failed to authorize` during pull | Complete step 1. Image access is controlled by the **calendarapp package** visibility or your GHCR login. |
| `manifest unknown` | Use `ghcr.io/jdk231/calendarapp:latest` exactly and check that the latest Actions run finished successfully. |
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

## Optional Compose overrides

The repository's `compose.yaml` supports these `.env` values:

```dotenv
CALENDAR_APP_IMAGE=ghcr.io/jdk231/calendarapp:latest
CALENDAR_APP_PORT=3080
CALENDAR_APP_DATA_DIR=/mnt/user/appdata/calendar-app
TZ=America/Chicago
PUID=99
PGID=100
APP_PASSWORD=
```

The pasted YAML in step 2B uses direct values for a simple first install. Edit those values in the YAML, or use the repository's `compose.yaml` if you prefer `.env` overrides. Keep private passwords out of Git.
