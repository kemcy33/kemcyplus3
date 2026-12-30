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

// ---------- Accueil : un seul écran 3D, aucun texte d'information (voir docs/MONDE-3D.md) ----------
function accueil(release) {
  const id = site.identity, nom = id.name + id.suffix, partage = site.site.share;
  const description = `Le monde en 3D de ${nom} : ses pouvoirs, ses danses et ses îles.`;
  const data = { perso: release.monde.perso, iles: release.monde.iles.map((slug) => ({ slug })) };
  return `<!doctype html>
<!-- Fichier généré par tools/build.mjs à partir de data/site.json : ne pas modifier à la main. -->
<html lang="${esc(site.site.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(nom)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="${esc(release.themeColor || '#a9c5f6')}">
<link rel="canonical" href="${esc(site.site.url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(nom)}">
<meta property="og:url" content="${esc(site.site.url)}">
<meta property="og:title" content="${esc(nom)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(site.site.url + partage.src)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${partage.width}">
<meta property="og:image:height" content="${partage.height}">
<meta property="og:image:alt" content="${esc(partage.alt)}">
<meta property="og:locale" content="fr_FR">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${esc(id.avatar.src)}" type="image/webp">
<link rel="preload" href="assets/fonts/big-shoulders-display-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="styles/base.css">
<link rel="stylesheet" href="${esc(release.theme)}">
<link rel="stylesheet" href="styles/monde.css">
<script type="importmap">{"imports":{"three":"./assets/three/three.module.min.js","three/addons/":"./assets/three/addons/"}}</script>
</head>
<body>
<main class="monde" id="monde">
  <canvas id="monde-toile" aria-hidden="true"></canvas>
  <svg id="monde-lien" aria-hidden="true"><path/><path/></svg>
  <h1 class="monde-marque">${esc(nom)}</h1>
  <button class="monde-son" type="button" id="monde-son" aria-pressed="true">Son</button>
  <nav id="choix" aria-label="Choix autour du personnage"><ul></ul><ul></ul></nav>
  <p id="monde-geste">Fais défiler : il s’envole</p>
  <div id="monde-bas">
    <div id="monde-points" role="group" aria-label="Lieux" hidden></div>
    <button type="button" id="monde-retour" hidden>Retour</button>
    <button type="button" id="monde-suite" hidden>Autres danses</button>
  </div>
  <p id="monde-charge" role="status">Chargement…</p>
  <noscript><p class="monde-sans">Active JavaScript pour voir le monde de ${esc(nom)}, ou <a href="releases/${esc(release.folder)}/">écoute ${esc(release.title)}</a>.</p></noscript>
  <div id="monde-eclair" aria-hidden="true"></div>

  <div class="hud">
    <div class="hud-haut">
      <button type="button" id="monde-quitter"><span class="doigt">Retour</span><span class="clavier"><kbd>Échap</kbd>Pause</span></button>
      <button type="button" id="monde-plein" hidden><kbd>P</kbd><span>Plein écran</span></button>
      <p><span id="monde-notes">0</span> notes</p>
    </div>
    <p id="monde-cri" aria-live="polite"></p>
    <p class="hud-aide" id="monde-aide"><span class="clavier">Bouge la <b>souris</b> pour regarder, <b>clique</b> pour tirer. Ramasse <b>3 notes</b> et le boss débarque.</span><span class="doigt">Pouce gauche pour courir, droit pour regarder. Ramasse <b>3 notes</b> et le boss débarque.</span></p>
    <p class="hud-aide vu" id="duel-aide"><span class="clavier">Saute par-dessus les ondes, sors des cercles rouges. Appuie deux fois sur <b>Espace</b> pour voler.</span><span class="doigt">Saute par-dessus les ondes, sors des cercles rouges. Tes tirs vont tout seuls vers lui.</span></p>
    <p class="hud-aide" id="monde-libre" role="status" hidden>Ici, ta souris peut sortir du jeu. <span class="avec-plein">Appuie sur <b>P</b> pour jouer en plein écran. </span><b>A</b> et <b>E</b> tournent aussi la vue.</p>
    <div class="duel-haut" id="monde-duel" hidden><p>Moins Trois</p><div id="duel-barre" role="progressbar" aria-label="Vie de Moins Trois" aria-valuemin="0" aria-valuemax="100"><i id="duel-lent"></i><i id="duel-vie"></i></div></div>
    <p id="duel-coeurs" role="img" hidden></p>
    <div class="duel-fin" id="duel-fin" role="dialog" tabindex="-1" aria-labelledby="duel-titre" hidden><h2 id="duel-titre"></h2><p id="duel-texte"></p><div><button type="button" id="duel-encore"></button><button type="button" id="duel-suite"></button></div></div>
    <div class="hud-act"><button type="button" id="monde-danse"><kbd>F</kbd><span>Danser</span></button><button type="button" id="monde-descendre" hidden><kbd>C</kbd><span>Descendre</span></button><button type="button" id="monde-boule" class="prete"><kbd>G</kbd><span>Boule</span></button><button type="button" id="monde-aura" aria-pressed="false"><kbd>R</kbd><span>Voler</span></button><button type="button" id="monde-saut"><kbd>Espace</kbd><span>Sauter</span></button><button type="button" id="monde-tir"><kbd>Clic</kbd><span>Tirer</span></button></div>
    <div class="viseur" id="monde-viseur" aria-hidden="true" hidden><i></i><i></i><i></i><i></i><b></b></div>
    <div class="duel-fin pause" id="monde-pause" role="dialog" aria-labelledby="pause-titre" hidden><h2 id="pause-titre">Pause</h2>
      <dl><div><dt>Souris</dt><dd>regarder</dd></div><div><dt>Clic</dt><dd>tirer, maintenu : en continu</dd></div><div><dt>G</dt><dd>grosse boule</dd></div><div><dt>ZQSD</dt><dd>courir, Maj pour sprinter</dd></div><div><dt>Espace</dt><dd>sauter, deux fois : voler</dd></div><div><dt>C</dt><dd>descendre en vol</dd></div><div><dt>F</dt><dd>danser</dd></div><div><dt>A, E</dt><dd>tourner la vue au clavier</dd></div></dl>
      <label>Vitesse de la souris <input type="range" id="pause-sens" min="0.3" max="2.5" step="0.1" value="1"></label>
      <div><button type="button" id="pause-reprendre">Reprendre</button><button type="button" id="pause-plein" hidden><span>Plein écran</span></button><button type="button" id="pause-quitter">Quitter le jeu</button></div></div>
    <div class="hud-joy" id="monde-joy"><i></i></div>
  </div>
  <button type="button" id="analytics-settings">Confidentialité</button>
</main>
${panneauMesure}
<script type="application/json" id="monde-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>addEventListener('error',function(){var m=document.getElementById('monde'),c=document.getElementById('monde-charge');if(!m.classList.contains('charge')){c.hidden=false;c.textContent='La 3D ne démarre pas ici. Ouvre le site dans Chrome, Safari ou Firefox à jour.'}},true)</script>
<script src="scripts/consent.js"></script>
<script type="module" src="monde/monde.js"></script>
</body>
</html>
`;
}

const panneauMesure = `<aside class="analytics-panel" id="analytics-panel" aria-labelledby="analytics-heading" hidden>
  <p id="analytics-heading"><strong>Mesure d’audience</strong></p>
  <p>Avec ton accord, KEMCY+3 utilise Google Analytics pour mesurer les visites et les clics vers les plateformes musicales. Aucune publicité personnalisée. Tu peux refuser et continuer à accéder au site, ou modifier ton choix à tout moment.</p>
  <p><a href="https://policies.google.com/privacy?hl=fr" target="_blank" rel="noopener noreferrer">Confidentialité Google</a> · choix conservé 6 mois.</p>
  <div class="analytics-choices">
    <button type="button" id="analytics-deny">Refuser</button>
    <button type="button" id="analytics-allow">Accepter</button>
  </div>
</aside>`;

function page(release, base) {
  const id = site.identity;
  const isActive = release.slug === site.activeRelease;
  const url = isActive && !release.monde ? site.site.url : `${site.site.url}releases/${release.folder}/`; // l'accueil 3D a sa propre adresse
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
</head>
<body data-release="${esc(release.slug)}">
${sprite}

${entete}

<main>
${une}
${release.visualizer ? `
  <section class="wrap section" aria-labelledby="visualizer">
    <div class="section-head"><h2 id="visualizer">${release.visualizer.label ? 'Le clip' : 'Visualizer'}</h2></div>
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

${panneauMesure}

<script src="${base}scripts/consent.js"></script>
<script src="${base}scripts/ui.js"></script>
</body>
</html>
`;
}

// ---------- Écriture ----------
writeFileSync(join(root, 'index.html'), active.monde ? accueil(active) : page(active, ''));
console.log(`index.html → ${active.title} (sortie active)`);
for (const r of site.releases.filter((x) => x.folder && x.theme)) {
  const dir = join(root, 'releases', r.folder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), page(r, '../../'));
  console.log(`releases/${r.folder}/index.html → ${r.title} (page permanente)`);
}
if (warnings.length) console.log('Avertissements :\n- ' + warnings.join('\n- '));
