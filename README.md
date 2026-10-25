# J&K Home

A separate combined version of [Calendar App](https://github.com/jdk231/CalendarApp) and [Meal Plan App](https://github.com/jdk231/Meal-Plan), hosted in one Docker container on Unraid.

- Google and Apple/iCloud subscription calendars; local events and recurring events.
- Hourly day/three-day/week views with saved 3-, 5- or 7-hour zoom and a full-day overview; month and schedule views, automatic portrait day view, collapsible icon menu.
- Meal planning, recipes, pantry quantities, shopping calculations, budgets and optional local Ollama photo imports.
- Planned meals appear in the calendar's all-day row. Tap a meal to open its recipe.
- One household login system, shared data, cream and forest green interface.

**[Unraid setup and migration guide](docs/unraid.md)** · [GitHub image builds](docs/github-deployment.md) · [Security](SECURITY.md)

This is a separate repository, container, port and data directory. Your existing apps continue to work independently. Data is copied during migration; this version does not continuously synchronize with the old apps. Calendar subscriptions remain read-only imports.

## Local development

Use Node 24.14 or newer within Node 24. Run `npm ci`, `npm run verify`, then `npm run dev`. Open the printed localhost address. No production data is needed. Build and start with `npm run build` and `npm start`; first launch prints a setup code for the owner account.

Meal edits support offline storage and later sync. Calendar events and tasks require the server; the app does not claim offline calendar access. Install/PWA features and camera access require HTTPS or localhost.

## Source layout

`src/` and `server/` contain the calendar and combined shell. `kitchen/` contains the imported Meal Plan implementation. A single `useKitchen` instance supplies meal planning, the calendar overlay and shopping. Both APIs use the same authenticated household session.
