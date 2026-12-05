# Contrôle qualité — Lot 2 (finitions et vraies images)

Date : 5 décembre 2026 · Branche : `refonte-v3`, qui contient `main` @ 5295f75 (aucun conflit).

## Ce qui a changé

| Changement | Détail |
|---|---|
| Copies réduites de la cover | `city-cover-500.webp` (500 px, 55 Ko) et `city-cover-750.webp` (750 px, 91 Ko), en WebP qualité 90 à partir de `city-cover.webp`, sans le modifier. Servies via `srcset`/`sizes`. La version 500 alimente aussi le bandeau visualizer et la barre mobile. |
| Image de partage | `releases/uh-uh/og-1200x630.jpg` (199 Ko) : la bannière entière, sans recadrage ni effet, sur le fond nuit, avec l’avatar, le nom et le titre. Gabarit : `tools/og/og.html`. |
| Balises de partage | `og:image` et `twitter:image` pointent vers cette image (JPEG 1200 × 630, avec texte alternatif). Avant : la bannière 3:1, rognée par Facebook, WhatsApp et X. |
| GYOZA | Date du 18.11.2026 et lien Spotify `4haxwyMg7mBeBRs7gbfoDr`. Source : le bouton « Écouter GYOZA » du jeu officiel, puis la page Spotify du titre. Lien principal : Spotify. SoundCloud reste enregistré. |
| Discographie | Dates complètes (jj.mm.aaaa) et tri du plus récent au plus ancien : GYOZA, SORRY, CROSS, GAME OVER. |
| Consentement | Ordinateur et tablette : panneau en bas à gauche, jamais sur les boutons d’écoute. Téléphones de 760 px de haut ou moins (navigateurs intégrés Instagram et TikTok) : panneau en haut. Le texte et le script ne changent pas. |
| Police Archivo | Réduite aux caractères et aux graisses/largeurs utilisées : 90 → 54 Ko. |
| Étiquettes | 12 px à partir de 768 px de large, pour la lisibilité. |

## Visuels originaux

`sha256sum -c docs/visuels-originaux.sha256` : **8/8 OK**. Aucun fichier supprimé ni renommé.

## Contrôle visuel avec les vraies covers

Les 4 covers Amazon ont été chargées dans un vrai navigateur et rendues avec les styles de la discographie, en mobile et sur ordinateur : toutes répondent (HTTP 200, JPEG 354 × 354).

- Sur le fond nuit, les covers très saturées ressortent nettement. L’interface neutre ne leur fait pas concurrence.
- Réserve : en 354 px, ces covers seront un peu floues sur ordinateur à écran haute densité (affichées en environ 260 px). Les originaux en haute définition régleront ce point.

## Liens (vérifiés dans un navigateur)

| Lien | Résultat |
|---|---|
| on.soundcloud.com/TeVHnvZrWE6ciwa9h6 | « UH UH by Kemcy », SoundCloud |
| soundcloud.com/kemcy3/gyoza | « GYOZA by Kemcy » |
| soundcloud.com/kemcy3 | Profil Kemcy |
| youtu.be/K_aob8HiO48 | « KEMCY +3 – UH UH (Official Visualizer) » |
| youtube.com/@_KEMCY | Chaîne KEMCY +3 |
| instagram.com/_kemcy | Kemcy+3 (@_kemcy) |
| tiktok.com/@__kemcy | Profil __kemcy |
| Spotify : UH UH, SORRY, CROSS, GAME OVER, GYOZA, page artiste | OK (lot 1, plus GYOZA ici) |
| s0kush.github.io/kemcy-gyoza | Jeu « Kemcy — Gyoza » |

## Responsive

- Aucun débordement à 360, 390, 768 et 1440 px, sur l’accueil comme sur `releases/uh-uh/`.
- Les boutons d’écoute ne sont jamais masqués par le panneau de consentement, aux tailles 360×640, 375×667, 390×700, 390×844, 414×736, 768×1024, 1024×768 et 1440×900.

## Google Analytics (non-régression)

`scripts/consent.js` n’a pas changé.

| Test | Résultat |
|---|---|
| Avant le choix | Aucune requête Google, aucun `dataLayer`, aucun événement, UTM conservés |
| Après acceptation | 1 seule requête gtag.js et 1 seul `config`, y compris après rechargement |
| Clics | 1 `kemcy_link_click` par clic, `release_slug` correct (`uh_uh`, `artist`, `gyoza`) |
| Refus ou retrait | `ga-disable` actif, aucun cookie `_ga`, aucune requête |
| YouTube | Aucune requête avant le clic sur « Lire » |

## Lighthouse (accueil)

| | Performance | Accessibilité | Bonnes pratiques | SEO | LCP | CLS | Poids |
|---|---|---|---|---|---|---|---|
| Mobile, lot 1 | 86 | 100 | 96 | 100 | 4,2 s | 0 | 733 Ko |
| Mobile, lot 2 | 88 | 100 | 96 | 100 | 3,9 s | 0 | 708 Ko |
| Ordinateur, lot 2 | 99 | 100 | 96 | 100 | 0,8 s | 0 | — |

Sur mobile, le poids restant vient surtout de `city-banner.webp` (197 Ko, affichée sur 390 px) et de `banniere.webp` (249 Ko, chargement différé). Des copies réduites de ces deux images (sans toucher aux originaux) feraient gagner environ 300 Ko. **Non fait : demande ton accord.**

## Limites connues

- Les aperçus de partage réels (débogueur Facebook, aperçu WhatsApp ou X) ne pourront être testés qu’une fois la page en ligne.
- Spotify liste aussi deux sorties absentes du site, « Electron » (2026) et « Xan, nie » (2025). Elles n’ont pas été ajoutées sans ta décision.

## Complément lot 2 (validation du 5 décembre, 16 h 38)

| Changement | Détail |
|---|---|
| Copies réduites | `city-banner-900.webp` (74 Ko), `city-banner-1200.webp` (108 Ko), `banniere-800.webp` (92 Ko), `banniere-1200.webp` (157 Ko), servies via `srcset`. Originaux intacts (8/8 OK). |
| Electron | Ajouté à la discographie : single de KEMCY +3 (même identifiant artiste Spotify `009ev21x0Q0HioE1gIUvhT`), sorti le 27.02.2026, © MAISON DE BOIS, titre `4hR3j86Qbseadxd3NoWvKn`. Cover servie par Spotify (i.scdn.co), comme les covers Amazon en attendant les originaux. |
| Xan, nie | Appartient bien au catalogue : single de KEMCY +3 (même identifiant artiste), sorti le 25.09.2025, © MAISON DE BOIS, titre `3gMsVxZtsSMZbXdsBcr26u`. Placé dans une nouvelle liste « Archives · 2025 », sous la discographie, avec l’emplacement Analytics `archives`. |
| Répétitions de la cover | Le bandeau du visualizer n’affiche plus la cover (c’était sa 3e apparition). Il reste un bouton lecture, le titre et la mention YouTube. |
| Jeu GYOZA | Sur ordinateur, l’illustration passe de 7/12 à 5/12 de la largeur : le bonus ne domine plus la fin de page. |
| Titres | Casse officielle dans les données (« Electron », « Xan, nie »), affichage en capitales par CSS, comme les autres titres. |

Catalogue Spotify complet relevé (même identifiant artiste) : UH UH, GYOZA, SORRY, CROSS, GAME OVER, Electron (2026) ; V4NESS4 P4R4DIS (29.10.2025), GRANOLA (09.10.2025), Xan, nie (2025). **V4NESS4 P4R4DIS et GRANOLA ne sont pas ajoutés** : en attente de ta décision.

Tests rejoués : aucun débordement (360 à 1440 px), boutons d’écoute jamais masqués (8 tailles d’écran), Analytics inchangé (événement `archives` vérifié), Lighthouse mobile 92 / 100 / 96 / 100, LCP 3,3 s, CLS 0, poids 438 Ko (contre 733 Ko au lot 1).
