# DROPZONE — Fortnite TCG

Application web de collection non officielle construite avec React, TypeScript et Vite. Elle utilise Fortnite-API.com pour le catalogue et les informations Fortnite disponibles.

## Démarrer le projet

Prérequis : Node.js 22.12 ou plus récent.

```bash
npm install
npm run dev
```

Pour construire l'interface :

```bash
npm run build
npm run preview
```

## Fonctionnalités

- Accueil avec statistiques, progression, nouveautés et activité récente.
- Catalogue des cosmétiques, recherche, filtres, tri et pagination.
- Collection personnelle avec doublons, favoris et wishlist (notification quand une carte recherchée est obtenue).
- Un booster par type d'objet (tenues, pioches, emotes, pistes Festival…), même prix et mêmes probabilités.
- Rareté TCG attribuée de façon stable par cosmétique, séparée de la rareté officielle Fortnite.
- Boutique, actualités, carte, playlists et bannières quand les endpoints les renvoient.
- Comptes par adresse e-mail et mot de passe via Better Auth.
- Deux monnaies : les Éclats (ouverture de boosters) et les Couronnes (prestige, fabrication de cartes, gagnées par les succès et le recyclage des doublons).
- Série de connexion quotidienne, quêtes du jour, missions sans limite de temps et succès.
- Amis, cadeaux de doublons, parrainage récompensé, recherche de joueurs (profil et casier) et classement global.
- Compte : pseudo unique modifiable (compte identifié par un UUID), changement d'e-mail et de mot de passe, suppression du compte.
- Interface en français et en anglais, thème clair, sombre ou automatique, musique du salon en fond.
- Progression synchronisée sur le serveur (Cloudflare D1).
- Export JSON des données joueur.

## Architecture de production

- Frontend : React + Vite sur Cloudflare Pages.
- Backend : Cloudflare Pages Functions dans `functions/`.
- Authentification : Better Auth, email + mot de passe.
- Base : Cloudflare D1, liaison `DB`.
- Secret requis : `BETTER_AUTH_SECRET`.

Les actions sensibles (récompense quotidienne, ouverture de booster, débit des coins et génération des tirages) sont exécutées côté serveur. Le navigateur ne peut pas choisir les cartes qu'il reçoit ni modifier directement son solde.

## Déploiement

Le projet Cloudflare Pages est relié à ce dépôt GitHub :

- un push sur `main` déploie en **Production** (base D1 `dropzone-db`) ;
- un push sur toute autre branche crée un déploiement **Preview** (base D1 `dropzone-preview-db`).

Les bindings D1 et le flag `nodejs_compat` sont versionnés dans [`wrangler.toml`](./wrangler.toml). Le secret `BETTER_AUTH_SECRET` reste défini dans le tableau de bord Pages, séparément pour Production et Preview. Les détails (migrations, vérifications avant déploiement) sont dans [`CLAUDE.md`](./CLAUDE.md).

## API Fortnite

Base utilisée : `https://fortnite-api.com`

Documentation : https://dash.fortnite-api.com/

Les endpoints sont regroupés dans `src/data/api.ts`. Certaines routes peuvent être indisponibles ou renvoyer des formes de données différentes ; chaque section affiche un état vide ou une erreur plutôt que d'inventer des objets.

## Données

Les profils, inventaires, historiques, transactions, quêtes, wishlists, notifications, amitiés, cadeaux et parrainages sont stockés dans D1 (schéma : `migrations/`). Les utilisateurs, comptes de connexion, mots de passe hachés et sessions sont gérés par Better Auth dans les tables `user`, `account`, `session` et `verification`. Les préférences (langue, thème, animations, musique) restent locales au navigateur.

La vérification des adresses e-mail et la récupération de mot de passe ne sont pas activées dans cette version : elles nécessitent un fournisseur d'envoi d'e-mails. Les anciennes données `localStorage` du site public ne sont pas automatiquement migrées.

## Raretés et boosters

Les raretés TCG sont calculées de manière déterministe à partir de l'identifiant du cosmétique : une même carte conserve donc sa rareté TCG dans tout le catalogue et dans chaque tirage. Les probabilités des boosters sont centralisées dans `src/data/rarity.ts`. Il s'agit d'une classification propre à DROPZONE et non de la rareté officielle de Fortnite.

## Identité et propriété intellectuelle

DROPZONE est un projet de fan non officiel et n'est ni affilié, ni approuvé, ni sponsorisé par Epic Games. Fortnite et tous les éléments associés appartiennent à leurs ayants droit.
