# lucasvel client site

Source: `../LucasVel/lucasvel-site`.

Run `npm run build:lucasvel` from this project to rebuild and copy only lucasvel
into `public/client-sites/lucasvel/`. The regular Blueprint `npm run build` also
refreshes this presentation during `prebuild`.

Preview: `/client-sites/lucasvel/`.

The presentation reuses lucasvel's React components, content, images, fonts and
styles. It includes the home page, Legal Notice, Terms and Conditions and Privacy
Policy. Asset and navigation URLs are scoped to `/client-sites/lucasvel/`.

lucasvel is registered in `config/site-tracker.json`, which supplies the admin
and client-site lists. No client access code is assigned yet.

The source now uses standard React + TypeScript + Vite with React Router and `src/`. The root build in `dist/` and this presentation in `dist-presentation/` share `vite.config.ts`; only the base URL and output directory differ. Contact submits directly through FormSubmit.
