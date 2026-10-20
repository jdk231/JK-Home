# Build and publish Calendar App

To install the app on your server, use the **[Unraid setup guide](unraid.md)**. This page is for publishing code changes.

## Your existing GitHub connection

The project is already uploaded and connected:

- Repository: [jdk231/CalendarApp](https://github.com/jdk231/CalendarApp)
- Branch: `main`
- Git remote: `https://github.com/jdk231/CalendarApp.git`
- Docker image: `ghcr.io/jdk231/calendarapp:latest`

Keep using your existing checkout folder. Moving it into a cloud folder or creating another repository is not required. The folder's name does not change the name shown inside Calendar App.

## Publish an update

After editing the code, open PowerShell in the project's checkout folder and run:

```powershell
git status
git add .
git commit -m "Describe the change"
git push
```

Review `git status` before committing. `.gitignore` excludes local databases, event data, `.env` and its private variants, dependencies, build output, and artifacts. `.env.example` contains deployment defaults and is intended to be committed; never put credentials in it.

Open [GitHub Actions](https://github.com/jdk231/CalendarApp/actions) and wait for **Test and publish Docker image** to complete. The workflow installs Node.js 24 dependencies, checks npm advisories, runs tests, builds the frontend, validates the Compose files, builds a Linux AMD64 image, verifies that anonymous calendar access is blocked and login works, and publishes to GHCR. It uses GitHub's automatically supplied `GITHUB_TOKEN` with package-write permission only in the publishing job. Actions are pinned to full commit hashes; Dependabot checks npm, Docker, and action updates weekly. Pull requests cannot publish an image.

After a successful build, update the container on Unraid as described in the [installation guide](unraid.md#update-calendar-app). A Git push builds the image; it does not restart your Unraid container automatically.

## Image tags

- `latest` follows successful builds from `main`.
- Each published build also gets a `sha-...` tag.
- A Git tag such as `v1.0.0` publishes image tag `1.0.0`. Version tags do not move `latest`.
- Pull requests run checks without publishing. Manual workflow runs on `main` can rebuild the image without a code change.

The Docker package has its own visibility setting. You can keep source private and make only the image public for easy installation. Public packages can be pulled anonymously; private packages need registry authentication. See [the installation guide's image-access step](unraid.md#1-allow-unraid-to-download-the-image).

Before making source public, read [the publication and security notes](../SECURITY.md). Git commit metadata includes the author's configured name/email. Use your GitHub-provided no-reply email for future commits if you prefer; changing it does not alter older commits. Old commits may also retain text removed from the current documentation. Rewriting published history is a separate operation that changes commit IDs and requires coordination with any other checkouts.

## Build locally when needed

Normal Unraid installs pull the image using `compose.yaml`. To build from this checkout, copy `.env.example` to `.env`, set a unique `APP_PASSWORD` of at least 12 characters, then run:

```sh
docker compose -f compose.build.yaml up -d --build
```

Other `.env` overrides are documented in `.env.example`. Set `CALENDAR_APP_DATA_DIR` to a writable directory on the machine where Docker is running. The default `/mnt/user/appdata/calendar-app` path is for Unraid.

References: [GitHub image publishing](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images) and [GHCR authentication and package access](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).
