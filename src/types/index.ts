export type TcgRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic' | 'Exclusive';

export interface Cosmetic {
  id: string;
  name: string;
  description?: string;
  type?: { value?: string; displayValue?: string; backendValue?: string };
  rarity?: { value?: string; displayValue?: string; backendValue?: string };
  series?: { value?: string; image?: string; colors?: string[] };
  set?: { value?: string; text?: string };
  introduction?: { chapter?: string; season?: string; text?: string };
  images?: Record<string, string | undefined>;
  variants?: Array<{ channel?: string; type?: string; options?: Array<{ tag?: string; name?: string; image?: string }> }>;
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

export interface PullRecord {
  id: string;
  openedAt: string;
  boosterId: string;
  cards: Array<{ cosmeticId: string; rarity: TcgRarity }>;
}

export interface PlayerProfile {
  name: string;
  avatar: string;
  coins: number;
  boostersOpened: number;
  lastDailyReward?: string;
  createdAt: string;
}

export interface PlayerState {
  schemaVersion: number;
  profile: PlayerProfile;
  collection: Record<string, OwnedCard>;
  history: PullRecord[];
  settings: { sound: boolean; reduceMotion: boolean; language: 'fr' };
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
