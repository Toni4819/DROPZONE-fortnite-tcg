import type { Env } from './auth';

export interface PlayerStateResponse {
  schemaVersion: number;
  profile: {
    name: string;
    avatar: string;
    coins: number;
    boostersOpened: number;
    lastDailyReward?: string;
    createdAt: string;
  };
  collection: Record<string, {
    cosmeticId: string;
    count: number;
    firstObtained: string;
    lastObtained: string;
    favorite: boolean;
  }>;
  history: Array<{
    id: string;
    openedAt: string;
    boosterId: string;
    cards: Array<{ cosmeticId: string; rarity: string }>;
  }>;
  settings: { sound: boolean; reduceMotion: boolean; language: 'fr' };
}

interface ProfileRow {
  display_name: string;
  avatar: string | null;
  coins: number;
  boosters_opened: number;
  last_daily_reward: string | null;
  created_at: string;
}

interface InventoryRow {
  cosmetic_id: string;
  count: number;
  first_obtained: string;
  last_obtained: string;
  favorite: number;
}

interface HistoryRow {
  id: string;
  booster_id: string;
  opened_at: string;
  cards_json: string;
}

export async function ensureProfile(env: Env, user: { id: string; name: string }) {
  const now = new Date().toISOString();
  await env.DB.prepare(`
    INSERT OR IGNORE INTO player_profiles
      (user_id, display_name, avatar, coins, boosters_opened, last_daily_reward, created_at, updated_at)
    VALUES (?, ?, '', 1200, 0, NULL, ?, ?)
  `).bind(user.id, user.name.slice(0, 24) || 'Joueur', now, now).run();
}

export async function loadPlayerState(env: Env, userId: string): Promise<PlayerStateResponse> {
  const [profileResult, inventoryResult, historyResult] = await Promise.all([
    env.DB.prepare(`SELECT display_name, avatar, coins, boosters_opened, last_daily_reward, created_at
      FROM player_profiles WHERE user_id = ?`).bind(userId).first<ProfileRow>(),
    env.DB.prepare(`SELECT cosmetic_id, count, first_obtained, last_obtained, favorite
      FROM player_inventory WHERE user_id = ?`).bind(userId).all<InventoryRow>(),
    env.DB.prepare(`SELECT id, booster_id, opened_at, cards_json
      FROM booster_history WHERE user_id = ? ORDER BY opened_at DESC LIMIT 100`).bind(userId).all<HistoryRow>(),
  ]);

  if (!profileResult) throw new Error('Profil joueur introuvable.');

  const collection: PlayerStateResponse['collection'] = {};
  for (const row of inventoryResult.results ?? []) {
    collection[row.cosmetic_id] = {
      cosmeticId: row.cosmetic_id,
      count: Number(row.count),
      firstObtained: row.first_obtained,
      lastObtained: row.last_obtained,
      favorite: Number(row.favorite) === 1,
    };
  }

  const history: PlayerStateResponse['history'] = (historyResult.results ?? []).map((row) => {
    let cards: Array<{ cosmeticId: string; rarity: string }> = [];
    try {
      const parsed = JSON.parse(row.cards_json);
      if (Array.isArray(parsed)) cards = parsed;
    } catch { /* Une entrée d'historique corrompue est ignorée. */ }
    return { id: row.id, openedAt: row.opened_at, boosterId: row.booster_id, cards };
  });

  return {
    schemaVersion: 1,
    profile: {
      name: profileResult.display_name,
      avatar: profileResult.avatar || '',
      coins: Number(profileResult.coins),
      boostersOpened: Number(profileResult.boosters_opened),
      lastDailyReward: profileResult.last_daily_reward || undefined,
      createdAt: profileResult.created_at,
    },
    collection,
    history,
    settings: { sound: true, reduceMotion: false, language: 'fr' },
  };
}
