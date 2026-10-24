# Copy existing calendars and meal plans into J&K Home

Use this guide after **Step 5** of the [Unraid setup guide](unraid.md#5-create-the-saved-data-folder), before starting J&K Home for the first time.

This is a one-time copy. Your original apps keep their data. Future edits in the two installations stay separate.

## 1. Find the original container names

In the Unraid terminal, run:

```bash
docker ps -a --format 'table {{.Names}}\t{{.Image}}'
```

Find Calendar App and Meal Plan App in the list. Their default container names are **calendar-app** and **meal-plan-app**. Use your actual names in the commands below if they differ.

## 2. Find their saved-data folders

Run:

```bash
docker inspect calendar-app --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
docker inspect meal-plan-app --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
```

For each app, find the line ending in **`-> /data`**. The path on its left is the saved-data folder on Unraid. [Docker's inspect documentation](https://docs.docker.com/reference/cli/docker/inspect/) explains this formatted output.

Example output:

```text
/mnt/user/appdata/calendar-app -> /data
/mnt/user/appdata/meal-plan-app/kitchen -> /data
```

Your paths may differ. Write them down before continuing.

| File to locate | Contains |
| --- | --- |
| `calendar-app.sqlite` in Calendar App's data folder | Calendar subscriptions, local events, tasks and old shopping records |
| `kitchen.sqlite` in Meal Plan App's data folder | Accounts, recipes, meal plans, pantry, shopping, prices and budget records |

If either app has no `/data` mount or the expected database is missing, stop here and check that app's volume configuration. Keep the original files in place.

## 3. Stop the apps while copying

Stop both original containers, using your actual container names:

```bash
docker stop calendar-app meal-plan-app
```

Also stop J&K Home if you have started it:

```bash
cd /mnt/user/appdata/jk-home-project
docker compose stop
```

**You should see:** the names of the stopped containers, with no errors. Both original apps must be stopped before the next step so their database files form consistent copies.

## 4. Copy the databases

The block below creates a private backup, copies the databases into J&K Home, and sets their permissions. It refuses to copy into a nonempty J&K Home data folder.

**Edit the first two paths to match the folders you found in Step 2.** Then paste the whole block into the Unraid terminal, including the opening and closing parentheses:

```bash
(
  calendar_source='/mnt/user/appdata/calendar-app'
  meal_source='/mnt/user/appdata/meal-plan-app/kitchen'
  destination='/mnt/user/appdata/jk-home'

  set -eu
  umask 077
  test -f "$calendar_source/calendar-app.sqlite" || { echo 'Calendar database not found. Check calendar_source.'; exit 1; }
  test -f "$meal_source/kitchen.sqlite" || { echo 'Meal database not found. Check meal_source.'; exit 1; }
  test -d "$destination" || { echo 'Create the J&K Home data folder first (setup Step 5).'; exit 1; }
  if [ -n "$(find "$destination" -mindepth 1 -maxdepth 1 -print -quit)" ]; then
    echo 'J&K Home data folder is not empty. Nothing was overwritten.'
    exit 1
  fi

  backup_dir=$(mktemp -d /mnt/user/appdata/jk-home-migration-backup.XXXXXX)
  mkdir "$backup_dir/calendar" "$backup_dir/meals"
  for name in calendar-app.sqlite calendar-app.sqlite-wal calendar-app.sqlite-shm; do
    if [ -f "$calendar_source/$name" ]; then
      cp -p "$calendar_source/$name" "$backup_dir/calendar/$name"
      cp -p "$calendar_source/$name" "$destination/$name"
    fi
  done
  for name in kitchen.sqlite kitchen.sqlite-wal kitchen.sqlite-shm; do
    if [ -f "$meal_source/$name" ]; then
      cp -p "$meal_source/$name" "$backup_dir/meals/$name"
      cp -p "$meal_source/$name" "$destination/$name"
    fi
  done
  chmod 600 "$backup_dir/calendar/"* "$backup_dir/meals/"*
  chown 99:100 "$destination" "$destination/"*
  chmod 700 "$destination"
  chmod 600 "$destination/"*
  printf 'Copy complete. Backup folder: %s\n' "$backup_dir"
)
```

**You should see:** `Copy complete. Backup folder: ...`. Save that backup location privately. It contains account data and private calendar sharing links.

If the block prints an error, resolve it before starting J&K Home. If copying was interrupted, preserve the partial destination and backup; do not overwrite databases by rerunning individual copy commands.

## 5. Start J&K Home and check your data

Return to [Step 7: start the app](unraid.md#7-download-the-image-and-start-the-app).

Sign in using your existing **Meal Plan App username and password**. Check:

- Your calendars and tasks are present.
- Your recipes, pantry and planned meals are present.
- Planned meals appear on the calendar and generate the shared shopping list.

Google and iCloud subscriptions refresh after startup. Unchecked items from the old Calendar App shopping list are added to the current week's shopping list on the first launch. Completed old shopping items remain in the preserved calendar database. Item names longer than 160 characters are shortened, with their original text kept in the imported record.

Once you have checked the copy, you can restart the original containers:

```bash
docker start calendar-app meal-plan-app
```

Remember to use your actual container names. Restarting them is optional; their later changes will remain separate from J&K Home.

## Other ways to bring over data

**Only need meal data?** Start J&K Home with a fresh owner account, then open **Household settings → Restore meal backup**. It accepts J&K Home, Home Planner, Meal Plan App and legacy NeatEat JSON exports. This imports meal records without importing accounts, calendars or tasks.

**Already have data in J&K Home?** Keep a full backup before combining records. Avoid replacing an existing `kitchen.sqlite` or `calendar-app.sqlite`. Use the meal JSON restore for meal data and the app's calendar subscription / `.ics` import for calendars. Tasks are included by the full database-copy method above.

[Back to setup](unraid.md) · [Backups and recovery](unraid-maintenance.md#back-up-your-data)
