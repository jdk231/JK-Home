# Security and publication

## Safe installation

- Set a unique `APP_PASSWORD` of at least 12 characters. The app refuses to start without it. Everyone with this password can read and edit the household data; there are no separate administrator accounts.
- Keep plain HTTP on a trusted LAN. It does not encrypt passwords or calendar traffic. For remote access use a home VPN or a secured HTTPS reverse proxy. For HTTPS, set `COOKIE_SECURE=true`, preserve the original Host header, and restrict direct access to the backend. See the [Unraid guide](docs/unraid.md#network-access-and-https).
- Leave Unraid privileged mode off. Map only the app's own data folder to `/data`; do not mount the Docker socket, host root, or unrelated shares.
- Treat `.env`, Unraid container settings, appdata, and backups as private. The SQLite database contains events and subscription links without application-level encryption. Protect them with server permissions and access controls.
- Keep Unraid, the tablet browser, Docker images, and npm dependencies updated. Dependabot proposes updates; CI checks npm advisories at high/critical severity and tests the application and container. These checks do not audit your server or router.

Login cookies are HttpOnly and SameSite=Strict. Sessions last up to 30 days and are cleared when the app restarts. Login attempts are limited per connecting address; browsers behind the same reverse proxy may share this limit. To change the password, update `APP_PASSWORD` and recreate the container.

## What can be public

The application source and Docker image contain the application, not your server's live database. Publishing them does not publish your installed calendar. The source can remain private while the GHCR image is public.

Never commit passwords, tokens, real calendar subscription URLs, `.env`, databases, or backups. `.gitignore` and `.dockerignore` exclude the normal private runtime files. Files explicitly force-added to Git can bypass those exclusions. Inspect staged changes before pushing, and avoid adding secrets to frontend variables prefixed `VITE_`, which are included in browser assets.

Google's secret iCal URL and Apple's public calendar link act as read-access credentials: anyone with the link can read that calendar. Keep them out of source, screenshots, issues, and logs. Revoke/regenerate a leaked calendar link with its provider. Revoke exposed GitHub tokens immediately; deleting a file does not revoke a credential.

Git history also preserves earlier file contents and commit author emails. Removing a personal path from today's guide or changing your local Git email only affects future snapshots. Review older commits before making a private repository public if you want that information to remain private. History rewriting changes commit IDs and does not erase existing copies or all GitHub references. [GitHub's history cleanup guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Reporting a vulnerability

Use the repository's private vulnerability reporting feature if enabled, or contact its owner privately. Do not post passwords, access tokens, private subscription links, or real calendar data in a public issue. Include the affected version and a minimal reproduction using sample data.
