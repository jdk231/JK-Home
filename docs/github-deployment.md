# GitHub and Docker images

Home Planner is a private independent repository derived from Calendar App, with current Meal Plan source imported under `kitchen/`. Original repositories and images remain separate.

The main-branch workflow runs type checks, both apps' tests, integration tests, a dependency advisory scan, a build and Docker smoke tests before publishing `ghcr.io/jdk231/homeplanner:latest` and a commit-specific tag. The scan checks every pinned dependency version against npm advisories, with the official [OSV API](https://google.github.io/osv.dev/post-v1-querybatch/) as a fallback during npm service outages. Any reported advisory or incomplete scan blocks publication. Only public dependency names and versions are sent. Pull requests run checks without publishing. Actions uses the repository's short-lived GITHUB_TOKEN with package write permission only in the publish job.

Check the Actions page after pushing. Keep the GHCR package private; Unraid needs `docker login ghcr.io` with package read permission. Keep `.env`, databases, backups, recipe archives and tokens out of Git. A public source repository does not grant access to your server, but making a repository public also exposes its entire Git history; inspect history separately before changing visibility.

See [Unraid setup](unraid.md) for deployment, migration and update commands.
