# J&K Home: help, updates and optional settings

For a new installation, start with the [step-by-step Unraid guide](unraid.md).

## Troubleshooting

Run these commands from the project folder when you need the container's status or recent log:

```bash
cd /mnt/user/appdata/jk-home-project
docker compose ps
docker compose logs --tail=60 jk-home
```

Keep setup codes, passwords, tokens and private calendar sharing links out of any log you share.

| What you see | What to do |
| --- | --- |
| `Login Succeeded` plus a Docker credential-storage warning | Docker login worked. The warning describes how Docker stored your token. Keep `/root/.docker/config.json` private and continue with setup. |
| Git asks for a password or says authentication failed | Use your GitHub token as the password. For this private repository, a classic token needs `repo` access. |
| Docker pull says `unauthorized`, `denied`, or needs authentication | Run `docker login ghcr.io -u jdk231` again with a valid classic token that has `read:packages`, then retry `docker compose pull`. The repository and Docker image are private. |
| Image tag cannot be found | Check `JK_HOME_IMAGE=ghcr.io/jdk231/jk-home:latest` in `.env` and the latest main-branch run on the [Actions page](https://github.com/jdk231/JK-Home/actions). Wait for a successful image build. |
| `destination path ... already exists` during cloning | Enter the existing project folder with `cd /mnt/user/appdata/jk-home-project`. Check for `compose.yaml` and `.env.example` before continuing. |
| Compose cannot find a configuration file | Run `cd /mnt/user/appdata/jk-home-project` before the Compose command. |
| A missing-variable or port/IP error | Check `.env`. Set `LAN_BIND_IP` to the server's numeric LAN IP and use the same IP and port in `APP_ORIGIN`. |
| Port 3081 is already allocated | Choose another unused `APP_PORT`, and change the port in `APP_ORIGIN` to match. Run `docker compose up -d` again and use that port in your browser. |
| Permission denied / unable to open database | Check `APPDATA_DIR`. The container uses UID 99/GID 100; the data folder needs owner access, and its database files need owner read/write. Keep it separate from the original apps' live folders. |
| App says to open its configured address | Use the exact scheme, IP/hostname and port from `APP_ORIGIN`. For the default LAN setup this is `http://YOUR_UNRAID_IP:3081`. If you change `.env`, apply it with `docker compose up -d`. |
| Browser cannot connect or the container keeps restarting | Check `docker compose ps` and the log above. Confirm the IP in `.env` belongs to Unraid. |
| No first-time setup code appears | If accounts were copied or already created, sign in with an existing account. A setup code is printed only while the database has no accounts. |
| The setup code is rejected | Read the current container log. The code changes if the container restarts before the first account is created. Use the code from this app, rather than the GitHub token. |
| Apple calendar appears but its events are missing | Open a missing event in Apple Calendar and check which calendar it belongs to. Share and connect that exact calendar. |

## Back up your data

The app keeps daily backups under its data folder's `backups/` directory: meal JSON plus SQLite snapshots of both databases. It retains 30 daily files of each type. Keep another copy off the server to protect against disk failure.

- **Meal JSON export:** recipes, meal plans, pantry, shopping, prices and budgets.
- **Full data-folder backup:** also includes household accounts, calendars, private subscription links and tasks.

For a full backup with the default paths, stop the app first:

```bash
cd /mnt/user/appdata/jk-home-project
docker compose stop
```

Then run this block. If you changed `APPDATA_DIR`, change `data_dir` to match before running it:

```bash
(
  data_dir='/mnt/user/appdata/jk-home'
  set -eu
  umask 077
  test -d "$data_dir" || { echo 'Data folder not found. Check data_dir.'; exit 1; }
  backup_dir=$(mktemp -d /mnt/user/appdata/jk-home-full-backup.XXXXXX)
  cp -a "$data_dir" "$backup_dir/data"
  cp -p /mnt/user/appdata/jk-home-project/.env "$backup_dir/.env"
  printf 'Backup complete: %s\n' "$backup_dir"
)
```

**You should see:** `Backup complete: ...`. Keep that folder private; database backups include account hashes, sessions and calendar sharing links. Copy it to your backup storage, then restart the app:

```bash
docker compose up -d
```

## Update the app

Make a [full backup](#back-up-your-data) first. Then run:

```bash
cd /mnt/user/appdata/jk-home-project
git pull --ff-only
docker compose pull
docker compose up -d
docker compose ps
```

Run one command at a time and stop if a command reports an error. If Git reports conflicting local changes, preserve those changes before proceeding; do not discard your configuration to force an update.

## Restore a full backup

1. Stop J&K Home with `docker compose stop` from the project folder.
2. Keep the current data folder as a separate recovery copy.
3. Restore the backed-up data into the folder named by `APPDATA_DIR`.
4. Set the restored folder's owner to UID **99**, group **100**, with owner access. Its database files need owner read/write.
5. Run `docker compose up -d` and check the app.

When using the app's daily SQLite snapshots instead of a full-folder backup, choose the calendar and kitchen snapshots from the same date. Put them in a fresh, empty data folder as **`calendar-app.sqlite`** and **`kitchen.sqlite`**. Keep old WAL/SHM files out of that fresh folder. Use the same ownership as above. Google/iCloud subscriptions refresh again after startup.

## Reset an app password

In your private Unraid terminal, replace `YOUR_USERNAME` with the app account's username:

```bash
cd /mnt/user/appdata/jk-home-project
docker compose exec jk-home node dist/server/admin.js reset-password YOUR_USERNAME
```

The command prints a temporary password and signs out the account's previous sessions. Sign in and change the password in **Household settings**. Keep the temporary password private.

## HTTPS and remote access

The main setup guide binds the app to your Unraid LAN IP and uses HTTP. For remote access, use a private VPN or an HTTPS reverse proxy. Keep port 3081 off the public internet.

For an HTTPS reverse proxy, configure the proxy to forward to the app's Unraid IP and port. In `.env`, set:

```dotenv
APP_ORIGIN=https://your-exact-hostname
ALLOW_INSECURE_HTTP=false
```

Apply changes with `docker compose up -d`, then open that exact HTTPS address. The app uses `APP_ORIGIN` for its request checks and secure-cookie setting. Browser app installation and camera features require HTTPS or localhost.

## Optional local photo tools

After the main app works, edit `.env` and set `OLLAMA_BASE_URL` to your existing local Ollama server. Apply the change with `docker compose up -d`.

In **Household settings**, choose a model that supports images. Photos are sent to your configured Ollama server when you request a scan. Review extracted recipes, ingredients and quantities before saving. The main calendar and meal-planning features work without Ollama.

## Build the image on Unraid instead

If you choose to build from source, keep the same `.env` and data folder, then run:

```bash
cd /mnt/user/appdata/jk-home-project
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Continue using both `-f` arguments for that locally built installation's Compose commands, including stopping and updating it. Update its source with `git pull --ff-only`, then rerun the build command. This route needs internet access to download build dependencies and run the advisory check.

## Using Compose Manager

The terminal steps and Compose Manager can use the same project files. Point the stack at this repository's `compose.yaml` and the private `.env` on your Unraid server. Use **jk-home** as its name. Keep one stack responsible for the container so two configurations do not try to start the same name or use its data simultaneously.

## Keep an existing Home Planner installation

If you tried the earlier working-name build:

1. Stop the old Home Planner container.
2. Back up its data folder.
3. Set `APPDATA_DIR` in J&K Home's `.env` to that existing data folder.
4. Start J&K Home using the main guide. Your data and accounts remain available; sign in again if asked.

Keep one container at a time attached to that data folder. **Restore meal backup** also accepts meal JSON exports from Home Planner, Meal Plan App and legacy NeatEat.

[Back to setup](unraid.md) · [Copy existing data](unraid-migration.md)
