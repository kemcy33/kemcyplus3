# KEMCY+3 — Artist Hub

Site statique publié par GitHub Pages : https://kemcy33.github.io/kemcyplus3/

HTML, CSS et JavaScript natifs. Aucune dépendance, aucun framework. Node 18+ sert uniquement à générer les pages.

## Ce qui est permanent, ce qui change à chaque sortie

| Rôle | Fichier | Change à chaque sortie ? |
|---|---|---|
| Données : identité, sortie active, liens, discographie, réseaux, bonus | `data/site.json` | Oui |
| Couleurs de la sortie (direction artistique) | `releases/<dossier>/theme.css` | Oui (un nouveau fichier par sortie) |
| Mise en page, typographie, composants | `styles/base.css` | Non |
| Consentement et Google Analytics | `scripts/consent.js` | Non (identique au script d’origine) |
| Visualizer au clic, barre d’écoute mobile | `scripts/ui.js` | Non |
| Monde 3D (premier écran jouable), voir `docs/MONDE-3D.md` | `monde/`, `styles/monde.css`, `assets/three/` | Non |
| Génération des pages | `tools/build.mjs`, `tools/icons.mjs` | Non |
| Gabarit de l’image de partage | `tools/og/og.html`, `tools/og/render.py` | Texte à adapter |
| Polices hébergées sur le site (licence OFL) : Big Shoulders Display et Barlow (lot 3). Archivo et Space Mono ne sont plus utilisées et sont conservées en attendant ta validation pour les supprimer. | `assets/fonts/` | Non |
| Pages produites | `index.html`, `releases/<dossier>/index.html` | Générées, ne pas modifier à la main |

## Générer les pages

```sh
node tools/build.mjs
```

Le script refuse de générer une page si une image, un thème ou un lien d’écoute manque. Il affiche aussi des avertissements, par exemple pour une date de sortie inconnue.

## Archives des directions artistiques

Chaque sortie qui possède un dossier, un thème et une bannière obtient sa page permanente `releases/<dossier>/` avec sa propre direction artistique. Quand une nouvelle sortie devient active, la page de l’ancienne reste en ligne telle quelle.

## Documentation

- `docs/CHANGER-DE-SINGLE.md` : procédure pour une nouvelle sortie
- `docs/UTM.md` : convention des liens de campagne et lecture dans GA4
- `docs/QA-LOT-1.md`, `docs/QA-LOT-2.md`, `docs/QA-LOT-3.md` : résultats des tests par lot
- `docs/visuels-originaux.sha256` : empreintes des visuels d’origine (`sha256sum -c docs/visuels-originaux.sha256`)
