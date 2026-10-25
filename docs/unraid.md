# Set up J&K Home on Unraid

This guide installs J&K Home alongside your existing Calendar App and Meal Plan App.

**Already cloned the project and seen `Login Succeeded` after Docker login? Start at [Step 4](#4-enter-your-unraid-ip-address).**

Run the command blocks in the **Unraid terminal**. Use your computer's browser for GitHub and for opening the app. Copy the commands inside the boxes; do not copy a terminal prompt such as `root@Tower:...#`.

| What you are setting up | Value |
| --- | --- |
| Container / stack name | `jk-home` |
| App port | `3081` |
| Downloaded project files | `/mnt/user/appdata/jk-home-project` |
| Saved calendars, meals and accounts | `/mnt/user/appdata/jk-home` |

The project folder and saved-data folder have different purposes. Keep both.

## 1. Create your GitHub token

Skip this step if you already created a token for this installation.

1. Sign in to GitHub as **jdk231**.
2. Open [Create a personal access token (classic)](https://github.com/settings/tokens/new).
3. Enter **Unraid J&K Home** in **Note**.
4. Choose an expiration, such as **90 days**.
5. Check **`repo`** to clone the private project and **`read:packages`** to download its Docker image.
6. Click **Generate token** and save the token privately. GitHub displays it once.

Use this token at the password prompts in Steps 2 and 3. Keep it out of this repository, `.env`, Compose files and screenshots.

The classic `repo` permission gives broad access to your private repositories. This guide uses one token for both downloads. GitHub explains [token permissions](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) and [private container downloads](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

## 2. Download the project

In the Unraid terminal, run:

```bash
git clone https://github.com/jdk231/JK-Home.git /mnt/user/appdata/jk-home-project
```

If prompted, enter:

| Prompt | Enter |
| --- | --- |
| Username | `jdk231` |
| Password | The GitHub token from Step 1 |

Nothing appearing while you paste a password is normal. Press **Enter** after pasting.

**You should see:** a cloning progress message, followed by the terminal prompt.

Open the downloaded folder:

```bash
cd /mnt/user/appdata/jk-home-project
```

If Git says the destination folder already exists and is not empty, use the `cd` command above and run `ls compose.yaml .env.example`. If both filenames appear, continue. Keep an existing folder if these files are missing; check its contents before trying another download.

## 3. Sign Docker in to GitHub

Run:

```bash
docker login ghcr.io -u jdk231
```

At **Password**, paste the same GitHub token and press **Enter**.

**You should see:** `Login Succeeded`.

Docker may also warn that credentials are stored unencrypted in `/root/.docker/config.json`. That warning can appear alongside a successful login. Keep that file private. [Docker explains credential storage here](https://docs.docker.com/reference/cli/docker/login/#credential-stores).

## 4. Enter your Unraid IP address

Use your server's **numeric home-network IP address**, such as `192.168.1.100`. Use the address for the Unraid server, rather than your computer or tablet.

Run:

```bash
cd /mnt/user/appdata/jk-home-project
cp -n .env.example .env
nano .env
```

`cp -n` preserves an existing `.env` file. If it reports that `.env` already exists, continue by opening that file in `nano`.

Find these lines. **Replace `192.168.1.100` in BOTH places with your actual Unraid IP.** Keep port `3081` for this installation.

```dotenv
LAN_BIND_IP=192.168.1.100
APP_PORT=3081
APP_ORIGIN=http://192.168.1.100:3081
ALLOW_INSECURE_HTTP=true
```

Leave the other lines unchanged for a first installation. Leave the optional Ollama settings blank until the main app works.

Save and exit Nano:

1. Press **Ctrl+O** to save.
2. Press **Enter** to confirm the filename.
3. Press **Ctrl+X** to exit.

Check the configuration:

```bash
docker compose config --quiet
```

**You should see:** no error message, followed by the terminal prompt. If you see an error, fix it before continuing.

This configuration uses HTTP on your trusted home network. Passwords and household data are not encrypted in transit. Do not forward port 3081 through your router. [HTTPS and remote-access settings](unraid-maintenance.md#https-and-remote-access) are separate from the initial setup.

## 5. Create the saved-data folder

Run:

```bash
mkdir -p /mnt/user/appdata/jk-home
chown 99:100 /mnt/user/appdata/jk-home
chmod 700 /mnt/user/appdata/jk-home
```

**You should see:** the terminal prompt with no error. These commands let the app write its own data folder.

Use this separate folder for J&K Home. Keep your original apps' data folders in place.

## 6. Choose whether to bring over your existing data

Choose one path **before starting J&K Home for the first time**:

| Your choice | Next action |
| --- | --- |
| Start with an empty calendar and the included starter recipes | Continue to Step 7. You can connect calendars and restore a meal JSON backup later. |
| Keep existing calendars, events, tasks, recipes, meal plans and accounts | Follow [Copy your existing data](unraid-migration.md), then return to Step 7. |

The migration guide copies data into J&K Home and keeps the original apps available. Later meal/task changes in the original apps stay separate from J&K Home.

If you already used the earlier **Home Planner** build, see [Keep an existing Home Planner installation](unraid-maintenance.md#keep-an-existing-home-planner-installation) before starting another stack.

## 7. Download the image and start the app

Download the image:

```bash
cd /mnt/user/appdata/jk-home-project
docker compose pull
```

Wait for the download to finish. If it reports an error, use [Troubleshooting](unraid-maintenance.md#troubleshooting) before continuing.

Start the app:

```bash
docker compose up -d
```

Check its status:

```bash
docker compose ps
```

**You should see:** image download progress, a started container named `jk-home`, and a status of **Up**. The health status may initially say **starting**; run `docker compose ps` again after about 30 seconds and look for **healthy**.

If it says **Restarting**, **Exited**, or reports a pull error, use [Troubleshooting](unraid-maintenance.md#troubleshooting) before continuing.

## 8. Open J&K Home and sign in

On your computer or Fire tablet, open:

```text
http://YOUR_UNRAID_IP:3081
```

Replace `YOUR_UNRAID_IP` with the same numeric IP you entered in Step 4.

### If you copied the Meal Plan database

Sign in with your existing **Meal Plan App username and password**. Your household accounts were copied with the data.

### If the page says "Create owner account"

Get the app's setup code from the Unraid terminal:

```bash
cd /mnt/user/appdata/jk-home-project
docker compose logs --tail=60 jk-home
```

Find the line beginning:

```text
FIRST-TIME SETUP CODE:
```

1. Copy the code after the colon into **Setup code from the container log** on the app page.
2. Enter your name and choose a username.
3. Choose an app password with at least **12 characters**.
4. Click **Create account**.

**The app setup code is different from your GitHub token.** Your GitHub token is for downloads; this setup code creates your first app account. If the container restarts before setup is finished, get its new code from the log.

**You should see:** the calendar and navigation icons after signing in.

## Use the calendar, meals and tablet

- **Calendars:** expand the menu and choose **Connect a calendar**. Select Google or Apple and follow the steps shown in the app. For Apple, share the exact iCloud calendar that contains the events. Keep sharing links private.
- **Meals and shopping:** add meals in **Meals**. They appear in the calendar's all-day row, and their ingredients populate **Shopping list**, adjusted for servings and pantry stock.
- **Household accounts:** open **Household settings** while signed in as the owner to add another member's login.
- **Fire tablet:** open the same app address in Silk. Landscape uses the saved calendar view; turning the tablet upright switches the calendar to a single day. The menu button expands or hides navigation. Fullscreen depends on browser support.

For an easier-to-read calendar, select **3 days** between Day and Week. **Time zoom** starts at **5 hours**; choose **3 hours**, **7 hours**, or **Full day** from its menu. Scroll the grid or use the earlier/later hour arrows to move through the day. **Now** brings the current time back into view. The device remembers its zoom setting, including when you rotate the tablet. You can save **3 days** as the default in **Calendar settings**.

Imported Google/Apple events refresh about every 15 minutes, with a manual refresh button. Edit those events in Google or Apple. Meal edits support saved offline changes; calendar events and tasks require the server. App installation and camera features require HTTPS or localhost.

## After installation

[Updates, backups, troubleshooting and optional settings](unraid-maintenance.md) · [Copy existing data](unraid-migration.md) · [GitHub image builds](github-deployment.md)
