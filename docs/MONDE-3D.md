# Le monde 3D (premier écran jouable)

Actif quand la sortie en cours a un champ `monde` dans `data/site.json` :

- `perso` : modèle du personnage avec ses 28 danses (`monde/perso.glb`, environ 3 Mo). Il est sculpté par `python3 tools/perso/sculpte.py` à partir du squelette `tools/perso/danses.glb` (il faut numpy, scikit-image et fast-simplification)
- `iles` : les `slug` des sons, un par île. Un nouveau slug sans décor dédié affiche simplement sa cover ; les décors sont dans `DECORS`, dans `monde/monde.js`.

Le terrain, le piano, le panier et les décors sont construits par `monde/monde.js`. Three.js 0.170.0 est hébergé dans `assets/three/` (licence MIT).
Les liens « Écouter » du monde envoient le même événement `kemcy_link_click` que le reste du site, avec `link_placement: monde`.

Pouvoirs et rendu du personnage : `monde/heros.js` (poses, aura, boule, comète, explosions). Commandes au clavier : R aura, Espace sauter ou voler, G boule (maintenu) ou rafale (un coup), E panier, F danser, T arrivée.

`node tools/build.mjs` prévient si `monde/perso.glb` manque : ne pas publier sans lui.

# Passer sur kemcy.fr

1. Dans GitHub, dépôt `kemcyplus3`, Settings > Pages > Custom domain : `kemcy.fr`.
2. Chez LWS, zone DNS de kemcy.fr : remplacer les enregistrements A de `@` par 185.199.108.153, 185.199.109.153, 185.199.110.153 et 185.199.111.153, et mettre `www` en CNAME vers `kemcy33.github.io`. Ne pas toucher aux enregistrements MX et TXT (e-mails).
3. Ajouter un fichier `CNAME` contenant `kemcy.fr`, mettre `site.url` à `https://kemcy.fr/` dans `data/site.json`, puis `node tools/build.mjs`.
4. Quand GitHub a créé le certificat : cocher « Enforce HTTPS ».

Ne pas ajouter `CNAME` avant l'étape 2 : l'adresse github.io redirigerait vers la page de LWS.
