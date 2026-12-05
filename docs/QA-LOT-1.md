# Contrôle qualité — Lot 1 (architecture + page UH UH)

Date : 5 décembre 2026 · Branche : `refonte-v3` (créée depuis `main` @ 5295f75)
Environnement : Chrome headless (Playwright), serveur local, Lighthouse 12.

## Visuels originaux

- `sha256sum -c docs/visuels-originaux.sha256` : **8/8 identiques** à `main`.
- Aucun fichier supprimé, renommé ou réenregistré. Aucun filtre, effet ou recadrage CSS sur la bannière, la cover, l’avatar ou l’illustration GYOZA. L’avatar est masqué en cercle : seuls les coins roses unis sont hors champ.

## Responsive (360, 390, 768, 1024, 1440 px)

- Aucun débordement horizontal (contrôle automatique de chaque élément).
- Zones cliquables ≥ 44 px, sauf le lien « Confidentialité Google » dans le texte du panneau (lien en ligne, toléré par WCAG 2.5.8).
- Position du bouton « Écouter sur Spotify » depuis le haut de page : 344 px (360), 359 px (390), 516 px (768), 739 px (1440). Il est dans le premier écran à toutes les largeurs.
- Barre d’écoute mobile : apparaît une fois les boutons dépassés, masquée tant que le panneau de consentement est ouvert, inactive au clavier quand elle est cachée.

## Google Analytics (G-B2SLSJ6YWD)

`scripts/consent.js` est **identique, ligne pour ligne,** au script de `main` (vérifié par `diff`).

| Scénario | Résultat |
|---|---|
| Arrivée avec UTM, avant choix | Adresse et UTM conservés, `dataLayer` absent, 0 requête Google, clic sur Spotify : 0 événement |
| Acceptation | 1 seule requête gtag.js, `consent default` (tout refusé) → `update analytics_storage: granted`, 1 seul `config` avec `allow_google_signals: false` et `allow_ad_personalization_signals: false` |
| Clics après acceptation | 1 `kemcy_link_click` par clic, avec les 5 paramètres. Testés : `featured`, `profiles`, `discography`, `game`, `dock` |
| Rechargement après acceptation | 1 seul `config`, 1 seule requête gtag.js : pas de double initialisation |
| Retrait du consentement | `ga-disable` actif, rechargement, `dataLayer` absent |
| Refus direct | 0 requête Google, aucun cookie `_ga`, aucun événement |
| Page permanente `releases/uh-uh/` | Mêmes résultats |

Nouveaux emplacements suivis : `header` (icônes de l’en-tête sur tablette et ordinateur) et `dock` (barre mobile).

## Services tiers

- **YouTube** : plus aucune requête avant le clic sur « Lire » (avant : le lecteur était chargé dès l’arrivée sur la page). Le bandeau affiche la cover locale, pas une miniature YouTube.
- **Icônes** : intégrées dans la page (avant : 15 requêtes vers jsdelivr).
- **Polices** : hébergées sur le site.
- **Seul tiers restant** : `m.media-amazon.com` pour les 4 covers de la discographie, conservées temporairement comme demandé (chargement différé, sans référent). Si une cover ne répond plus, une tuile neutre s’affiche à la place d’une image cassée.

## Lighthouse (page d’accueil)

| | Performance | Accessibilité | Bonnes pratiques | SEO | LCP | CLS |
|---|---|---|---|---|---|---|
| Mobile (4G simulée) | 86 | 100 | 96 | 100 | 4,2 s | 0 |
| Ordinateur | 99 | 100 | 96 | 100 | 0,9 s | 0 |

- « Bonnes pratiques » à 96 : erreurs console dues uniquement aux covers Amazon bloquées dans l’environnement de test.
- LCP mobile : c’est la cover (1000 × 1000, 136 Ko) servie en taille d’origine. Piste en lot 2, sous réserve de ton accord : des copies réduites (500 et 750 px) à côté des originaux intacts, via `srcset`.

## Aperçus de partage

Balises Open Graph et Twitter complètes sur les deux pages : titre, description, image, dimensions, texte alternatif, URL canonique. L’image reste `city-banner.webp` (1800 × 600), comme en production. Limite : au format 3:1, Facebook, WhatsApp et X recadrent vers 1,91:1 ou 2:1, ce qui coupe les bords (mini-carte et Nokia). Le test sur les vrais outils (débogueur de partage Facebook, Card Validator de X) n’est possible qu’une fois la page en ligne.

## Liens

- Vérifiés : les 4 titres Spotify (UH UH 02.12.2026, SORRY 09.07.2026, CROSS 02.04.2026, GAME OVER 12.03.2026), la page artiste Spotify et le jeu GYOZA.
- Non vérifiables depuis l’environnement de test (sites qui bloquent les robots) : SoundCloud (×3), YouTube (×2), Instagram, TikTok. Les adresses sont strictement celles de `main`. Elles seront vérifiées dans un navigateur au lot 2.
- Date de GYOZA inconnue : affichée sans date, placée en fin de discographie.
