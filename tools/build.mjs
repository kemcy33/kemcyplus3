#!/usr/bin/env node
// Génère index.html (sortie active) et releases/<dossier>/index.html (archives)
// à partir de data/site.json. Aucune dépendance : `node tools/build.mjs`.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brandPaths } from './icons.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = JSON.parse(readFileSync(join(root, 'data/site.json'), 'utf8'));

const PLATFORM_NAMES = { spotify: 'Spotify', soundcloud: 'SoundCloud', youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' };

// ---------- Vérifications : on refuse de générer une page incohérente ----------
const errors = [];
const warnings = [];
const slugs = new Set();
for (const r of site.releases) {
  if (slugs.has(r.slug)) errors.push(`slug en double : ${r.slug}`);
  slugs.add(r.slug);
  if (!r.listen?.length) errors.push(`${r.slug} : aucun lien d'écoute`);
  if (!r.date) warnings.push(`${r.slug} : date de sortie inconnue (affichée sans date)`);
  for (const img of [r.cover, r.banner, r.share].filter(Boolean)) {
    if (!img.remote && !existsSync(join(root, img.src))) errors.push(`${r.slug} : image introuvable ${img.src}`);
    for (const v of img.variants || []) if (!existsSync(join(root, v.src))) errors.push(`${r.slug} : copie réduite introuvable ${v.src}`);
    if (img.remote) warnings.push(`${r.slug} : cover hébergée à l'extérieur (${new URL(img.src).hostname})`);
  }
  if (r.theme && !existsSync(join(root, r.theme))) errors.push(`${r.slug} : thème introuvable ${r.theme}`);
}
const active = site.releases.find((r) => r.slug === site.activeRelease);
if (!active) errors.push(`activeRelease "${site.activeRelease}" absent de releases`);
else for (const k of ['folder', 'theme', 'cover']) if (!active[k]) errors.push(`sortie active : champ "${k}" manquant`);
// Le monde 3D a besoin de ses fichiers ; le personnage peut manquer sur une branche de travail.
for (const r of site.releases.filter((x) => x.monde)) {
  if (!existsSync(join(root, r.monde.perso))) warnings.push(`${r.slug} : PERSONNAGE ABSENT (${r.monde.perso}), ne pas publier sans lui`);
  for (const i of r.monde.iles) if (!site.releases.some((x) => x.slug === i)) errors.push(`${r.slug} : île inconnue ${i}`);
}
if (errors.length) { console.error('Erreurs :\n- ' + errors.join('\n- ')); process.exit(1); }

// ---------- Outils ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const go = icon('arrow', 'icon go');
const stars = (n) => `<span class="hud-stars" aria-hidden="true">${'<svg><use href="#i-star"/></svg>'.repeat(n)}</span>`;
const frLongDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const track = (platform, release, placement, kind) =>
  `data-platform="${esc(platform)}" data-release="${esc(release)}" data-placement="${esc(placement)}" data-kind="${esc(kind)}"`;
const frDate = (iso) => iso.split('-').reverse().join('.');
const year = (iso) => (iso ? iso.slice(0, 4) : null);
const src = (img, base) => (img.remote ? img.src : base + img.src);
// Copies réduites (fichiers dérivés, les originaux ne sont jamais modifiés)
const srcset = (img, base) => img.variants?.length
  ? ` srcset="${[...img.variants, { src: img.src, width: img.width }].map((v) => `${base}${esc(v.src)} ${v.width}w`).join(', ')}"`
  : '';
const smallest = (img, base) => (img.variants?.length ? base + img.variants[0].src : src(img, base));
const BANNER_SIZES = '(min-width: 1280px) 1200px, (min-width: 768px) calc(100vw - 80px), 100vw';
const BONUS_SIZES = '(min-width: 1280px) 480px, (min-width: 768px) calc(42vw - 53px), calc(100vw - 40px)';
const HERO_SIZES = '(min-width: 1280px) 576px, (min-width: 768px) calc(50vw - 64px), calc(100vw - 40px)';

const sprite = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
${Object.entries(brandPaths).map(([k, d]) => `<symbol id="i-${k}" viewBox="0 0 24 24"><path d="${d}"/></symbol>`).join('\n')}
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></symbol>
<symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></symbol>
<symbol id="i-star" viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5 1.4-7.1-5.3-5 7.2-.9z"/></symbol>
</svg>`;

// ---------- Premier écran jouable (sorties qui ont un champ "monde") ----------
function mondeHtml(release, base, entete) {
  const [primary, ...others] = release.listen;
  const fiche = (r) => { const l = r.listen.find((x) => x.primary) || r.listen[0]; return { slug: r.slug, titre: r.title, date: [r.kind, r.date && frDate(r.date)].filter(Boolean).join(' · '), cover: smallest(r.cover, base), url: l.url }; };
  const iles = release.monde.iles.map((s) => fiche(site.releases.find((r) => r.slug === s)));
  const data = { perso: base + release.monde.perso, active: fiche(release), iles };
  return `  <section class="monde" id="monde" aria-labelledby="release-title">
    <img class="monde-secours" src="${src(release.cover, base)}" alt="${esc(release.cover.alt)}" width="${release.cover.width}" height="${release.cover.height}">
    <canvas id="monde-toile" aria-hidden="true"></canvas>
    ${entete}
    <div class="monde-une">
      <p class="monde-tag">Nouveau ${esc(release.kind.toLowerCase())}${release.date ? ` · <time datetime="${release.date}">${frLongDate(release.date)}</time>` : ''}</p>
      <h2 class="release-title" id="release-title">${esc(release.title)}</h2>
      <div class="listen" id="ecouter">
        <a class="btn btn-primary" href="${esc(primary.url)}" ${track(primary.platform, release.slug, 'featured', 'music')}>${icon(primary.platform)}Écouter sur ${PLATFORM_NAMES[primary.platform]}${go}</a>
        <div class="listen-alt">
${others.map((l) => `          <a class="btn" href="${esc(l.url)}" ${track(l.platform, release.slug, 'featured', 'music')}>${icon(l.platform)}${esc(l.label || PLATFORM_NAMES[l.platform])}</a>`).join('\n')}
          <button class="btn" id="monde-jouer" type="button" disabled>${icon('play')}Jouer</button>
        </div>
      </div>
    </div>
    <p class="monde-charge" id="monde-charge" role="status" hidden></p>
    <button class="monde-revoir" id="monde-revoir" type="button">Revoir l’arrivée</button>
    <div id="monde-eclair" aria-hidden="true"></div>

    <div class="hud3">
      <div class="hud3-haut">
        <button type="button" id="monde-quitter">Quitter</button>
        <p class="hud3-pts"><span id="monde-pts">0</span><small>record <b id="monde-record">0</b></small></p>
        <p class="hud3-notes"><span id="monde-notes">0</span><small>notes</small></p>
        <button type="button" id="monde-arrivee">Arrivée</button>
        <button type="button" id="monde-son" aria-pressed="true">Son</button>
        <button type="button" id="monde-carte" aria-expanded="false" aria-controls="monde-liste">Les sons</button>
      </div>
      <div class="hud3-liste" id="monde-liste" hidden>
        <button type="button" data-ile="-1"><img src="${smallest(release.cover, base)}" alt="" width="40" height="40">${esc(release.title)}</button>
${iles.map((s, i) => `        <button type="button" data-ile="${i}"><img src="${esc(s.cover)}" alt="" width="40" height="40" loading="lazy">${esc(s.titre)}</button>`).join('\n')}
      </div>
      <p id="monde-cri" aria-live="polite"></p>
      <p class="hud3-aide" id="monde-aide"><span class="clavier"><b>ZQSD</b> courir · <b>Espace</b> sauter · <b>R</b> aura, puis <b>Espace</b> pour voler · <b>G</b> maintenu : boule géante, un coup : rafale · <b>E</b> tirer au panier · <b>F</b> danser</span><span class="doigt">Pouce gauche pour courir, droit pour regarder. Active l’Aura pour voler. Maintiens Boule pour la faire grossir, lâche pour la lancer.</span></p>
      <div class="hud3-jauge" id="monde-jauge" hidden><i></i><b></b></div>
      <div class="hud3-fiche" id="monde-fiche" hidden><img alt="" width="72" height="72"><p><strong></strong><span></span></p><a class="btn btn-primary" href="${esc(primary.url)}" ${track('spotify', release.slug, 'monde', 'music')}>${icon('spotify')}Écouter</a></div>
      <div class="hud3-act"><button type="button" id="monde-tir">Panier</button><button type="button" id="monde-danse">Danser</button><button type="button" id="monde-aura" aria-pressed="false">Aura</button><button type="button" id="monde-saut">Sauter</button><button type="button" id="monde-boule">Boule</button></div>
      <div class="hud3-joy" id="monde-joy"><i></i></div>
    </div>
    <script type="application/json" id="monde-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
  </section>`;
}

function page(release, base) {
  const id = site.identity;
  const isActive = release.slug === site.activeRelease;
  const url = isActive ? site.site.url : `${site.site.url}releases/${release.folder}/`;
  const [primary, ...others] = release.listen;
  const disco = site.releases
    .filter((r) => r.slug !== release.slug && !r.archive)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const archives = site.releases
    .filter((r) => r.slug !== release.slug && r.archive)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const title = `${id.name}${id.suffix} — ${release.title}`;
  const description = `Écoute ${release.title}, ${release.kind.toLowerCase()} de ${id.name}${id.suffix}. Spotify, SoundCloud, YouTube, discographie et réseaux.`;
  const b = site.bonus;
  const share = release.share || { ...release.banner, type: 'image/webp' };
  const monde = release.monde;
  const vid = release.visualizer?.label || 'Visualizer';

  const entete = `<header>
  <div class="wrap identity">
    <img class="avatar" src="${base}${esc(id.avatar.src)}" width="${id.avatar.width}" height="${id.avatar.height}" alt="">
    <div>
      <h1>${esc(id.name)}<span>${esc(id.suffix)}</span></h1>
      <p class="label">${esc(id.tagline)}</p>
    </div>
    <nav class="identity-social" aria-label="Réseaux principaux">
${site.socials.filter((s) => s.header).map((s) => `      <a href="${esc(s.url)}" ${track(s.platform, 'artist', 'header', s.kind)} aria-label="${esc(s.label)}">${icon(s.platform)}</a>`).join('\n')}
    </nav>
  </div>
</header>`;
  const une = `  <section class="wrap release" aria-labelledby="release-title">
    <figure class="release-cover">
      <img src="${src(release.cover, base)}"${srcset(release.cover, base)} sizes="${HERO_SIZES}" width="${release.cover.width}" height="${release.cover.height}" alt="${esc(release.cover.alt)}" fetchpriority="high">
    </figure>
    <div class="release-body">
      ${release.hud ? `<p class="hud"><span class="sr-only">${esc(release.hud.label)}${release.date ? ', sorti le ' + frLongDate(release.date) : ''}</span><span class="hud-time" aria-hidden="true">${esc(release.hud.time)}</span>${stars(release.hud.stars || 0)}<span class="hud-tag" aria-hidden="true">${esc(release.hud.label)}</span></p>` : `<p class="label release-meta"><span class="now">${isActive ? 'Nouveau ' + esc(release.kind.toLowerCase()) : esc(release.kind)}</span>${release.date ? `<time datetime="${release.date}">${frDate(release.date)}</time>` : ''}</p>`}
      <h2 class="release-title" id="release-title">${esc(release.title)}</h2>
      ${release.subtitle ? `<p class="release-sub">${esc(release.subtitle)}</p>` : ''}
      <div class="listen" id="ecouter">
        <a class="btn btn-primary" href="${esc(primary.url)}" ${track(primary.platform, release.slug, 'featured', 'music')}>${icon(primary.platform)}Écouter sur ${PLATFORM_NAMES[primary.platform]}${go}</a>
${others.length ? `        <div class="listen-alt">
${others.map((l) => `          <a class="btn" href="${esc(l.url)}" ${track(l.platform, release.slug, 'featured', 'music')} aria-label="Écouter ${esc(release.title)} sur ${PLATFORM_NAMES[l.platform]}">${icon(l.platform)}${PLATFORM_NAMES[l.platform]}</a>`).join('\n')}
        </div>` : ''}
      </div>
    </div>
  </section>`;

  return `<!doctype html>
<!-- Fichier généré par tools/build.mjs à partir de data/site.json : ne pas modifier à la main. -->
<html lang="${esc(site.site.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="${esc(release.themeColor || '#000000')}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(id.name + id.suffix)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(site.site.url + share.src)}">
<meta property="og:image:type" content="${esc(share.type)}">
<meta property="og:image:width" content="${share.width}">
<meta property="og:image:height" content="${share.height}">
<meta property="og:image:alt" content="${esc(share.alt)}">
<meta property="og:locale" content="fr_FR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(site.site.url + share.src)}">
<meta name="twitter:image:alt" content="${esc(share.alt)}">
<link rel="icon" href="${base}${esc(id.avatar.src)}" type="image/webp">
<link rel="preload" href="${base}assets/fonts/big-shoulders-display-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}styles/base.css">
<link rel="stylesheet" href="${base}${esc(release.theme)}">
${monde ? `<link rel="stylesheet" href="${base}styles/monde.css">
<script type="importmap">{"imports":{"three":"./${base}assets/three/three.module.min.js","three/addons/":"./${base}assets/three/addons/"}}</script>
` : ''}</head>
<body data-release="${esc(release.slug)}">
${sprite}

${monde ? '' : entete}

<main>
${monde ? mondeHtml(release, base, entete) : une}
${release.visualizer ? `
  <section class="wrap section" aria-labelledby="visualizer">
    <div class="section-head"><h2 id="visualizer">${monde ? 'Le clip' : 'Visualizer'}</h2></div>
    <div class="video">
      <button class="video-facade" type="button" data-video="${esc(release.visualizer.youtubeId)}" data-title="${esc(vid)} de ${esc(release.title)} sur YouTube">
        <span class="play">${icon('play')}<span class="sr-only">Lire : ${esc(vid)} de ${esc(release.title)}</span></span>
        <span><strong>${esc(release.title)}</strong><span class="label">${release.visualizer.label ? esc(vid) : 'Visualizer officiel'} · YouTube</span></span>
      </button>
    </div>
    <div class="video-note">
      <p>La lecture charge le lecteur YouTube.</p>
      <a class="text-link" href="${esc(release.visualizer.url)}" ${track('youtube', release.slug, 'visualizer', 'music')}>Ouvrir sur YouTube${icon('arrow')}</a>
    </div>
  </section>
` : ''}
${release.banner ? `  <section class="city" aria-label="${esc(release.bannerCaption || release.title)}">
    <figure>
      <img src="${base}${esc(release.banner.src)}"${srcset(release.banner, base)} sizes="${BANNER_SIZES}" width="${release.banner.width}" height="${release.banner.height}" alt="${esc(release.banner.alt)}" loading="lazy" decoding="async">
      <figcaption><span class="label">${esc(release.bannerCaption || release.title)}</span>${release.hud ? stars(release.hud.stars || 0) : ''}</figcaption>
    </figure>
  </section>

` : ''}  <section class="wrap section" aria-labelledby="discographie">
    <div class="section-head"><h2 id="discographie">Discographie</h2><span class="label">${String(disco.length).padStart(2, '0')} titres</span></div>
    <ul class="disco" style="--cols:${Math.min(disco.length, 6)}">
${disco.map((r) => {
  const l = r.listen.find((x) => x.primary) || r.listen[0];
  const meta = [r.kind, r.date && frDate(r.date)].filter(Boolean).join(' · ');
  return `      <li><a href="${esc(l.url)}" ${track(l.platform, r.slug, 'discography', 'music')}>
        <img src="${src(r.cover, base)}" alt="" width="56" height="56" loading="lazy" decoding="async"${r.cover.remote ? ' referrerpolicy="no-referrer" onerror="this.style.opacity=0"' : ''}>
        <span><strong>${esc(r.title)}</strong><span class="label">${esc(meta)}</span></span>
        <span class="where">${icon(l.platform)}${PLATFORM_NAMES[l.platform]}</span>
      </a></li>`;
}).join('\n')}
    </ul>
${archives.length ? `    <div class="archives">
      <h3 class="label" id="archives">Archives · ${[...new Set(archives.map((r) => year(r.date)).filter(Boolean))].join(' – ')}</h3>
      <ul aria-labelledby="archives">
${archives.map((r) => {
  const l = r.listen.find((x) => x.primary) || r.listen[0];
  return `        <li><a href="${esc(l.url)}" ${track(l.platform, r.slug, 'archives', 'music')}>
          <img src="${src(r.cover, base)}" alt="" width="40" height="40" loading="lazy" decoding="async"${r.cover.remote ? ' referrerpolicy="no-referrer" onerror="this.style.opacity=0"' : ''}>
          <strong>${esc(r.title)}</strong><span class="label">${r.date ? frDate(r.date) : ''}</span>${icon(l.platform)}
        </a></li>`;
}).join('\n')}
      </ul>
    </div>
` : ''}  </section>

  <section class="wrap section" aria-labelledby="reseaux">
    <div class="section-head"><h2 id="reseaux">Réseaux</h2></div>
    <ul class="social">
${site.socials.map((s) => `      <li><a href="${esc(s.url)}" ${track(s.platform, 'artist', 'profiles', s.kind)}>${icon(s.platform)}<span>${esc(s.label)}<small>${esc(s.handle)}</small></span></a></li>`).join('\n')}
    </ul>
  </section>
${b ? `
  <section class="wrap section bonus" aria-labelledby="bonus">
    <img src="${base}${esc(b.image.src)}"${srcset(b.image, base)} sizes="${BONUS_SIZES}" width="${b.image.width}" height="${b.image.height}" alt="${esc(b.image.alt)}" loading="lazy" decoding="async">
    <div>
      <p class="label">${esc(b.label)}</p>
      <h3 id="bonus">${esc(b.title).replace('\n', '<br>')}</h3>
      <p>${esc(b.text)}</p>
      <a class="btn" href="${esc(b.url)}" ${track('game', b.release, 'game', 'game')}>${esc(b.cta)}${go}</a>
    </div>
  </section>
` : ''}</main>

<footer class="wrap footer">
  <p><strong>${esc(id.name + id.suffix)}</strong> × ${esc(id.footer)}</p>
  <button type="button" id="analytics-settings">Préférences de confidentialité</button>
</footer>

<div class="dock" id="dock" inert>
  <img src="${smallest(release.cover, base)}" width="${release.cover.width}" height="${release.cover.height}" alt="" loading="lazy" decoding="async">
  <p>${esc(release.title)}<span class="label">${isActive ? 'Nouveau ' + esc(release.kind.toLowerCase()) : esc(release.kind)}</span></p>
  <a class="btn btn-primary" href="${esc(primary.url)}" ${track(primary.platform, release.slug, 'dock', 'music')} aria-label="Écouter ${esc(release.title)} sur ${PLATFORM_NAMES[primary.platform]}">${icon(primary.platform)}Écouter</a>
</div>

<aside class="analytics-panel" id="analytics-panel" aria-labelledby="analytics-heading" hidden>
  <p id="analytics-heading"><strong>Mesure d’audience</strong></p>
  <p>Avec ton accord, KEMCY+3 utilise Google Analytics pour mesurer les visites et les clics vers les plateformes musicales. Aucune publicité personnalisée. Tu peux refuser et continuer à accéder au site, ou modifier ton choix à tout moment.</p>
  <p><a href="https://policies.google.com/privacy?hl=fr" target="_blank" rel="noopener noreferrer">Confidentialité Google</a> · choix conservé 6 mois.</p>
  <div class="analytics-choices">
    <button type="button" id="analytics-deny">Refuser</button>
    <button type="button" id="analytics-allow">Accepter</button>
  </div>
</aside>

<script src="${base}scripts/consent.js"></script>
<script src="${base}scripts/ui.js"></script>
${monde ? `<script type="module" src="${base}monde/monde.js"></script>
` : ''}</body>
</html>
`;
}

// ---------- Écriture ----------
writeFileSync(join(root, 'index.html'), page(active, ''));
console.log(`index.html → ${active.title} (sortie active)`);
for (const r of site.releases.filter((x) => x.folder && x.theme)) {
  const dir = join(root, 'releases', r.folder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), page(r, '../../'));
  console.log(`releases/${r.folder}/index.html → ${r.title} (page permanente)`);
}
if (warnings.length) console.log('Avertissements :\n- ' + warnings.join('\n- '));
