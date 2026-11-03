# MAMAYAH client site

Source: `../MAMAYAH` (React + TypeScript + Vite).

Updates are temporarily paused with `syncEnabled: false` in
`config/site-tracker.json`. The existing `public/client-sites/mamayah/`
presentation stays available in Client Sites and is included in the Blueprint
build unchanged. Both `sync:sites` (including `--site mamayah`) and
`build:mamayah` skip it while paused; `prebuild` no longer builds MAMAYAH.

To resume, set `syncEnabled` to `true`, then run `npm run build:mamayah`
to type-check, build and sync the presentation. Add that command back to
`prebuild` if automatic rebuilds are wanted again.

Preview: `/client-sites/mamayah/`.

MAMAYAH is registered in `config/site-tracker.json`, which supplies the
Client Sites metadata and admin assignment list. No client access code or
account assignment has been created.

The presentation includes home, collection, about, all three products, and
the local favorites/cart interactions. Navigation and assets use the
`/client-sites/mamayah/` base; Vite dev/preview and Apache keep deep links
inside MAMAYAH on refresh. The preview has `noindex, nofollow` metadata.

The standalone MAMAYAH build remains in `../MAMAYAH/dist/`, with root URLs.
The Client Sites export is generated separately in `../MAMAYAH/dist-presentation/`.
