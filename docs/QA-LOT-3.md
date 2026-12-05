# Contrôle qualité — Lot 3 (direction « Flyer rage »)

Date : 5 décembre 2026 · Direction B choisie parmi les trois explorations (A Fanzine nuit, B Flyer rage, C Écran Nokia).

## Changements

| Élément | Avant (lot 2) | Lot 3 |
|---|---|---|
| Typographie | Archivo + Space Mono | Big Shoulders Display (titres, repères), Barlow (texte), licence OFL, hébergées sur le site (73 Ko) |
| Premier écran | Bannière, puis identité, titre, écoute, cover : même scène deux fois | Identité, signature HUD, titre, écoute, cover : la scène n’apparaît qu’une fois |
| Bannière | En tête de page | Interlude « +3 City · l’univers de UH UH », entière et sans recadrage, entre le visualizer et la discographie, en chargement différé |
| Signature | Étiquette « Nouveau single · 02.12.2026 » | HUD relevé sur la cover : horloge 02:12 (date de sortie), six étoiles bleu HUD, « Nouveau single ». Définie dans `data/site.json` (`hud`), lue aussi par les lecteurs d’écran (« Nouveau single, sorti le 2 décembre 2026 ») |
| Ordinateur | Titre et écoute en haut de colonne | Alignés sur le bas de la cover |

## Résultats

- Visuels originaux : 8/8 identiques (`sha256sum -c docs/visuels-originaux.sha256`).
- Aucun débordement à 360, 390, 768 et 1440 px. Le titre « UH UH » tient dans sa colonne de 360 à 1440 px.
- Bouton « Écouter sur Spotify », bas du bouton depuis le haut de page : 373 px à 390 de large (415 px au lot 2), 644 px à 1440 de large.
- Le panneau de consentement ne masque les boutons d’écoute à aucune des 8 tailles d’écran testées.
- Google Analytics : script inchangé. Rien avant l’accord, un seul `config`, un événement par clic (`featured`, `profiles`, `discography`, `game`, `dock`), refus et retrait opérationnels, aucune requête YouTube avant le clic.
- Lighthouse mobile : 94 / 100 / 96 / 100, LCP 2,9 s, CLS 0,009, 443 Ko. Ordinateur : 100 / 100 / 96 / 100, LCP 0,6 s. « Bonnes pratiques » à 96 uniquement à cause des covers externes bloquées dans l’environnement de test.

## Hors périmètre, en attente

- Image de partage `og-1200x630.jpg` régénérée en typographie Flyer rage (validé le 5 décembre), avec la signature HUD. Bannière toujours entière, sans recadrage. Empreinte mise à jour dans `docs/visuels-derives.sha256`.
- V4NESS4 P4R4DIS et GRANOLA restent hors du site (droits des visuels à vérifier).
- Les polices Archivo et Space Mono ne sont plus chargées. Les fichiers sont conservés tant que leur suppression n’est pas validée.
