# CLAUDE.md — DROPZONE (Fortnite TCG)

Point d'entrée pour toute session Claude Code sur ce dépôt. **Le code est la source de vérité** : si ce document et le code divergent, fais confiance au code et mets ce fichier à jour.

---

## 1. Présentation

DROPZONE est un jeu de collection de cartes (TCG) **non officiel**, construit autour des cosmétiques Fortnite. Ce n'est pas un projet Epic Games. Les joueurs créent un compte (e-mail + mot de passe + pseudo unique, identifié par un UUID), gagnent deux monnaies grâce aux quêtes (**Éclats** pour ouvrir des boosters, **Couronnes** pour le prestige et la fabrication de cartes), ouvrent un booster par catégorie d'objet, collectionnent des cartes (doublons, favoris, wishlist), entretiennent une série de connexion quotidienne, ajoutent des amis, s'offrent des doublons, se parrainent et se comparent dans un classement global. Le catalogue, la boutique, les actualités, la carte et les modes de jeu viennent de l'API publique **Fortnite-API.com** (`https://fortnite-api.com`, langue `fr`).

| Couche | Technologie (versions installées) |
|---|---|
| Frontend | React 19.3 + TypeScript 6.0 + Vite 8 (@vitejs/plugin-react 6), SPA sans routeur, icônes lucide-react |
| Qualité | `tsc -b` (3 projets : app, functions, node) + ESLint 10 (typescript-eslint, react-hooks 7, react-refresh) |
| Hébergement | Cloudflare Pages (projet `dropzone-fortnite-tcg`) |
| Backend | Cloudflare Pages Functions (`functions/`) |
| Base de données | Cloudflare D1 (SQLite), binding `DB` |
| Authentification | Better Auth 1.7.29, e-mail + mot de passe |
| Données de jeu externes | Fortnite-API.com (appelée par le navigateur **et** par le serveur) |

L'interface existe **en français (référence) et en anglais** (`src/i18n/messages.ts`) ; les erreurs serveur sont traduites selon l'en-tête `Accept-Language` (`functions/_shared/messages.ts`). Thème sombre (référence), clair ou auto.

---

## 2. Architecture

```
index.html                      Point d'entrée HTML (script inline : thème/langue avant le bundle)
vite.config.ts                  Config Vite minimale (plugin React uniquement, AUCUN proxy /api)
wrangler.toml                   Config Cloudflare Pages versionnée (bindings D1, nodejs_compat)
scripts/build-light-theme.mjs   Génère src/theme-light.css à partir de src/styles.css
public/_routes.json             Seules les routes /api/* invoquent les Functions
migrations/0001_init.sql        Schéma initial (tables Better Auth + anciennes tables joueur)
migrations/0002_…sql            Recrée les tables joueur (2 monnaies, quêtes, social…) — destructive, voir §8
migrations/0003_battles.sql     Table `battles` (historique des combats) — additive

src/
  main.tsx                      Applique thème/langue puis monte <AuthGate><App/></AuthGate>
  App.tsx                       État global, navigation, pages « simples » (fonctions renderXxx)
  styles.css                    Styles (thème sombre de référence ; lignes longues minifiées + blocs en fin de fichier)
  theme-light.css               GÉNÉRÉ (npm run theme:light), ne pas modifier à la main
  i18n/index.ts                 useI18n() → { t, lang, formatNumber, formatDate }
  i18n/messages.ts              Dictionnaires fr (référence) / en (mêmes clés, vérifié par TS)
  components/
    AuthGate.tsx                Connexion/inscription (pseudo, code de parrainage, ?ref=CODE)
    CosmeticCard.tsx            Carte (repli d'image si une URL échoue)
    CosmeticModal.tsx           Détail : favori, wishlist, recyclage, fabrication, cadeau, vidéo
    QuestsPage.tsx              Série quotidienne, quêtes du jour, missions, succès, parrainage
    SocialPages.tsx             CommunityPage (recherche + amis), LeaderboardPage, PublicProfilePage (casier)
    AccountSettings.tsx         Pseudo/avatar, e-mail, mot de passe, parrainage, suppression du compte
    NotificationsMenu.tsx       Cloche + liste des notifications
    IncomeWidget.tsx            Ravitaillement : compteur en direct (accueil + barre du haut), minuteur propre au composant
    BattlePage.tsx              Combats : choix de l'adversaire, équipe de 3, rediffusion, historique
    BoosterDialog.tsx           Popup booster : contenu, ouverture x1/x5/x10/Tout, révélation booster par booster
    Icon.tsx                    Icônes SVG (lucide-react) : jamais d'emoji ni de glyphe Unicode comme icône
    ui.tsx                      PageHeading, StatCard, SettingToggle, Segmented, ApiEmpty, Avatar, Currency, EmptyNotice
  data/
    catalog.ts                  normaliseCatalog() : /v2/cosmetics → cartes + catégorie (PARTAGÉ)
    boosters.ts                 20 boosters, un par catégorie, même prix, MAX_MULTI_OPEN (PARTAGÉ)
    search.ts                   Recherche normalisée (accents, ponctuation, mots dans le désordre, pertinence)
    rarity.ts                   Raretés TCG, getTcgRarityById(), BOOSTER_ODDS unique (PARTAGÉ)
    economy.ts                  Récompenses de série, recyclage, fabrication, limites, parrainage (PARTAGÉ)
    quests.ts                   Quêtes du jour, missions, succès, dailyQuestIds() (PARTAGÉ)
    combat.ts                   Stats de carte (battleCard), simulateBattle(), récompenses et limites des combats (PARTAGÉ)
    cosmetics.ts                categoryOf() / imagesOf() / imageOf()
    api.ts                      Client Fortnite-API (cache mémoire + localStorage, par langue)
    server.ts                   apiFetch() vers /api/* (cookies, Accept-Language, erreurs { error, code })
    settings.ts                 Réglages locaux (langue, thème, animations) + useSettings()
    auth-client.ts              createAuthClient() + traduction des erreurs Better Auth
    notifications.ts            Texte d'une notification
    media.ts                    URL d'intégration YouTube
    storage.ts                  Cache local de l'état joueur + export JSON
  types/index.ts                Types partagés (Cosmetic, PlayerState, Metrics, PublicProfile…)

functions/
  _shared/auth.ts               Env, createAuth() (UUID, hooks pseudo, changeEmail, deleteUser), fail(), json(), readJson()
  _shared/messages.ts           Messages d'erreur fr/en
  _shared/player-state.ts       ensureProfile(), loadPlayerState() (+ métriques), deleteUserData(), helpers notifications
  _shared/catalog.ts            Catalogue serveur (id → catégorie, cache isolate 10 min), secureRandom()
  api/auth/[[path]].ts          Catch-all /api/auth/* → Better Auth
  api/player.ts                 GET  /api/player
  api/player/*.ts               open-booster, daily-reward, income, favorite, profile, reset, wishlist, recycle, craft,
                                notifications, quests/claim
  api/battles.ts                GET historique / POST combat
  api/social/*.ts               friends (GET/POST), gift, search, user, leaderboard
```

**Code partagé front/back** : les Functions importent `src/data/{catalog,boosters,rarity,economy,quests,combat}.ts` et `src/types`. Ces fichiers doivent rester **purs** (pas de DOM, `window`, `localStorage` ni React). Modifier un prix, une cote, une récompense ou une quête change le comportement du serveur.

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
| `npm run theme:light` | Régénère `src/theme-light.css` — **à lancer après toute modification de couleurs dans `styles.css`** |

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

- **Pas de routeur** : la navigation passe par `activePage` (type `Page` dans `App.tsx`) et `NAV_GROUPS`. La page `player` affiche le profil public d'un autre joueur (`viewedUser`).
- **Pas de librairie d'état** : `useState`/`useCallback`/`useMemo` dans `App`. Les pages simples sont des **fonctions de rendu** (`renderHomePage()`, …) appelées directement — jamais `<HomePage />` déclaré dans `App` (le composant serait recréé à chaque rendu et les champs perdraient le focus). Les pages avec un état propre sont des composants dans `src/components/`.
- **i18n** : toute chaîne visible passe par `t('clé')` (`useI18n()`). Ajouter une clé dans `fr` **et** `en` de `messages.ts` (TypeScript refuse une clé manquante). Les catégories (`cat.<clé>`), raretés (`rarity.<Rareté>`), quêtes (`quest.<id>`) et familles de succès (`ach.<groupe>`) sont traduites par clé.
- **Réglages** (`settings.ts`, `localStorage` `dropzone_settings_v1`, jamais en D1) : langue, thème `auto|light|dark` (appliqué via `data-theme` sur `<html>`), animations réduites, son. Le script inline de `index.html` applique le thème avant le chargement.
- **Thème clair** : `styles.css` est le thème sombre de référence. `theme-light.css` est **généré** : chaque déclaration de couleur est recopiée sous `:root[data-theme=light]` avec des couleurs converties. Après une modification de `styles.css`, lancer `npm run theme:light`.
- **État joueur** : la source de vérité est le serveur (`GET /api/player` via `apiFetch`). Chaque action renvoie l'état complet, appliqué par `receivePlayer()`, qui annonce aussi les nouvelles notifications non lues (toast). Actualisation automatique : état joueur toutes les 90 s (onglet visible), données Fortnite toutes les 15 min.
- Règle `react-hooks/set-state-in-effect` : ne jamais appeler `setState` de façon synchrone dans un `useEffect` ; le faire dans les callbacks `.then`.
- **Données Fortnite** (`fetchAppData(language)`) : 7 endpoints (`/v2/cosmetics`, `/v2/cosmetics/new`, `shop`, `news`, `playlists`, `banners`, `map`) dans la langue de l'utilisateur. `/v2/cosmetics` contient déjà toutes les familles. Les cartes passent par `normaliseCatalog()` (comme côté serveur) : entrées sans nom réel (`"null"`, `"TBD"`) ou sans image écartées, pistes Festival (`title`, `albumArt`) incluses, variantes LEGO de tenues exclues.
- **Vidéos** : l'API ne fournit pas de fichier audio. Les cosmétiques avec `showcaseVideo` ont une vidéo YouTube, visible dans la modale. La fonction « musique du salon » en fond a été retirée (2026-12-02).
- **Icônes** : toujours `<Icon name=… />` (`components/Icon.tsx`, Lucide, licence ISC). Les noms (`IconName`) sont dans `src/types` ; l'icône d'un booster = nom de sa catégorie.
- **Navigation** : barre latérale (liste défilable `.sidebar-scroll`), rail d'icônes entre 701 et 980 px, et sous 700 px une barre d'onglets en bas (`MOBILE_TABS` + bouton Menu qui ouvre toutes les pages).
- **Boosters** : un clic sur un booster ouvre `BoosterDialog` (voir le contenu / ouvrir). Le joueur choisit x1, x5, x10 ou Tout (max finançable, plafonné à `MAX_MULTI_OPEN`), puis touche le booster : une seule requête serveur, puis chaque clic révèle le booster suivant (« Tout révéler » sinon).
- **Pagination** : la page courante est liée à une clé formée des filtres (`pageKey`).
- Les fichiers `.tsx` de `components/` n'exportent que des composants (règle `react-refresh`). Les helpers vont dans `src/data/`.
- **Rareté TCG** : `getTcgRarityById()` est un hash FNV-1a de l'`id`, donc une carte a toujours la même rareté, calculable sans catalogue. Elle est distincte de la rareté officielle Fortnite.
- **Code présent mais non utilisé par l'UI** : `chooseRarity()` (`rarity.ts`, `Math.random`), `loadState()`, `saveState()`, `importState()`, `clearState()` (`storage.ts`). Ne pas les réutiliser pour de la logique de jeu ; ne pas les supprimer sans demande.

---

## 6. Backend (Pages Functions)

- Le routage suit les fichiers de `functions/` : chaque fichier exporte `onRequestGet`, `onRequestPost`, `onRequestPatch` ou `onRequest`, typé `PagesFunction<Env>`.
- Toute route suit le même schéma :
  1. `getAuthenticatedUser(request, env)` ; sinon `fail(request, 'auth_required', 401)`.
  2. Valider le corps avec `readJson<T>()` (champs `unknown`, vérifiés avec `typeof` et des limites de longueur).
  3. Requêtes D1 **paramétrées** (`prepare(...).bind(...)`), jamais de SQL construit avec une entrée utilisateur (le classement choisit une expression dans une table fixe).
  4. Répondre avec `json(data)` (`Cache-Control: no-store`) ou `fail(request, clé, statut)` → `{ error, code }` traduit. Toute route a un `try/catch` : erreur inattendue → `console.error` + `fail(…, 'server_error', 500)`, jamais `error.message`.
- `public/_routes.json` limite l'invocation des Functions à `/api/*`.
- **Limite D1** : le plan gratuit autorise 50 requêtes par invocation (un `batch` compte chaque instruction) et 100 paramètres liés par requête. Les routes restent largement en dessous ; ne pas ajouter de boucles de requêtes non bornées (d'où le recyclage carte par carte). Pour une liste de taille variable, passer un seul paramètre JSON et utiliser `json_each(?)`.

| Route | Comportement |
|---|---|
| `GET /api/player` | `ensureProfile()` puis `{ player, account: { id, email } }`. `player` inclut collection, historique (100), wishlist, notifications (40), quêtes (`daily`, `claimed`, `metrics`) et parrainage. |
| `POST /api/player/open-booster` | `{ boosterId, count? }` (catégorie, 1 à `MAX_MULTI_OPEN`, défaut 1). Pool = cartes de la catégorie (catalogue serveur), cotes `BOOSTER_ODDS`, `crypto.getRandomValues`. Batch atomique à nombre d'instructions constant (listes en JSON via `json_each`, garde `EXISTS` sur la transaction de débit), une ligne d'historique par booster. Réponse `{ results, packs, wishlistHits, player }`. `409` si Éclats insuffisants. |
| `POST /api/player/daily-reward` | Série quotidienne (UTC) : `streak + 1` si la veille a été validée, sinon 1. Récompense `streakReward()` (cycle de 7 jours, J7 = Couronnes). Concurrence optimiste (`WHERE last_daily_reward IS ?`). `409` si déjà validée. |
| `POST /api/player/income` | Ravitaillement : `INCOME` (`economy.ts`), Éclats accumulés depuis la dernière récupération (`wallet_transactions.reason = 'income'`, ou création du profil), plafonnés. Aucun paramètre : le serveur recalcule. Garde `NOT EXISTS` (aucune récupération depuis la lecture) puis crédit avec garde `EXISTS`. `409 income_not_ready` si rien à récupérer. |
| `POST /api/player/quests/claim` | `{ questId }`. Progression recalculée par `loadPlayerState()` ; quête du jour seulement si assignée aujourd'hui. `INSERT OR IGNORE quest_claims` puis crédit chaîné. Déclenche aussi la récompense de parrainage. |
| `POST /api/player/wishlist` | `{ cosmeticId, wished }`. Carte existante, non possédée, 100 max. |
| `POST /api/player/recycle` | Garde 1 exemplaire, crédite `RECYCLE_VALUE[rareté] × doublons` Couronnes. |
| `POST /api/player/craft` | Débite `CRAFT_COST[rareté]` Couronnes pour une carte non possédée. |
| `POST /api/player/notifications` | Marque tout comme lu. |
| `POST /api/player/favorite` | `{ cosmeticId, favorite }` sur une carte possédée. |
| `PATCH /api/player/profile` | `{ username, avatar }` : pseudo `^[A-Za-z0-9_]{3,16}$` unique (insensible à la casse), avatar `''` ou URL https ≤ 500. Synchronise `user.name`. |
| `POST /api/player/reset` | Supprime inventaire et historique. **Soldes, journal et quêtes réclamées conservés** (ne crée jamais de valeur). |
| `GET/POST /api/social/friends` | Liste (amis, reçues, envoyées) / `{ action: request\|accept\|decline\|remove, userId }`. Une demande croisée devient une amitié. |
| `POST /api/social/gift` | `{ friendId, cosmeticId }` : un **doublon** à un ami, 3 par jour (UTC). Notifie le destinataire (+ wishlist). |
| `GET /api/social/search?q=` | Préfixe de pseudo (`LIKE` échappé) ou UUID exact, 20 résultats. |
| `GET /api/social/user?id=` | Profil public + casier (collection, favoris) + relation. |
| `GET /api/social/leaderboard?by=` | `collection`, `boosters`, `prestige` (Couronnes gagnées), `streak` : top 50 + rang du joueur. |
| `GET /api/battles` | 20 derniers combats (équipes, journal des coups, récompense) + bilan `{ wins, losses, draws, rewardedToday }`. |
| `POST /api/battles` | `{ team: [3 cosmeticId possédés], opponent: easy\|normal\|hard\|player, opponentId? }`. Bot : 3 cartes tirées du catalogue selon `BATTLE_BOT_RARITIES` ; joueur : ses 3 cartes les plus puissantes. Combat résolu par le serveur (`simulateBattle` + `crypto.getRandomValues`). Victoire : `BATTLE_REWARDS`, au plus `BATTLE_REWARDED_WINS_PER_DAY` victoires récompensées par jour UTC (limite vérifiée dans l'`INSERT`, crédit gardé par `EXISTS battles`). Réponse `{ battle, player, battles, stats }`. |
| `/api/auth/*` | Better Auth (inscription, connexion, `change-email`, `change-password`, `delete-user`…). |

**Transactions atomiques.** Deux mécanismes, à ne pas casser :
1. **Chaîne `changes() > 0`** : chaque instruction ne s'exécute que si la précédente a modifié une ligne (ex. débit conditionnel `WHERE coins >= price`, puis journal). Réordonner casse la chaîne.
2. **Garde `EXISTS (… id = ?)`** : les écritures suivantes vérifient l'existence d'une ligne créée plus haut dans le batch avec un identifiant connu (historique du booster, cadeau, transaction de fabrication, `quest_claims`, `referrals.reward_id`). Utile quand la chaîne `changes()` serait rompue par une instruction intermédiaire.

**Économie** (`src/data/economy.ts`, `quests.ts`) : les Éclats ne s'obtiennent **que** par la série quotidienne, le ravitaillement (revenu régulier, compteur en direct dans `IncomeWidget.tsx`), les quêtes, les missions et le parrainage (1200 au départ). Les Couronnes viennent des succès, de certaines missions, du 7e jour de série, du parrainage et du recyclage ; elles servent à fabriquer une carte précise. Chaque mouvement est journalisé dans `wallet_transactions` (`currency` = `coins` | `crowns`).

**Parrainage** : le code ne peut être saisi **qu'à l'inscription** (champ `referralCode` envoyé avec `signUp.email`, vérifié dans `databaseHooks.user.create.before` → `REFERRAL_INVALID`, ligne `referrals` créée dans `after`). Il n'existe plus de route pour l'ajouter ensuite. Quand le filleul atteint `REFERRAL.questsRequired` (5) quêtes réclamées, le filleul et le parrain reçoivent chacun 500 Éclats + 25 Couronnes, une seule fois par filleul, **sans limite** de filleuls par parrain.

**Combats** (`src/data/combat.ts`) : stats stables dérivées de l'id (rareté TCG + variation ±20 % attaque/PV + élément Assaut > Tactique > Bouclier > Assaut, ×1,3 / ×0,8). Coups alternés (attaque la plus haute en premier), 10 % de critiques ×1,5, 40 manches max. Les stats sont recopiées dans `battles` pour que la rediffusion reste fidèle.

---

## 7. Authentification (Better Auth)

- Serveur : `createAuth(env, request)` dans `functions/_shared/auth.ts`, une instance **par requête**, `baseURL` = origine de la requête.
- Configuration :
  - `emailAndPassword` (8 à 128 caractères, `autoSignIn`) ; session de 30 jours renouvelée toutes les 24 h ; IP via `cf-connecting-ip` ;
  - **identifiants UUID** : `advanced.database.generateId: () => crypto.randomUUID()` (le mode `'uuid'` de Better Auth suppose une génération côté base que D1 ne fait pas → échec d'inscription) ;
  - `databaseHooks.user.create.before` valide le pseudo (`USERNAME_PATTERN`) et son unicité (erreurs `INVALID_USERNAME`, `USERNAME_TAKEN`) ainsi que le code de parrainage facultatif (`REFERRAL_INVALID`) ; `after` crée le profil joueur et la ligne `referrals` ;
  - `user.changeEmail` sans vérification (pas de fournisseur d'e-mails). Better Auth répond « succès » même si l'adresse est prise (anti-énumération) : le client relit la session pour vérifier ;
  - `user.deleteUser` avec mot de passe ; `beforeDelete` appelle `deleteUserData()` (toutes les tables joueur ; les parrainages où il était parrain gardent la ligne avec `referrer_id = NULL`).
  - `trustedOrigins` = origine courante + `http://localhost:5173` + `http://127.0.0.1:5173`.
- Le compte est identifié par son **UUID** ; le pseudo (`player_profiles.username`, recopié dans `user.name`) est modifiable.
- Client : `authClient` (`src/data/auth-client.ts`), `authErrorMessage()` traduit les codes d'erreur. Les `fetch` vers `/api/*` passent par `apiFetch()` (`credentials: 'include'`).
- **Non activé** : vérification d'e-mail et récupération de mot de passe.
- Toute nouvelle route protégée **doit** appeler `getAuthenticatedUser()` et utiliser `user.id` de la session, jamais un identifiant envoyé par le client (sauf comme *cible* : ami, profil consulté).

---

## 8. Base de données D1

Schéma : `migrations/0001_init.sql` (tables Better Auth) puis `migrations/0002_social_quests_currencies.sql`, qui **supprime et recrée** les tables joueur. Cette migration destructive a été écrite le 2026-12-01 alors que les deux bases étaient vides, avec l'accord explicite du propriétaire ; elle a été appliquée sur **Preview** et **Production** le 2026-12-01 (en Production, un seul profil vierge a été recréé ; le compte existant garde son ancien identifiant non-UUID). Les deux migrations sont suivies dans `d1_migrations`. Les prochaines migrations doivent redevenir additives.

| Table | Rôle | Clés / contraintes |
|---|---|---|
| `user`, `session`, `account`, `verification` | Better Auth (ids UUID pour les nouveaux comptes) | voir `0001` |
| `player_profiles` | Profil, soldes, série | PK `user_id`, `username` UNIQUE `COLLATE NOCASE`, `coins ≥ 0` (1200), `crowns ≥ 0`, `streak`, `best_streak`, `last_daily_reward`, `referral_code` UNIQUE |
| `player_inventory` | Cartes possédées | PK (`user_id`, `cosmetic_id`), `count ≥ 1`, `favorite ∈ {0,1}` |
| `booster_history` | Ouvertures | `booster_id` = catégorie, `cards_json` = `[{cosmeticId, rarity}]` |
| `wallet_transactions` | Journal des deux monnaies | `currency` ∈ (`coins`, `crowns`), `amount` signé, `reason` (`daily_reward`, `income`, `booster:<cat>`, `quest:<id>`, `referral`, `recycle:<id>`, `craft:<id>`, `battle:<adversaire>`) |
| `wishlist` | Cartes recherchées | PK (`user_id`, `cosmetic_id`) |
| `notifications` | `wishlist_hit`, `gift_received`, `friend_request`, `friend_accepted`, `referral_reward` | `actor_id` FK `ON DELETE SET NULL`, `read_at` |
| `quest_claims` | Quêtes réclamées | PK (`user_id`, `quest_id`, `period`) ; `period` = date UTC ou `once` |
| `referrals` | Parrainages | PK `referee_id`, `referrer_id` (SET NULL), `reward_id` UNIQUE |
| `battles` | Combats (migration `0003`) | `opponent_kind` ∈ (`easy`,`normal`,`hard`,`player`), `opponent_id` FK SET NULL, `result` ∈ (`win`,`loss`,`draw`), `team_json`, `opponent_team_json`, `log_json`, `reward_coins`, `reward_crowns` ; index (`user_id`, `created_at`) |
| `friend_requests`, `friendships` | Amis (amitié stockée dans les deux sens) | PK composites |
| `gifts` | Cadeaux envoyés | index (`from_user_id`, `created_at`) pour la limite quotidienne |

- Toutes les tables joueur ont une FK vers `user(id)` ; `deleteUserData()` nettoie aussi explicitement.
- Conventions : tables Better Auth en **camelCase** avec dates INTEGER ; tables DROPZONE en **snake_case** avec dates **ISO-8601 TEXT** (comparaisons de dates par chaîne, ex. `opened_at >= '2026-12-01'`).
- Les `cosmetic_id` ne sont pas des clés étrangères (identifiants Fortnite-API).
- **Progression des quêtes** : pas de compteurs stockés ; `loadPlayerState()` calcule les métriques (`Metrics`) à partir des tables (une requête agrégée).

**Règles de persistance et de migration**
- Toute évolution du schéma passe par un **nouveau** fichier `migrations/000N_<description>.sql`. Ne jamais modifier un fichier déjà appliqué.
- Migrations **additives** par défaut. Pas de `DROP`, de `DELETE` massif ni de recréation de table sans demande explicite et sans plan de sauvegarde.
- Ordre : local (`wrangler d1 migrations apply dropzone-preview-db --local`), puis **Preview**, puis **Production**. Les migrations distantes ne se lancent que sur demande explicite.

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
- Le format des erreurs API est `{ error, code }` (`fail()`).
- Logique métier unique : boosters dans `BOOSTERS`, cotes dans `BOOSTER_ODDS`, rareté dans `getTcgRarityById()`, économie dans `economy.ts`, quêtes dans `quests.ts`, catégories dans `normaliseCatalog()`. Ne pas les dupliquer.
- Les contrats front/back partagent directement `PlayerState`, `PublicProfile`, etc. (`src/types`).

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

- **Le serveur décide, le client affiche.** Le client n'envoie que des intentions (`boosterId`, `questId`, `cosmeticId`, `friendId`, `code`, `username` + `avatar`…). Il n'envoie jamais de solde, de liste de cartes, de rareté, de prix ni de progression de quête : le serveur recalcule tout. Toute nouvelle fonctionnalité qui touche aux coins ou à l'inventaire doit suivre ce modèle.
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

- Aucun test automatisé (les parcours API ont été vérifiés manuellement sur une D1 locale le 2026-12-01).
- Le thème clair est généré automatiquement : certaines zones peuvent demander des retouches manuelles (à ajouter à la fin de `styles.css` avec un sélecteur `:root[data-theme=light] …` : le générateur ignore ces règles, qui s’appliquent telles quelles).
- `App.tsx` reste volumineux ; un découpage plus poussé des pages restantes n'est à faire que sur demande.
- Le classement « collection » et « prestige » utilise des sous-requêtes par joueur : à indexer ou dénormaliser si le nombre de joueurs devient important.
- Les anciennes données `localStorage` (version pré-D1) ne sont pas migrées vers le serveur (README).
