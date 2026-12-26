# theplanetco.com v4: the v2 site with 45 rotating themes

- Source of the preview at web.theplanetco.com/planet-v4/ (built output: dist/planet-v4/).
- `public/` is not stored here: restore it from dist/planet-v4 (media/, v4/, team/, fonts/, logos) before building.
- Themes: lib/skins.ts (45 definitions), lib/skin-boot.ts (picks one before paint; ?skin=<id>, ?mode=day|night),
  app/(site)/skins.css, components/v4/hero.tsx (12 hero layouts), components/v4/skin-ui.tsx (loader + theme chip).
- Live data: lib/crm.ts + components/v4/crm.tsx (Planet CRM public site-feed: team, clients, studio work, updates).
- Asset paths go through lib/asset.ts (BP) so a sub-folder build works.
- Preview build: `NEXT_BASE_PATH=/planet-v4 npx next build`, add out/index.html redirect to ar/, then
  `python3 scripts-prefix.py out /planet-v4` (CSS url() only). Root-domain build: plain `npx next build`.

## Gateway + game (2026-12-26)
- `gateway/index.html` is the start page (cards: website, game, web.theplanetco.com, erp, v2 3D, live CRM). After `next build`, copy it to `out/index.html` (replaces the old ar/en redirect), and copy `gateway/play/` to `out/play/` and `gateway/v4gw/` to `out/v4gw/`. All paths in them are relative, so the same files work at the root and under /planet-v4.
- `?door` always shows the gateway (the "open my last choice" setting is skipped).
