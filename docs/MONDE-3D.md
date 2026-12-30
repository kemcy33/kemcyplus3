# L'accueil 3D

Un seul écran, sans information ni lien musical : on suit le personnage, et les choix flottent de chaque côté de lui.
Actif quand la sortie en cours a un champ `monde` dans `data/site.json` :

- `perso` : modèle du personnage avec ses 31 animations (`monde/perso.glb`, environ 4 Mo). Il est sculpté par `python3 tools/perso/sculpte.py` à partir du squelette `tools/perso/danses.glb` (il faut numpy, scikit-image et fast-simplification). Le visage suit `tools/perso/traits.json` : frange, sourcils, yeux, pupilles, nez et bouche relevés sur la pochette de KOBE. Les jambes sont allongées de 17 % après la sculpture (`ALLONGE`), pour qu'on lise les pas.
- Vraies danses (C-Walk, Jerk, Dougie, Griddy, Running Man, Sturdy, Floss) : `python3 tools/perso/danses.py` les écrit dans `tools/perso/danses_vraies.npz` à 60 images par seconde, que `sculpte.py` ajoute ensuite au modèle. Elles suivent des positions relevées sur chaque image de démonstrations filmées (`tools/perso/poses_danses.npz`, 24 à 30 images par seconde), avec le pied d'appui tenu au sol. Vidéos étudiées : [Dougie, STEEZY](https://www.youtube.com/watch?v=YkOSbXQu3DI) ; [Jerk](https://www.youtube.com/watch?v=5Cz_l1NbK8s), [Running Man](https://www.youtube.com/watch?v=k22Bm2pMyD4) et [Floss](https://www.youtube.com/watch?v=SUz4Jcvb0tw), Jayden Rodrigues ; [C-Walk, JD Dance Tutorial](https://www.youtube.com/watch?v=cRY0MpDinPQ) ; [Griddy](https://www.youtube.com/watch?v=YHZcyw5BKds) ; [Sturdy, Sturdy Off](https://www.youtube.com/watch?v=FG7f_lZfcw4).
- Le nez est un vrai volume, d'après le profil de la pochette de UH UH. Le trait dessiné dessus (`trait_nez`) n'apparaît que de face ; de côté, c'est le contour du nez qui le remplace.
- `iles` : les îles à visiter, dans l'ordre. Leur décor est dans `DECORS` (`monde/decor.js`), leur nom dans `DECOR` (`monde/monde.js`).

La page de la sortie (pochette, écoute, clip, discographie) reste à `releases/<dossier>/`. L'accueil ne pointe pas vers elle pour l'instant.

| Fichier | Rôle |
|---|---|
| `monde/monde.js` | menus, choix autour du personnage, déplacements, caméra, partie libre |
| `monde/heros.js` | rendu du personnage, poses, aura, boule, comète, explosions |
| `monde/tissu.js` | cape et pans de la ceinture : tissus simulés (vent, vol, aura) |
| `monde/decor.js` | ciel, arc-en-ciel, arène, piano, îles |
| `monde/boss.js` | Moins Trois, le boss final : piano à queue vivant, attaques, phases |
| `monde/sons.js` | sons et musique du combat, fabriqués dans la page |

Ajouter un choix : une ligne dans `MENUS` (`nom`, `faire`, et `voir` pour ce qu'il fait quand on vise le choix).

Commandes : cliquer un choix, faire défiler (molette, glisser vers le haut, flèches) pour voler d'une île à l'autre, glisser de côté pour tourner autour de lui, Échap pour revenir. Partie libre : ZQSD, Espace sauter, R aura, puis Espace monter et C descendre (il garde sa hauteur si on ne touche à rien), G boule (maintenu) ou rafale (un coup), F danser, T arrivée.

## Le combat final

Les 21 notes ramassées dans la partie libre lancent le combat contre Moins Trois (`defier()` dans `monde/monde.js`). Le joueur a cinq cœurs (`VIES`). Le boss a trois phases, à 100, 67 et 34 % de sa vie ; il prend plus de dégâts quand sa gueule reste ouverte (« Frappe ! »). Un cœur tombe à chaque changement de phase, et une fois par phase quand il n'en reste que deux au joueur. Quitter le combat remet les 21 notes en place.

Les attaques sont dans `boss.js` : `poing`, `notes`, `balai`, `pluie`, `saut`, `rayon`.

Three.js 0.170.0 est hébergé dans `assets/three/` (licence MIT). `partage.jpg` est l'image qui s'affiche quand on partage le lien.
`node tools/build.mjs` prévient si `monde/perso.glb` manque : ne pas publier sans lui.

# Passer sur kemcy.fr

1. Dans GitHub, dépôt `kemcyplus3`, Settings > Pages > Custom domain : `kemcy.fr`.
2. Chez LWS, zone DNS de kemcy.fr : remplacer les enregistrements A de `@` par 185.199.108.153, 185.199.109.153, 185.199.110.153 et 185.199.111.153, et mettre `www` en CNAME vers `kemcy33.github.io`. Ne pas toucher aux enregistrements MX et TXT (e-mails).
3. Ajouter un fichier `CNAME` contenant `kemcy.fr`, mettre `site.url` à `https://kemcy.fr/` dans `data/site.json`, puis `node tools/build.mjs`.
4. Quand GitHub a créé le certificat : cocher « Enforce HTTPS ».

Ne pas ajouter `CNAME` avant l'étape 2 : l'adresse github.io redirigerait vers la page de LWS.
