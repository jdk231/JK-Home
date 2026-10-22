# J&K Home on Unraid

Use a new stack named **jk-home**, port **3081**, and `/mnt/user/appdata/jk-home`. Keep Calendar App and Meal Plan App installed while trying this version. Never mount their live data directories into both containers.

If you already tried the initial Home Planner build, stop its container and keep its data folder. Set `APPDATA_DIR` to that existing folder when starting J&K Home; do not run both against the same folder. Existing Home Planner meal backups are also accepted.

## 1. Get the project

The repository and image are private. For GitHub cloning, use your existing authenticated Git setup or an SSH key. Do not put a token in a command URL, Compose file, or repository.

```bash
mkdir -p /mnt/user/appdata/jk-home-project
git clone https://github.com/jdk231/JK-Home.git /mnt/user/appdata/jk-home-project
cd /mnt/user/appdata/jk-home-project
cp .env.example .env
```

For a private image, sign in to GHCR interactively with your GitHub username and a classic token with `read:packages` when prompted for the password:

```bash
docker login ghcr.io -u jdk231
```

## 2. Configure the stack

Edit `.env` on the server. Change **both** IP addresses to your Unraid LAN address:

```dotenv
LAN_BIND_IP=192.168.1.100
APP_PORT=3081
APP_ORIGIN=http://192.168.1.100:3081
ALLOW_INSECURE_HTTP=true
APPDATA_DIR=/mnt/user/appdata/jk-home
TZ=America/Chicago
JK_HOME_IMAGE=ghcr.io/jdk231/jk-home:latest
```

Create a fresh writable data directory. Container user 99/group 100 matches the usual Unraid nobody/users account:

```bash
mkdir -p /mnt/user/appdata/jk-home
chown 99:100 /mnt/user/appdata/jk-home
chmod 700 /mnt/user/appdata/jk-home
```

LAN HTTP is an explicit convenience setting: passwords and household data are not encrypted in transit. Use only on a trusted home network. Do not port-forward 3081. For remote access, use a private VPN or HTTPS reverse proxy. For HTTPS set `APP_ORIGIN=https://your-exact-hostname` and `ALLOW_INSECURE_HTTP=false`; the proxy forwards to port 3081. The configured origin must match the address you use in the browser. HTTPS also enables install/offline-shell and camera features.

## 3. Optional: copy existing data BEFORE first launch

For a fresh start, skip this section and add calendars/restore a meal JSON backup later. For a full migration, first make backups of both original appdata folders. Stop both original containers so their SQLite files are consistent. Stop J&K Home too if it has been started.

Copy the following into the **new, empty** `/mnt/user/appdata/jk-home` folder using Unraid's file manager. The examples are filenames, not paths to assume on your server:

| Original app | Files to copy | Result |
| --- | --- | --- |
| Calendar App | `calendar-app.sqlite` plus matching `-wal`/`-shm` files if present | Calendars, private subscription links, events, tasks and old shopping records |
| Meal Plan App | `kitchen.sqlite` plus matching `-wal`/`-shm` files if present, usually inside its `kitchen/` data mount | Household accounts, recipes, plans, pantry, prices, shopping and budgets |

Do not overwrite an existing J&K Home database. Copying is a one-time snapshot. The originals can be restarted afterward and keep their own data. Set ownership of the copied files to 99:100 and permissions to owner read/write. Keep these files and backups private: calendar sharing URLs grant access to calendar contents.

If you copy `kitchen.sqlite`, sign in with your existing Meal Plan username and password. Calendar App's old shared password is replaced by household accounts. Without a kitchen database, use the first-launch setup code. On first launch, unchecked old Calendar shopping items are added to the current week's shared shopping list; completed items remain in the preserved source database. Item names over 160 characters are shortened, with the full original text retained in their imported record.

An alternative to copying kitchen.sqlite is **Household settings → Restore meal backup**, which accepts J&K Home, Meal Plan App and legacy NeatEat JSON exports. This restores meal records; it does not import accounts, calendars or tasks.

## 4. Start

In the Unraid terminal, inside the project folder:

```bash
docker compose pull
docker compose up -d
docker compose logs --tail=40 jk-home
```

Or create a Compose Manager stack with the repository's `compose.yaml` and your private `.env`. If using the GitHub source path above, run Compose from that directory. Wait for the GitHub image build to complete before pulling a new release.

Open `http://YOUR_UNRAID_IP:3081`. On a fresh database, enter the **FIRST-TIME SETUP CODE** from the container log, then create the owner account with a unique password of at least 12 characters. Household settings lets the owner add your fiancee's account; both accounts share the same calendar and kitchen.

If GHCR is unavailable, build locally:

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

## 5. Tablet and calendars

Open the same address in Silk on the Fire HD 10 T76N2B. Landscape starts with the saved calendar view; portrait automatically uses a full-height day view. Use the menu button to expand/collapse navigation and the fullscreen button when supported by the browser. The icon rail remains available for meals, recipes, tasks, shopping, pantry and budget.

Connect Google with its private iCal subscription URL. For Apple, enable sharing for the exact iCloud calendar containing the events and paste its `webcal://` link. The app converts it to HTTPS. Keep these links out of GitHub and screenshots. Imported calendars refresh about every 15 minutes and have a manual refresh button. They are read-only; edit provider events in Google/Apple.

Planned meals appear in the all-day row for their date. Open Meals to add/change a meal; its ingredients feed the single Shopping list, adjusted for servings and pantry stock. Use the shopping week arrows to choose another week. Calendar settings controls home timezone and calendar view; Household settings controls meal preferences and accounts.

Optional local photo tools: set `OLLAMA_BASE_URL` to your local Ollama URL, choose a vision model in Household settings, and review extracted results before saving. No cloud AI account is needed.

## Updates, backups and recovery

Back up the entire J&K Home data folder while its container is stopped before updating. Daily backups keep 30 days of meal JSON and SQLite snapshots for both databases; copying backups off the server protects against disk loss. JSON exports cover meal data only. SQLite snapshots include private links, account hashes and sessions, so protect them like the live data.

```bash
git pull --ff-only
docker compose pull
docker compose up -d
```

To restore a full backup, stop J&K Home, move the current data folder to a separate recovery location, create a fresh target folder, and restore the paired databases from the same backup date as `kitchen.sqlite` and `calendar-app.sqlite`. Set ownership 99:100 before restarting. Do not leave old WAL/SHM files beside restored databases. Existing Google/iCloud feeds refresh again after startup.

If login/configuration fails: check the exact `APP_ORIGIN`, file ownership and container logs. Reset a forgotten account password from your private Unraid terminal with `docker compose exec jk-home node dist/server/admin.js reset-password YOUR_USERNAME`; it prints a temporary password. Change it after signing in. Never share the log or password publicly.
