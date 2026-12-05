# Changer de single et de direction artistique

Exemple : nouvelle sortie « NOM » (slug `nom`, dossier `nom`).

## 1. Ajouter les visuels sans toucher aux anciens

Crée `releases/nom/` et dépose-y la cover et la bannière **telles que livrées** (WebP conseillé). Ne renomme pas, ne réenregistre pas et ne supprime pas les visuels précédents : leur page d’archive les utilise toujours.

### Copies réduites et image de partage (fichiers dérivés)

Les originaux ne sont jamais modifiés. Les copies sont de **nouveaux fichiers** à côté :

```sh
python3 -c "from PIL import Image; s=Image.open('releases/nom/cover.webp'); [s.resize((w,w), Image.Resampling.LANCZOS).save(f'releases/nom/cover-{w}.webp', 'WEBP', quality=90, method=6) for w in (500, 750)]"
```

Image de partage 1200 × 630 : adapte le texte et les chemins dans `tools/og/og.html`, lance `python3 -m http.server 8766` à la racine, puis `python3 tools/og/render.py releases/nom/og-1200x630.jpg`. La bannière y est posée entière, sans recadrage ni effet.

## 2. Créer le thème

Copie `releases/uh-uh/theme.css` vers `releases/nom/theme.css`, puis remplace les couleurs par des valeurs relevées sur la nouvelle cover :

- `--c-bg`, `--c-surface`, `--c-surface-hover` : fond et surfaces
- `--c-text`, `--c-muted` : texte principal et secondaire (vérifie le contraste, au moins 4,5:1 sur le fond)
- `--c-accent`, `--c-accent-hover`, `--c-on-accent` : bouton d’écoute principal
- `--c-hud-*`, `--c-focus` : petits détails

Seules les variables changent : la mise en page reste dans `styles/base.css`.

## 3. Déclarer la sortie dans `data/site.json`

Ajoute un objet **en tête** de `releases` :

```json
{
  "slug": "nom",
  "folder": "nom",
  "title": "NOM",
  "kind": "Single",
  "date": "AAAA-MM-JJ",
  "subtitle": "Une ligne courte.",
  "cover":  { "src": "releases/nom/cover.webp",  "width": 1000, "height": 1000,
              "variants": [ { "src": "releases/nom/cover-500.webp", "width": 500 }, { "src": "releases/nom/cover-750.webp", "width": 750 } ],
              "alt": "Description de la cover" },
  "banner": { "src": "releases/nom/banner.webp", "width": 1800, "height": 600,  "alt": "Description de la bannière" },
  "share":  { "src": "releases/nom/og-1200x630.jpg", "type": "image/jpeg", "width": 1200, "height": 630, "alt": "Description courte" },
  "hud": { "time": "JJ:MM", "stars": 6, "label": "Nouveau single" },
  "bannerCaption": "Légende de l’interlude",
  "theme": "releases/nom/theme.css",
  "themeColor": "#000000",
  "listen": [
    { "platform": "spotify", "url": "https://open.spotify.com/track/…", "primary": true },
    { "platform": "soundcloud", "url": "https://…" },
    { "platform": "youtube", "url": "https://…" }
  ],
  "visualizer": { "youtubeId": "IDENTIFIANT", "url": "https://youtu.be/IDENTIFIANT" }
}
```

Puis remplace `"activeRelease"` par `"nom"`.

Règles :
- `width` et `height` doivent correspondre aux dimensions réelles de l’image, pour éviter les décalages de mise en page.
- Si une date ou un lien n’est pas connu, mets `null` ou retire la plateforme. N’invente rien.
- `slug` est la valeur envoyée à Google Analytics (`release_slug`) : minuscules et `_` uniquement, et ne la change plus une fois publiée.
- Plateformes reconnues : `spotify`, `soundcloud`, `youtube` (et `instagram`, `tiktok` pour les réseaux).
- `hud` (signature au-dessus du titre : horloge et étoiles, à dériver de la nouvelle cover) et `bannerCaption` (légende de l’interlude) sont facultatifs. Sans `hud`, une étiquette simple « Nouveau single · date » s’affiche.
- `visualizer`, `variants` et `share` sont facultatifs. Sans `share`, la bannière sert d’image de partage.

## 4. Générer et vérifier

```sh
node tools/build.mjs
sha256sum -c docs/visuels-originaux.sha256
python3 -m http.server 8000   # puis http://localhost:8000
```

Ajoute les empreintes des nouveaux visuels à `docs/visuels-originaux.sha256`.

## 5. Publier

Commit sur une branche, prévisualisation, validation, puis fusion vers `main`. GitHub Pages publie `main`.
