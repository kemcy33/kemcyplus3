# KEMCY+3 / ERA SYSTEM — V2 prototype

Independent artist hub, static HTML/CSS and minimal JS. No dependency or build step.

## Files
- index.html: semantic content and links (works without JS)
- styles/base.css: permanent mobile-first layout and components
- campaigns/uh-uh/theme.css: campaign tokens and visual details
- campaigns/uh-uh/*.webp: original campaign assets copied by Git object SHA
- scripts/main.js: click-to-load YouTube player

## Next campaign
Copy campaigns/uh-uh to a new slug, replace its images and theme tokens, update the campaign section and metadata in index.html. Do not copy base.css or scripts. A data-driven static generator and permanent campaign pages are a later step, not implemented in this prototype.

## Known limitations
Three archive links are Spotify searches, not verified track URLs. Archive covers still use previous Amazon URLs; obtain original covers before migrating locally. YouTube thumbnail is remote. EPK, analytics, custom fonts, original extracted HUD assets and automated tests are not included yet. The game opens on its existing dedicated page, avoiding a large portrait iframe. Verify mobile Safari and Instagram browser before merging. Main is not modified.
