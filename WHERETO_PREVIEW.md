# Whereto client presentation

Whereto is registered in `config/site-tracker.json` and is available in the client-sites selection. The build includes its landing page, pricing page, legal pages and interactive example planner.

Presentation routes:

- `/portfolio/preview/whereto` — the Blueprint presentation frame, accessible without a client account.
- `/client-sites/whereto/` — Whereto on its own.
- `/client-sites/whereto/demo` — directly into the example trip.

Client preview frames use their own compact header. Blueprint's floating navigation and marketing consent banner stay outside these presentation routes.

This is a static presentation. Demo edits persist in the visitor's browser. Account creation, personal account settings, cloud sync, live providers and payments require Whereto's own backend; those entry points explain the preview and lead to the example planner. The presentation does not send requests to Blueprint's authentication API or install a service worker.

## Build

Run `npm run build` in this project. The prebuild step type-checks and builds the current Whereto source from `../Whereto/apps/web` in presentation mode, then synchronizes it into `public/client-sites/whereto`. Vite includes everything in `dist/client-sites/whereto` when building Blueprint. The normal Whereto build remains separate.

Publish the contents of the entire `dist` folder, including hidden `.htaccess` files, to the existing Blueprint hosting location. The nested Whereto `.htaccess` handles its own routes. The integration also handles deep links and refresh in Vite dev/preview.

To preview the finished build locally:

```powershell
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort
```

Open `http://127.0.0.1:4173/portfolio/preview/whereto`.

Verification script: run `node scripts/verify-blueprint-presentation.mjs` from the Whereto project while this preview is running. It checks desktop/mobile rendering, scoped navigation, page refresh, persisted demo changes, guides, the iframe, missing assets and absence of backend requests.
