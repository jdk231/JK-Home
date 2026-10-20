# Build and publish Calendar App

To install the app on your server, use the **[Unraid setup guide](unraid.md)**. This page is for publishing code changes.

## Your existing GitHub connection

The project is already uploaded and connected:

- Repository: [jdk231/CalendarApp](https://github.com/jdk231/CalendarApp)
- Branch: `main`
- Local folder: `C:\Users\Joe\Desktop\Skylight Clone`
- Git remote: `https://github.com/jdk231/CalendarApp.git`
- Docker image: `ghcr.io/jdk231/calendarapp:latest`

Keep using this local folder. Moving it into a cloud folder or creating another repository is not required. The folder's name does not change the name shown inside Calendar App.

## Publish an update

After editing the code, run in PowerShell:

```powershell
cd 'C:\Users\Joe\Desktop\Skylight Clone'
git status
git add .
git commit -m "Describe the change"
git push
```

Review `git status` before committing. `.gitignore` excludes local databases, event data, `.env` and its private variants, dependencies, build output, and artifacts. `.env.example` contains deployment defaults and is intended to be committed; never put credentials in it.

Open [GitHub Actions](https://github.com/jdk231/CalendarApp/actions) and wait for **Test and publish Docker image** to complete. The workflow installs Node.js 24 dependencies, runs tests, builds the frontend, validates the Compose files, builds a Linux AMD64 image, checks container startup and HTTP endpoints, and publishes to GHCR. It uses GitHub's automatically supplied `GITHUB_TOKEN` with package-write permission.

After a successful build, update the container on Unraid as described in the [installation guide](unraid.md#update-calendar-app). A Git push builds the image; it does not restart your Unraid container automatically.

## Image tags

- `latest` follows successful builds from `main`.
- Each published build also gets a `sha-...` tag.
- A Git tag such as `v1.0.0` publishes image tag `1.0.0`. Version tags do not move `latest`.
- Pull requests run checks without publishing. Manual workflow runs on `main` can rebuild the image without a code change.

The source repository is private. The Docker package has its own visibility setting. Public packages can be pulled anonymously; private packages need registry authentication. See [the installation guide's image-access step](unraid.md#1-allow-unraid-to-download-the-image).

## Build locally when needed

Normal Unraid installs pull the image using `compose.yaml`. To build from this checkout:

```sh
docker compose -f compose.build.yaml up -d --build
```

Optional `.env` overrides are documented in `.env.example`. Set `CALENDAR_APP_DATA_DIR` to a writable directory on the machine where Docker is running. The default `/mnt/user/appdata/calendar-app` path is for Unraid.

References: [GitHub image publishing](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images) and [GHCR authentication and package access](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).
