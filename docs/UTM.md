# Liens de campagne (UTM)

Les UTM sont lus par Google Analytics 4 sur l’adresse de la page, au chargement, **uniquement si le visiteur a accepté**. Le site ne réécrit jamais l’adresse, donc les liens de campagne existants continuent de fonctionner.

## Convention

| Paramètre | Valeur | Exemple |
|---|---|---|
| `utm_source` | réseau d’origine | `instagram`, `tiktok`, `youtube`, `snapchat` |
| `utm_medium` | type de placement | `social` (bio, story), `video`, `paid` |
| `utm_campaign` | slug de la sortie (identique à `release_slug`) | `uh_uh` |
| `utm_content` | emplacement précis | `bio`, `story`, `post`, `comment_pin` |

Exemples :

```
https://kemcy33.github.io/kemcyplus3/?utm_source=instagram&utm_medium=social&utm_campaign=uh_uh&utm_content=bio
https://kemcy33.github.io/kemcyplus3/?utm_source=tiktok&utm_medium=social&utm_campaign=uh_uh&utm_content=bio
```

Pour pointer vers la page permanente d’une sortie (utile une fois qu’elle n’est plus active) :

```
https://kemcy33.github.io/kemcyplus3/releases/uh-uh/?utm_source=instagram&utm_medium=social&utm_campaign=uh_uh&utm_content=story
```

## Identifier le single concerné

- **Visite** : `utm_campaign` (source de trafic de la session) et le chemin de la page (`/kemcyplus3/` ou `/kemcyplus3/releases/uh-uh/`).
- **Clic vers une plateforme** : événement `kemcy_link_click` avec `release_slug` (`uh_uh`, `sorry`…), `destination_platform`, `link_placement` (`featured`, `dock`, `visualizer`, `discography`, `profiles`, `header`, `game`), `link_kind` et `link_url`.

Rapport conseillé dans GA4 : Explorer → Exploration libre, dimension « Campagne de session » × dimensions personnalisées `release_slug` et `link_placement`, métrique « Nombre d’événements » filtrée sur `kemcy_link_click`. Ces paramètres doivent être déclarés une fois en dimensions personnalisées (portée Événement) dans Admin → Définitions personnalisées.
