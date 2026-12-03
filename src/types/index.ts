/** Nom d'une icône SVG (voir src/components/Icon.tsx). Donnée pure, utilisable côté serveur. */
export type IconName =
  | 'home' | 'booster' | 'quests' | 'collection' | 'wishlist' | 'catalogue' | 'community' | 'leaderboard'
  | 'shop' | 'new' | 'news' | 'map' | 'modes' | 'profile' | 'settings' | 'menu' | 'close' | 'bell' | 'logout'
  | 'search' | 'grid' | 'list' | 'coins' | 'crowns' | 'flame' | 'arrowRight' | 'arrowLeft' | 'external' | 'refresh'
  | 'download' | 'heart' | 'heartOff' | 'star' | 'starOff' | 'lock' | 'check' | 'eye' | 'gift' | 'recycle' | 'hammer' | 'play'
  | 'stop' | 'userPlus' | 'userCheck' | 'sparkle' | 'sparkles' | 'target' | 'unavailable' | 'theme' | 'dice' | 'timer'
  | 'outfit' | 'backpack' | 'pickaxe' | 'glider' | 'emote' | 'emoji' | 'spray' | 'banner' | 'wrap' | 'loadingscreen'
  | 'contrail' | 'music' | 'jamtrack' | 'instrument' | 'vehicle' | 'legokit' | 'shoe' | 'sidekick' | 'aura' | 'bean'
  | 'swords' | 'shield' | 'bot' | 'skull' | 'heartPulse';

export type TcgRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic' | 'Exclusive';

/** Catégorie TCG d'un cosmétique : une catégorie = un booster. */
export type CategoryKey =
  | 'outfit' | 'backpack' | 'pickaxe' | 'glider' | 'emote' | 'emoji' | 'spray' | 'banner'
  | 'wrap' | 'loadingscreen' | 'contrail' | 'music' | 'jamtrack' | 'instrument' | 'vehicle'
  | 'legokit' | 'shoe' | 'sidekick' | 'aura' | 'bean' | 'other';

export interface Cosmetic {
  id: string;
  name: string;
  category: CategoryKey;
  description?: string;
  type?: { value?: string; displayValue?: string; backendValue?: string };
  rarity?: { value?: string; displayValue?: string; backendValue?: string };
  series?: { value?: string; image?: string; colors?: string[] };
  set?: { value?: string; text?: string };
  introduction?: { chapter?: string; season?: string; text?: string };
  images?: Record<string, string | undefined>;
  variants?: Array<{ channel?: string; type?: string; options?: Array<{ tag?: string; name?: string; image?: string }> }>;
  /** Identifiant YouTube de la vidéo de présentation (musiques du salon, emotes…). */
  showcaseVideo?: string;
  added?: string;
  apiSource?: string;
}

export interface OwnedCard {
  cosmeticId: string;
  count: number;
  firstObtained: string;
  lastObtained: string;
  favorite: boolean;
}

export interface PullCard {
  cosmeticId: string;
  rarity: TcgRarity;
}

export interface PullRecord {
  id: string;
  openedAt: string;
  boosterId: string;
  cards: PullCard[];
}

export interface PlayerProfile {
  /** UUID stable du compte (le pseudo peut changer). */
  id: string;
  username: string;
  avatar: string;
  coins: number;
  crowns: number;
  boostersOpened: number;
  lastDailyReward?: string;
  streak: number;
  bestStreak: number;
  referralCode: string;
  createdAt: string;
}

export type MetricKey =
  | 'boostersToday' | 'newCardsToday' | 'wishlistToday' | 'giftsToday' | 'recyclesToday' | 'checkinToday'
  | 'boostersTotal' | 'boosterCategories' | 'uniqueCards' | 'legendaryCards' | 'bestStreak' | 'giftsSent'
  | 'friends' | 'coinsEarned' | 'wishlistCount' | 'crafts' | 'referralsRewarded' | 'hasAvatar' | 'questsClaimed';

export type Metrics = Record<MetricKey, number>;

export type NotificationKind = 'wishlist_hit' | 'gift_received' | 'friend_request' | 'friend_accepted' | 'referral_reward';

export interface PlayerNotification {
  id: string;
  kind: NotificationKind;
  actorId?: string;
  actorName?: string;
  cosmeticId?: string;
  amount?: number;
  createdAt: string;
  read: boolean;
}

export interface ReferralState {
  /** Pseudo du parrain si un code a été saisi à l'inscription. */
  referrerName?: string;
  rewarded: boolean;
  /** Nombre de filleuls récompensés. */
  sponsoredRewarded: number;
  /** Filleuls en cours (code saisi, quêtes pas encore terminées). */
  sponsoredPending: number;
}

export interface QuestState {
  day: string;
  daily: string[];
  /** Clés `questId@période` déjà réclamées. */
  claimed: string[];
  metrics: Metrics;
}

export interface IncomeState {
  /** Début de l'accumulation : dernière récupération, ou création du profil. */
  since: string;
  /** Heure du serveur au moment de la réponse (corrige le décalage d'horloge du client). */
  serverTime: string;
}

export interface PlayerState {
  schemaVersion: number;
  profile: PlayerProfile;
  collection: Record<string, OwnedCard>;
  history: PullRecord[];
  wishlist: Record<string, string>;
  notifications: PlayerNotification[];
  quests: QuestState;
  referral: ReferralState;
  income: IncomeState;
}

export type Language = 'fr' | 'en';
export type ThemeSetting = 'auto' | 'light' | 'dark';

export interface Settings {
  sound: boolean;
  reduceMotion: boolean;
  language: Language;
  theme: ThemeSetting;
}

// ---- Combats ----
export type BattleElement = 'assault' | 'tactic' | 'shield';
export type BattleResult = 'win' | 'loss' | 'draw';
/** Bots (3 difficultés) ou équipe d'un autre joueur. */
export type BattleOpponentKind = 'easy' | 'normal' | 'hard' | 'player';

export interface BattleCard {
  cosmeticId: string;
  rarity: TcgRarity;
  element: BattleElement;
  attack: number;
  health: number;
}

/** Un coup : `side` 0 = joueur, 1 = adversaire ; `from`/`to` = index dans l'équipe. */
export interface BattleEvent {
  round: number;
  side: 0 | 1;
  from: number;
  to: number;
  damage: number;
  crit: boolean;
  ko: boolean;
}

export interface BattleRecord {
  id: string;
  createdAt: string;
  opponent: { kind: BattleOpponentKind; id?: string; name?: string };
  result: BattleResult;
  team: BattleCard[];
  opponentTeam: BattleCard[];
  log: BattleEvent[];
  reward: { coins: number; crowns: number };
}

export interface BattleStats {
  wins: number;
  losses: number;
  draws: number;
  /** Victoires récompensées aujourd'hui (UTC). */
  rewardedToday: number;
}

export interface PublicProfile {
  id: string;
  username: string;
  avatar: string;
  createdAt: string;
  boostersOpened: number;
  streak: number;
  bestStreak: number;
  uniqueCards: number;
  totalCards: number;
  achievements: number;
  collection: Record<string, number>;
  favorites: string[];
  relation: 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';
}

export interface UserSummary {
  id: string;
  username: string;
  avatar: string;
}

export interface ApiResource<T = unknown> {
  data?: T;
  status?: number;
  error?: { message?: string; code?: string };
}

export interface EndpointState {
  loading: boolean;
  error?: string;
  updatedAt?: string;
}

export interface AppData {
  cosmetics: Cosmetic[];
  newCosmetics: Cosmetic[];
  shop: unknown;
  news: unknown;
  playlists: unknown[];
  banners: unknown[];
  map: unknown;
  endpointStates: Record<string, EndpointState>;
  lastRefresh?: string;
}
