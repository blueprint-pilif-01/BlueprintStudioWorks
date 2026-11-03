# Biserica Vertical portfolio preview

The portfolio card opens `/portfolio/preview/biserica-vertical`. The bundled
church and youth site lives at `/client-sites/biserica-vertical/` and preserves
its own routes, including `/tineret`, with a React Router basename.

To update only this client site from the adjacent BisericaVertical checkout:

```sh
npm run build:vertical
node scripts/sync-client-sites.mjs --site biserica-vertical
```

The standard Blueprint `npm run build` also rebuilds and synchronizes it.
The source project's normal `frontend/dist` stays separate; the portfolio
build is generated in `frontend/dist-presentation` and copied into
`public/client-sites/biserica-vertical`, then included in Blueprint `dist`.

Presentation mode loads only the public church/youth routes. It does not run
the main app's cache reset, Planner, service workers, or visitor tracking.
It does not submit contact messages or request backend events. Card donations
link to the official church website. Normal production behavior is unchanged.

The Vite preview/dev middleware and Apache rewrite preserve direct links.
Other hosting servers need an equivalent fallback for extensionless requests
under `/client-sites/biserica-vertical/` to its own `index.html`.

Project poster, background, thumbnail and transition URLs are resolved against
Vite's public base, including the displacement texture. The menu queues the
logical React Router destination while its close animation runs; it must not
pass a DOM pathname containing the basename back to navigate(), which would
double the prefix and trigger the homepage fallback. Live click origins use
the same route normalization in the embedded presentation.

Regression checks: `node --experimental-strip-types --test tests/public-base.test.mjs`
from the church frontend verifies all 58 posters under the preview base and
the unchanged root deployment paths.

The About page's SCOPUL word responds to phone orientation over HTTPS. Browsers
that require sensor permission expose an activation button. The portfolio and
portal frames allow same-origin accelerometer/gyroscope use. A parent server's
Permissions-Policy must not disable these sensors. Reduced motion, desktop,
offscreen sections and unavailable sensors retain the static presentation.
