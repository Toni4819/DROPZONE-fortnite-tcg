# DROPZONE — Fortnite TCG

Application web de collection non officielle construite avec React, TypeScript et Vite. Elle utilise Fortnite-API.com pour afficher les cosmétiques et les informations Fortnite disponibles.

## Démarrer le projet

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Vite affiche ensuite l'adresse locale (généralement `http://localhost:5173`). Pour créer une version de production :

```bash
npm run build
npm run preview
```

## Fonctionnalités présentes

- Accueil avec statistiques, progression, nouveautés et activité récente.
- Catalogue des cosmétiques, recherche, filtres, tri et pagination.
- Collection personnelle avec doublons et favoris.
- Sept boosters gratuits en monnaie virtuelle, avec tirages et animation d'ouverture.
- Rareté TCG attribuée de façon stable par cosmétique, séparée de la rareté officielle Fortnite.
- Boutique, actualités, carte, playlists et bannières quand les endpoints les renvoient.
- Profil local, récompense quotidienne, historique des ouvertures.
- Export/import JSON, réinitialisation et préférences.
- États d'erreur indépendants par endpoint et cache facultatif des petites réponses API.

## Données locales

La progression du joueur est stockée dans `localStorage` sous la clé `dropzone_player_v1`. Aucun backend, compte Epic, système de paiement, IndexedDB ou stockage d'image n'est utilisé. Les images restent chargées depuis les URLs fournies par Fortnite-API.com. Les petites réponses API peuvent être mises en cache localement pendant 15 minutes ; le gros catalogue est conservé en mémoire afin de ne pas saturer le quota `localStorage`.

Le bouton d'actualisation force une nouvelle requête API. En cas d'échec d'un endpoint, les autres sections restent utilisables.

## Raretés et boosters

Les raretés TCG sont calculées de manière déterministe à partir de l'identifiant du cosmétique : une même carte conserve donc sa rareté TCG dans tout le catalogue et dans chaque tirage. Les probabilités des boosters sont centralisées dans `src/data/rarity.ts`. Il s'agit d'une classification propre à DROPZONE et non de la rareté officielle de Fortnite.

## API

Base utilisée : `https://fortnite-api.com`

Documentation : https://dash.fortnite-api.com/

Les endpoints sont regroupés dans `src/data/api.ts`. Certaines routes peuvent être indisponibles ou renvoyer des formes de données différentes ; chaque section affiche un état vide ou une erreur plutôt que d'inventer des objets.

## Identité et propriété intellectuelle

DROPZONE est un projet de fan non officiel et n'est ni affilié, ni approuvé, ni sponsorisé par Epic Games. Fortnite et tous les éléments associés appartiennent à leurs ayants droit.
