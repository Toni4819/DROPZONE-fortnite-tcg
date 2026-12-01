# CLAUDE.md — DROPZONE (Fortnite TCG)

Point d'entrée pour toute session Claude Code sur ce dépôt. **Le code est la source de vérité** : si ce document et le code divergent, fais confiance au code et mets ce fichier à jour.

---

## 1. Présentation

DROPZONE est un jeu de collection de cartes (TCG) **non officiel**, construit autour des cosmétiques Fortnite. Ce n'est pas un projet Epic Games. Les joueurs créent un compte (e-mail + mot de passe), reçoivent des coins, ouvrent des boosters, collectionnent des cartes (avec doublons et favoris) et récupèrent une récompense quotidienne. Le catalogue, la boutique, les actualités, la carte et les modes de jeu viennent de l'API publique **Fortnite-API.com** (`https://fortnite-api.com`, langue `fr`).

| Couche | Technologie (versions installées) |
|---|---|
| Frontend | React 19.3 + TypeScript 6.0 + Vite 8 (@vitejs/plugin-react 6), SPA sans routeur |
| Qualité | `tsc -b` (3 projets : app, functions, node) + ESLint 10 (typescript-eslint, react-hooks 7, react-refresh) |
| Hébergement | Cloudflare Pages (projet `dropzone-fortnite-tcg`) |
| Backend | Cloudflare Pages Functions (`functions/`) |
| Base de données | Cloudflare D1 (SQLite), binding `DB` |
| Authentification | Better Auth 1.7.29, e-mail + mot de passe |
| Données de jeu externes | Fortnite-API.com (appelée par le navigateur **et** par le serveur) |

L'interface et les messages d'erreur sont **en français**.

---

## 2. Architecture

```
index.html                      Point d'entrée HTML (lang="fr", polices Google)
vite.config.ts                  Config Vite minimale (plugin React uniquement, AUCUN proxy /api)
wrangler.toml                   Config Cloudflare Pages versionnée (bindings D1, nodejs_compat)
tsconfig.json                   Références : tsconfig.app.json (src, DOM),
                                tsconfig.functions.json (functions, @cloudflare/workers-types),
                                tsconfig.node.json (vite.config.ts)
eslint.config.js                ESLint flat config (règles distinctes front / functions)
.node-version                   Node 22 pour le build Cloudflare Pages
public/_routes.json             Seules les routes /api/* invoquent les Functions
migrations/0001_init.sql        Schéma D1 complet (Better Auth + données joueur)

src/
  main.tsx                      Monte <AuthGate><App/></AuthGate>
  App.tsx                       Toute l'application (état, navigation, pages internes)
  styles.css                    Styles globaux (quelques lignes très longues, minifiées)
  components/
    AuthGate.tsx                Écran connexion/inscription ; affiche App si session valide
    CosmeticCard.tsx            Carte d'un cosmétique (composant uniquement)
  data/
    auth-client.ts              createAuthClient() de better-auth/react (même origine)
    api.ts                      Client Fortnite-API (cache mémoire + localStorage)
    cosmetics.ts                Helpers categoryOf() / imageOf()
    boosters.ts                 Définition des 7 boosters (PARTAGÉ avec le backend)
    rarity.ts                   Raretés TCG, getTcgRarity(), BOOSTER_ODDS (PARTAGÉ avec le backend)
    storage.ts                  Cache localStorage de l'état joueur + export JSON
  types/index.ts                Types partagés (Cosmetic, PlayerState, OwnedCard, …)

functions/
  _shared/auth.ts               Env, createAuth(), getAuthenticatedUser(), json(), readJson()
  _shared/player-state.ts       ensureProfile(), loadPlayerState() → PlayerStateResponse
  api/auth/[[path]].ts          Catch-all /api/auth/* → handler Better Auth
  api/player.ts                 GET   /api/player
  api/player/open-booster.ts    POST  /api/player/open-booster
  api/player/daily-reward.ts    POST  /api/player/daily-reward
  api/player/favorite.ts        POST  /api/player/favorite
  api/player/profile.ts         PATCH /api/player/profile
  api/player/reset.ts           POST  /api/player/reset
```

**Code partagé front/back** : `functions/api/player/open-booster.ts` importe `src/data/boosters.ts`, `src/data/rarity.ts` et `src/types`. Ces fichiers doivent rester **purs** (pas de DOM, `window`, `localStorage` ni React) : ils tournent aussi dans le runtime Workers. Modifier un prix, une cote ou la formule de rareté change le comportement du serveur.

---

## 3. Installation

Prérequis : Node.js ≥ 22.12 (`engines` dans `package.json`, exigé par Vite 8). Wrangler est une devDependency : les scripts utilisent la version installée localement.

```bash
npm install
```

Le propriétaire **ne fait pas de développement local** : tout se teste sur les déploiements Preview de Cloudflare Pages (voir §13). Ne pas mettre en place d'outillage de dev local sans demande.

---

## 4. Commandes (`package.json`)

| Commande | Effet |
|---|---|
**Vérifications locales (sans effet distant), à lancer après toute modification :**

| Commande | Effet |
|---|---|
| `npm run check` | `typecheck` + `lint` |
| `npm run typecheck` | `tsc -b` sur les 3 projets (frontend, Functions, vite.config) |
| `npm run lint` | `eslint .` |
| `npm run build` | `tsc -b && vite build` → `dist/` (c'est aussi la commande de build de Cloudflare Pages) |
| `npm run cf:check` | Compile les Pages Functions avec `nodejs_compat`, sans rien déployer |

**Autres commandes :**

| Commande | Effet |
|---|---|
| `npm run dev` / `npm run preview` | Vite seul (frontend, **sans** API ni D1 : la connexion ne fonctionne pas). |
| `npm run cf:dev` | `wrangler pages dev dist` avec une D1 **locale** simulée (vide) et sans secret. Non utilisé par le propriétaire. |
| `npm run db:migrations:list:preview` / `…:prod` | Liste les migrations appliquées sur la base distante. ⚠️ Peut créer la table de suivi `d1_migrations` à la première exécution. |
| `npm run db:migrate:preview` / `db:migrate:prod` | **Applique** les migrations sur la base distante. **Uniquement sur demande explicite**, Preview avant Prod. |
| `npm run deploy` | Build + `wrangler pages deploy` (déploiement manuel). **Uniquement sur demande explicite** ; le flux normal est le push Git (§13). |

Pas de tests automatisés pour l'instant.

---

## 5. Frontend

- **Pas de routeur** : la navigation passe par `activePage` (state dans `App.tsx`), avec un `switch` sur `home`, `boosters`, `collection`, `catalogue`, `new`, `shop`, `news`, `map`, `modes`, `profile` et `settings`. Le menu est défini dans `NAV_GROUPS`.
- **Pas de librairie d'état** : seulement `useState`/`useCallback`/`useMemo` dans `App`. Les pages (`HomePage`, `BoostersPage`, `ShopPage`, `NewsPage`, `MapPage`, `ModesPage`, `ProfilePage`, `SettingsPage`) sont des fonctions déclarées **dans** `App` et utilisent directement son état. Les petits composants de présentation (`PageHeading`, `StatCard`, `SettingToggle`, `ApiEmpty`, `CosmeticModal`) sont en bas du fichier.
- **État joueur** :
  - La source de vérité est le serveur. `fetchPlayerState()` (fonction de module) appelle `GET /api/player`. Au montage, `loadPlayer()` l'exécute ; `syncPlayer()` (bouton « Réessayer ») remet d'abord les états de chargement à zéro.
  - Règle `react-hooks/set-state-in-effect` : ne jamais appeler `setState` de façon synchrone dans un `useEffect`. Les `setState` d'un chargement se font dans les callbacks `.then`. Les états initiaux (`loading`, `playerLoading`) valent déjà `true`.
  - Chaque action sensible (booster, récompense quotidienne, reset) remplace `player` par l'état renvoyé par le serveur.
  - `storage.ts` garde une **copie locale** (`localStorage` clé `dropzone_player_v1`) qui sert de cache d'affichage et de stockage des **réglages** (son, animations réduites). Les réglages ne sont **pas** stockés en D1 : le serveur renvoie toujours des valeurs par défaut, et le client les écrase avec les réglages locaux.
  - Le pseudo et l'avatar sont modifiés en local (`updatePlayer`) puis envoyés par `saveProfile()` → `PATCH /api/player/profile`.
- **Données Fortnite** :
  - `fetchAppData()` (`src/data/api.ts`) appelle en parallèle 13 endpoints : cosmétiques (`/v2/cosmetics`, `br`, `new`, `tracks`, `instruments`, `cars`, `lego`, `lego/kits`), `shop`, `news`, `playlists`, `banners` et `map`.
  - Les cosmétiques sont dédupliqués par `id`.
  - Cache : mémoire avec un TTL de 15 min, plus `localStorage` (préfixe `dropzone_api_v1_`) pour les petites réponses (< 850 000 caractères). Les gros catalogues ne sont jamais persistés.
  - Chaque endpoint a son propre état (`endpointStates`) : une section en échec affiche un état vide ou une erreur au lieu d'inventer des données.
- **Pagination** : la page courante est liée à une clé formée des filtres (`pageKey`). Elle revient donc à 1 dès qu'un filtre change, sans effet.
- Les fichiers `.tsx` de `components/` n'exportent que des composants (règle `react-refresh`). Les helpers vont dans `src/data/`.
- **Rareté TCG** : `getTcgRarity()` est un hash FNV-1a de l'`id`, donc une même carte a toujours la même rareté. Elle est distincte de la rareté officielle Fortnite.
- **Code présent mais non utilisé par l'UI** : `chooseRarity()` (`rarity.ts`, utilise `Math.random`) ainsi que `importState()` et `clearState()` (`storage.ts`) sont des restes de la version 100 % localStorage. Ne pas les réutiliser pour de la logique de jeu ; ne pas les supprimer sans demande.

---

## 6. Backend (Pages Functions)

- Le routage suit les fichiers de `functions/` : chaque fichier exporte `onRequestGet`, `onRequestPost`, `onRequestPatch` ou `onRequest`, typé `PagesFunction<Env>` (type global de `@cloudflare/workers-types`).
- Les erreurs inattendues (500/502) sont loggées avec `console.error` et renvoient un message générique : ne jamais renvoyer `error.message` au client.
- `public/_routes.json` limite l'invocation des Functions à `/api/*`. Tout le reste est servi en statique.
- Toute route joueur suit le même schéma :
  1. `getAuthenticatedUser(request, env)` ; si l'utilisateur n'est pas connecté, renvoyer `401 { error }`.
  2. Valider le corps avec `readJson<T>()`. Les champs sont typés `unknown`, puis vérifiés avec `typeof` et des limites de longueur.
  3. Faire des requêtes D1 paramétrées (`prepare(...).bind(...)`), **jamais** de SQL construit par concaténation.
  4. Répondre avec `json(data, status)`, qui ajoute `Cache-Control: no-store`. Les erreurs ont la forme `{ error: string }` (en français).

| Route | Comportement |
|---|---|
| `GET /api/player` | `ensureProfile()` (crée le profil avec 1200 coins si absent), puis renvoie `{ player, account: { id, name, email } }`. |
| `POST /api/player/open-booster` | Corps `{ boosterId }`. Booster cherché dans `BOOSTERS`. Catalogue Fortnite récupéré **côté serveur** (`/v2/cosmetics?language=fr`, cache en mémoire de l'isolate, 10 min). Tirage avec `crypto.getRandomValues`. Écriture en un seul `DB.batch()` (voir ci-dessous). Renvoie `409` si les coins sont insuffisants, `502` si Fortnite-API échoue. |
| `POST /api/player/daily-reward` | +150 coins si `last_daily_reward` ≠ date du jour (**UTC**, `toISOString().slice(0,10)`). La condition est dans le `WHERE` de l'`UPDATE`, ce qui la rend idempotente. Le crédit et la ligne `wallet_transactions` (`reason = 'daily_reward'`) sont écrits dans un même `DB.batch()`, avec le même mécanisme `changes() > 0`. Renvoie `409` si déjà récupérée. |
| `POST /api/player/favorite` | Corps `{ cosmeticId: string ≤100, favorite: boolean }`. Ne modifie qu'une carte possédée (`404` sinon). |
| `PATCH /api/player/profile` | Corps `{ name: 1–24 caractères, avatar: '' ou URL https ≤500 }`. |
| `POST /api/player/reset` | Supprime l'inventaire et l'historique et remet `boosters_opened` à 0. **Le solde et `wallet_transactions` sont conservés volontairement** (empêche de créer des coins). |
| `/api/auth/*` | Délégué à Better Auth (`auth.handler`). |

**Transaction d'ouverture de booster** (`open-booster.ts`). C'est un point critique : ne pas réordonner les requêtes sans comprendre la chaîne.
1. `UPDATE player_profiles SET coins = coins - price … WHERE coins >= price` : le débit n'a lieu que si le solde suffit.
2. Chaque `INSERT` suivant (wallet, inventaire, historique) est conditionné par `WHERE changes() > 0`, c'est-à-dire par le succès de la requête **précédente** dans le batch. Si le débit échoue, rien d'autre n'est écrit.
3. Ensuite, `batch[0].meta.changes !== 1` → réponse `409`.

---

## 7. Authentification (Better Auth)

- Serveur : `createAuth(env, request)` dans `functions/_shared/auth.ts`. Une instance est créée **par requête**, avec `baseURL` égal à l'origine de la requête.
- Configuration actuelle :
  - `emailAndPassword` activé, mot de passe de 8 à 128 caractères, `autoSignIn: true` ;
  - session de 30 jours, renouvelée toutes les 24 h ;
  - IP lue dans `cf-connecting-ip` ;
  - `trustedOrigins` = origine courante + `http://localhost:5173` + `http://127.0.0.1:5173`.
- Better Auth reçoit directement `env.DB` comme base de données, avec ses tables `user`, `session`, `account` et `verification`. Les mots de passe sont hachés par Better Auth dans `account.password`.
- Client : `src/data/auth-client.ts` utilise `createAuthClient()` sans `baseURL`, donc la même origine. `AuthGate` utilise `authClient.useSession()`, `signUp.email`, `signIn.email` (`rememberMe: true`) puis `window.location.reload()`. La déconnexion passe par `authClient.signOut` dans `App.tsx`.
- Les sessions passent par un cookie géré par Better Auth. Les `fetch` vers `/api/player*` utilisent `credentials: 'include'`.
- **Non activé** : vérification d'e-mail et récupération de mot de passe (pas de fournisseur d'e-mails). La table `verification` existe mais n'est pas utilisée par ces flux.
- Toute nouvelle route protégée **doit** appeler `getAuthenticatedUser()` et utiliser `user.id` venant de la session, jamais un identifiant envoyé par le client.

---

## 8. Base de données D1

Schéma unique : `migrations/0001_init.sql`. Il utilise `CREATE TABLE/INDEX IF NOT EXISTS`, ce qui permet de le rejouer sans erreur. Le 2026-12-01, les 8 tables étaient présentes sur `dropzone-db` **et** `dropzone-preview-db`. `0001` a été appliqué manuellement, sans passer par `wrangler d1 migrations` : la première exécution de `db:migrate:*` rejouera donc `0001` (sans effet grâce aux `IF NOT EXISTS`) et l'enregistrera dans `d1_migrations`.

| Table | Rôle | Clés / contraintes |
|---|---|---|
| `user` | Utilisateurs Better Auth | PK `id`, `email` unique |
| `session` | Sessions Better Auth | `token` unique, FK `userId` → `user` ON DELETE CASCADE |
| `account` | Identifiants (mot de passe haché) | FK `userId`, unique (`providerId`, `accountId`) |
| `verification` | Jetons Better Auth | index `identifier` |
| `player_profiles` | Profil, solde, compteur | PK/FK `user_id`, `coins ≥ 0` (défaut 1200), `boosters_opened ≥ 0`, `last_daily_reward` (YYYY-MM-DD) |
| `player_inventory` | Cartes possédées | PK (`user_id`, `cosmetic_id`), `count ≥ 1`, `favorite ∈ {0,1}` |
| `booster_history` | Ouvertures | PK `id`, `cards_json` = `[{cosmeticId, rarity}]` (JSON texte) |
| `wallet_transactions` | Journal des mouvements de coins | `amount` signé, `reason` (`daily_reward`, `booster:<id>`) |

- Toutes les tables joueur ont une FK vers `user(id)` avec `ON DELETE CASCADE`.
- Conventions de nommage : les tables Better Auth sont en **camelCase** avec des dates en INTEGER. Les tables DROPZONE sont en **snake_case** avec des dates **ISO-8601 en TEXT**.
- Les `cosmetic_id` ne sont pas des clés étrangères : ils désignent des identifiants Fortnite-API externes.
- `loadPlayerState()` ne lit que les 100 dernières entrées d'historique. La table elle-même n'est pas purgée.

**Règles de persistance et de migration**
- Toute évolution du schéma passe par un **nouveau** fichier `migrations/000N_<description>.sql`. Ne jamais modifier `0001_init.sql` une fois appliqué.
- Les migrations doivent être **additives** (`ADD COLUMN` avec défaut, nouvelles tables ou index). Pas de `DROP`, de `DELETE` massif ni de recréation de table sans demande explicite et sans plan de sauvegarde.
- Si tu modifies une table Better Auth, vérifie la compatibilité avec la version de `better-auth` installée.
- Les migrations s'appliquent d'abord en local, puis sur **Preview**, puis sur **Production**. Les migrations distantes ne se lancent que sur demande explicite.

---

## 9. Cloudflare

La configuration est versionnée dans **`wrangler.toml`**. Elle a été générée depuis la configuration réelle du projet avec `wrangler pages download config`. **Une fois ce fichier présent, il fait foi** : les bindings et flags se modifient ici, pas dans le tableau de bord.

| | Production (branche `main`) | Preview (toutes les autres branches) |
|---|---|---|
| Section `wrangler.toml` | `[env.production]` | premier niveau |
| Base D1 (binding `DB`) | `dropzone-db` (`f3324983-…`) | `dropzone-preview-db` (`2ce8d796-…`) |
| Secret (tableau de bord) | `BETTER_AUTH_SECRET` | `BETTER_AUTH_SECRET` (valeur distincte recommandée) |

- Site : https://dropzone-fortnite-tcg.pages.dev/ ; projet Pages `dropzone-fortnite-tcg`, **relié à GitHub** (`Toni4819/DROPZONE-fortnite-tcg`).
- `compatibility_flags = ["nodejs_compat"]` est **requis** par Better Auth (`node:async_hooks`, `node:crypto`) ; il est hérité par les deux environnements. Avant l'ajout de `wrangler.toml`, aucun flag n'était configuré, et l'API répondait pourtant correctement.
- Les bindings (`d1_databases`) **ne sont pas hérités** : tout nouveau binding doit être déclaré au premier niveau **et** dans `[env.production]`.
- Les IDs de base ne sont pas des secrets. Les secrets ne vont **jamais** dans `wrangler.toml`.
- `.node-version` (22) fixe la version de Node utilisée par le build Pages, compatible avec Vite 8.

---

## 10. Variables d'environnement et secrets

| Nom | Où | Usage |
|---|---|---|
| `DB` | Binding D1 déclaré dans `wrangler.toml` | `env.DB` dans toutes les Functions et dans Better Auth |
| `BETTER_AUTH_SECRET` | Secret chiffré Pages (tableau de bord, Production + Preview) | Signature des sessions et cookies Better Auth (`functions/_shared/auth.ts`) |

- Le frontend n'utilise **aucune** variable `VITE_*` ni `import.meta.env`. Toute variable `VITE_*` est intégrée au bundle public, elle ne doit donc **jamais** contenir de secret.
- Le type `Env` dans `functions/_shared/auth.ts` doit refléter chaque binding ou secret ajouté.

---

## 11. Conventions de développement

- **TypeScript strict** (`strict`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`). Utiliser `import type` pour les types. Pas de `any` : préférer `unknown` puis un rétrécissement avec `typeof`, comme dans les Functions existantes.
- TypeScript reste en **6.0** : typescript-eslint ne supporte pas encore TS ≥ 6.1 / 7. Ne monte pas de version sans vérifier ses `peerDependencies`.
- Avec TS 6, l'option `types` est explicite dans chaque tsconfig (`vite/client` pour le front, `@cloudflare/workers-types` pour les Functions). Ne pas mélanger les types DOM et Workers.
- `npm run check` et `npm run build` doivent passer **sans erreur** avant de considérer une tâche terminée.
- Style existant : guillemets simples, points-virgules, indentation de 2 espaces, fonctions courtes. Les composants React sont des fonctions dans des fichiers `.tsx`, avec un export par défaut pour le composant principal. Les messages utilisateur et les commentaires sont en français.
- `App.tsx` et `styles.css` contiennent de très longues lignes : utilise des modifications ciblées avec `Edit` et des chaînes uniques. Ne reformate pas tout le fichier.
- Les contrats front/back doivent rester alignés : `PlayerStateResponse` (`functions/_shared/player-state.ts`) ↔ `PlayerState` (`src/types/index.ts`), et le format `{ error }` des réponses.
- Logique métier unique : prix et cartes par booster dans `BOOSTERS`, cotes dans `BOOSTER_ODDS`, rareté dans `getTcgRarity()`. Ne pas les dupliquer.

### Règles impératives pour toute modification

- Toujours examiner le code existant avant de modifier un fichier.
- Ne jamais réécrire entièrement un fichier lorsqu'une petite modification suffit.
- Ne jamais supprimer une fonctionnalité existante sans demande explicite.
- Ne pas remplacer une architecture existante simplement par préférence personnelle.
- Éviter les dépendances supplémentaires lorsqu'elles ne sont pas nécessaires.
- Respecter les types TypeScript et éviter `any` sans raison valable.
- Ne pas dupliquer inutilement du code ou la logique métier.
- Garder le frontend et le backend cohérents.
- Toute opération sensible concernant les monnaies, les cartes, les boosters ou les récompenses doit être validée côté serveur.
- Ne jamais faire confiance aux valeurs envoyées par le client pour les données sensibles.
- Préserver les données des utilisateurs et éviter les migrations destructrices.
- Ne jamais exposer de secrets dans le frontend ou dans le dépôt Git.
- Ne jamais mettre `BETTER_AUTH_SECRET` dans une variable `VITE_`, dans D1 ou dans le code source.
- Ne jamais committer `.dev.vars` ou des secrets.
- Vérifier les conséquences d'une modification sur Production et Preview.
- Ne jamais déployer ou exécuter une migration distante sans demande explicite.

---

## 12. Sécurité

- **Le serveur décide, le client affiche.** Le client n'envoie que des intentions : `boosterId`, `cosmeticId` + `favorite`, ou `name` + `avatar`. Il n'envoie jamais de solde, de liste de cartes, de rareté ou de prix. Toute nouvelle fonctionnalité qui touche aux coins ou à l'inventaire doit suivre ce modèle.
- Aléatoire de jeu : uniquement `crypto.getRandomValues` côté serveur. Jamais `Math.random`, et jamais de tirage côté client.
- Les mouvements de coins doivent être **atomiques** (`DB.batch`, ou condition dans le `WHERE`) et **journalisés** dans `wallet_transactions`. La contrainte `CHECK (coins >= 0)` est un filet de sécurité, pas une validation.
- Les endpoints de réinitialisation ou d'administration ne doivent jamais pouvoir créer de la valeur (voir le commentaire de `reset.ts`).
- Valider chaque entrée : type, longueur, format (URL `https:` pour l'avatar). Utiliser des requêtes paramétrées.
- Les réponses API qui contiennent des données joueur doivent utiliser `json()` (en-tête `no-store`).
- Avant tout commit, vérifier que `.dev.vars`, `.env*` et `.wrangler/` ne sont pas suivis par Git (`git status`).

---

## 13. Déploiement

Le flux normal passe par l'**intégration Git** de Cloudflare Pages. Le build Pages exécute `npm run build` et publie `dist/` avec `functions/`.

1. Vérifier en local : `npm run check`, `npm run build` et `npm run cf:check`.
2. Travailler sur une **branche** (jamais directement sur `main`), puis la pousser : Pages crée un déploiement **Preview** branché sur `dropzone-preview-db`. Tester sur l'URL de preview.
3. Si le schéma change : `npm run db:migrate:preview` **avant** de tester la preview, puis `npm run db:migrate:prod` **avant** de fusionner dans `main`. **Uniquement sur demande explicite.**
4. Fusionner dans `main` (ou pousser sur `main`) : déploiement **Production** automatique.
5. Pousser, fusionner ou déployer : **uniquement sur demande explicite**. `npm run deploy` (Wrangler direct) reste possible, mais n'est pas le flux standard.

---

## Points connus à surveiller (non corrigés)

- Aucun test automatisé.
- `daily-reward`, `favorite`, `profile` et `reset` n'ont pas de `try/catch` : une erreur D1 produit une page 500 de Cloudflare au lieu d'un JSON `{ error }`. Le front affiche alors un message générique.
- Les pages sont des fonctions déclarées dans `App` (`App.tsx` fait environ 360 lignes très longues). Un découpage en fichiers serait possible, mais c'est un refactor à ne faire que sur demande.
- Les anciennes données `localStorage` (version pré-D1) ne sont pas migrées vers le serveur (README).
