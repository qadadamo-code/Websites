# theplanetco.com v4: the v2 site with 45 rotating themes

- Source of the preview at web.theplanetco.com/planet-v4/ (built output: dist/planet-v4/).
- `public/` is not stored here: restore it from dist/planet-v4 (media/, v4/, team/, fonts/, logos) before building.
- Themes: lib/skins.ts (45 definitions), lib/skin-boot.ts (picks one before paint; ?skin=<id>, ?mode=day|night),
  app/(site)/skins.css, components/v4/hero.tsx (12 hero layouts), components/v4/skin-ui.tsx (loader + theme chip).
- Live data: lib/crm.ts + components/v4/crm.tsx (Planet CRM public site-feed: team, clients, studio work, updates).
- Asset paths go through lib/asset.ts (BP) so a sub-folder build works.
- Preview build: `NEXT_BASE_PATH=/planet-v4 npx next build`, add out/index.html redirect to ar/, then
  `python3 scripts-prefix.py out /planet-v4` (CSS url() only). Root-domain build: plain `npx next build`.
