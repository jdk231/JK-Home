# Security

Home Planner is intended for a trusted household network or private HTTPS/VPN access. All calendar and kitchen data routes require the same persistent household session. Passwords use scrypt hashes, cookies are HttpOnly/SameSite Strict (Secure for an HTTPS origin), writes check the configured origin, and login/setup attempts are rate limited. Owner setup requires a random code from the container log.

Calendar feed and recipe imports validate public network destinations, block private network requests and limit input sizes. Calendar parsing runs in a bounded worker. Optional Ollama is an explicitly configured local service. Public health reveals only service status. Private feed URLs are omitted from calendar list responses and sanitized from provider error messages.

The container runs without root, with a read-only filesystem, no capabilities and only its separate data volume writable. Bind the chosen private LAN IP; do not port-forward the service. HTTP LAN mode is optional and does not encrypt passwords/data. Use HTTPS for remote access and browser install/camera features.

Data files, recipe imports, sessions, sharing links and backups are private. They are excluded from Docker build context and Git. Full database backups contain account hashes and session tokens. Meal JSON backups omit account credentials. Review repository history before any public release; this source fork retains Calendar App history and imports only Meal Plan's current tracked source, not its older private history.

Report a suspected vulnerability privately through GitHub private vulnerability reporting if enabled, or contact the repository owner privately without posting credentials, sharing URLs, database files or personal events in a public issue.
