# GitHub → Docker image → Unraid

GitHub stores the source. GitHub Actions builds the container and publishes it to GitHub Container Registry (GHCR). Unraid pulls the published image, so it does not need a copy of the application's source or Node.js installed.

The files are ready locally. A GitHub repository and published package do not exist until you create the repository and push this project.

## 1. Create an empty GitHub repository

Sign in to GitHub and create a repository named **hearth-calendar**. Choose the visibility you want. Leave the options to add a README, `.gitignore`, or license unchecked because this project already contains its starting files. Do not add a license unless you have chosen one.

## 2. Push this project from Windows

Open PowerShell in this project folder. Replace `YOUR_USERNAME` with your GitHub account name (or organization name):

```powershell
cd 'C:\Users\Joe\Desktop\Skylight Clone'
git init -b main
git add .
git status --short
git commit -m "Initial Hearth calendar app"
git remote add origin https://github.com/YOUR_USERNAME/hearth-calendar.git
git push -u origin main
```

These initialization commands are for the current folder, which is not yet a Git repository. Once initialized, future updates only need `git add`, `git commit`, and `git push`. Git may open a browser for GitHub sign-in. If Git asks for an author name/email, configure those before committing.

Check the staged list before committing. `.gitignore` excludes `data/`, `.env` and its private variants, SQLite/database files, `node_modules/`, `dist/`, and `artifacts/`. `.env.example` is an empty configuration template and is intended to be committed. Calendar feed URLs and family data belong in the server's data volume, never in the repository.

If you use GitHub Desktop, add this existing local folder as a repository (create the Git repository when prompted), review the file list, commit, and use **Publish repository**. Include the `.github/workflows/docker.yml` file; it is what creates the image.

## 3. Wait for the image to publish

In the repository, open **Actions → Test and publish Docker image** and wait for both jobs to succeed. If Actions is disabled, enable it first. The workflow uses the repository's automatically supplied `GITHUB_TOKEN` with package-write permission; you do not need to put a personal token into the workflow.

The workflow:

1. Installs Node.js 24 dependencies, runs tests, builds the frontend, and validates both Compose configurations.
2. Builds a `linux/amd64` image for Unraid, starts it, and checks the health endpoint, homepage, and initial calendar state.
3. Publishes the image to `ghcr.io/your-username/hearth-calendar:latest` on a push to `main`. Image names are lowercase.

It also publishes a `sha-...` tag for each published build. Pushing a semantic version tag such as `v1.0.0` publishes `:1.0.0`; version tags do not move `:latest`. Pull requests run application checks without publishing. Manual runs on `main` can rebuild an image without a source change. The workflow is prepared but cannot be run or verified on GitHub until you push it to your repository.

Official references: [GitHub image publishing](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images) and [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

## 4. Choose package access

New GHCR packages are private by default, even when the source repository is public. After the first successful build, open the package under your GitHub profile's **Packages** section, then its **Package settings**.

- **Public image:** change the package visibility to Public if you want Unraid to pull it without credentials. This publishes the application image, not the contents of the server's `/data` volume. The source repository's visibility is a separate choice.
- **Private image:** leave it private and log in to GHCR on Unraid before pulling. Use a GitHub personal access token (classic) with `read:packages` and access to the package. Organization SSO may require authorizing that token. Enter the token at Docker's password prompt, not in the Compose file:

```sh
docker login ghcr.io -u YOUR_USERNAME
```

If publication is denied, inspect the Actions log and the package's Actions/repository access settings. The workflow requests `contents: read` and `packages: write`; organization policies can still restrict these permissions.

## 5. Deploy on Unraid without copying the source

For a **public repository**, run the following in the Unraid terminal. Replace `YOUR_USERNAME` in the download URLs and in the image setting. If your repository has a different name, replace `hearth-calendar` in those places too.

```sh
mkdir -p /mnt/user/appdata/hearth-compose
cd /mnt/user/appdata/hearth-compose
curl -fL https://raw.githubusercontent.com/YOUR_USERNAME/hearth-calendar/main/compose.ghcr.yaml -o compose.yaml
# First install only. Do not overwrite an existing .env during updates.
curl -fL https://raw.githubusercontent.com/YOUR_USERNAME/hearth-calendar/main/.env.example -o .env
```

Edit `.env` in that directory. Uncomment `HEARTH_IMAGE` and replace its value:

```dotenv
HEARTH_IMAGE=ghcr.io/your-username/hearth-calendar:latest
HEARTH_PORT=3080
HEARTH_DATA_DIR=/mnt/user/appdata/hearth-calendar
TZ=America/Chicago
PUID=99
PGID=100
APP_PASSWORD=
```

Set `APP_PASSWORD` if you want a shared home password, then run:

```sh
docker compose pull
docker compose up -d
docker compose ps
```

Open `http://YOUR-UNRAID-IP:3080`. This directory only needs the Compose file and `.env`; the application arrives inside the Docker image.

If you use **Unraid Compose Manager**, create a stack, paste the contents of `compose.ghcr.yaml`, and set `HEARTH_IMAGE` and the other variables in its `.env` editor. Then pull and start the stack. If your Compose editor does not have an environment-file field, replace the `image:` value with your full GHCR image name directly.

For a **private source repository**, the anonymous `curl` URLs above will not work. Copy just the small Compose file and `.env.example` into the stack, or use an authenticated Git checkout. A private source repository can still have a public GHCR image; a private GHCR image requires `docker login` regardless of how you obtain the Compose file.

If you already run the local-build container, stop that original Compose stack with `docker compose down` before starting this one; they share a container name and port. Keep `HEARTH_DATA_DIR` pointing to the same existing appdata directory to retain your calendars and lists. Starting the new stack does not migrate data from another path automatically.

## 6. Publish and install updates

After making changes on Windows:

```powershell
git add .
git commit -m "Describe the update"
git push
```

Wait for GitHub Actions to publish successfully. Then on Unraid, from the stack directory:

```sh
docker compose pull
docker compose up -d
```

Updates are pulled only when you run these commands (or use your container manager's update action). Pushing to GitHub does not automatically restart the server's container. Existing data remains in the mapped appdata folder. Back up that folder before upgrading.

For a fixed version, set `HEARTH_IMAGE` to `ghcr.io/your-username/hearth-calendar:1.0.0`, after publishing the `v1.0.0` Git tag. A specific published `sha-...` tag also lets you select an earlier build. Use `latest` to follow successful builds from `main`.

## Alternative: build directly from GitHub

You can skip GHCR and let Unraid build from a public Git repository instead. In the original `compose.yaml`, replace `build: .` with:

```yaml
build:
  context: https://github.com/YOUR_USERNAME/hearth-calendar.git#main
```

Keep the rest of the original file, including `image: hearth-calendar:local`, and run `docker compose up -d --build`. Run the same command to build an update. This downloads source into Docker's build context automatically and does not require a manual file transfer, but builds consume the server's resources. A published GHCR image is usually more convenient for regular Unraid updates. See [Docker's Git build contexts](https://docs.docker.com/reference/compose-file/build/#context).
