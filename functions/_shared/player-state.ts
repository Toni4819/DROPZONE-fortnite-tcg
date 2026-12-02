import type { Env } from './auth';
import type { Metrics, NotificationKind, PlayerState, PullCard } from '../../src/types';
import { REFERRAL, STARTING_COINS, USERNAME_PATTERN } from '../../src/data/economy';
import { dailyQuestIds } from '../../src/data/quests';
import { getTcgRarityById, RARITIES } from '../../src/data/rarity';

// Le contrat renvoyé au client est directement le type partagé PlayerState.
export type PlayerStateResponse = PlayerState;

interface ProfileRow {
  username: string;
  avatar: string | null;
  coins: number;
  crowns: number;
  boosters_opened: number;
  last_daily_reward: string | null;
  streak: number;
  best_streak: number;
  referral_code: string;
  created_at: string;
}

interface InventoryRow {
  cosmetic_id: string;
  count: number;
  first_obtained: string;
  last_obtained: string;
  favorite: number;
}

interface HistoryRow { id: string; booster_id: string; opened_at: string; cards_json: string; }
interface WishlistRow { cosmetic_id: string; added_at: string; }
interface NotificationRow {
  id: string; kind: string; actor_id: string | null; actor_name: string | null; cosmetic_id: string | null;
  amount: number | null; created_at: string; read_at: string | null;
}
interface ClaimRow { quest_id: string; period: string; }
interface MetricsRow {
  boosters_today: number; booster_categories: number; new_cards_today: number; wishlist_today: number;
  wishlist_count: number; gifts_today: number; gifts_sent: number; recycles_today: number; crafts: number;
  coins_earned: number; friends: number; referrals_rewarded: number; quests_claimed: number;
  last_income: string | null;
}
interface ReferralRow { rewarded_at: string | null; referrer_name: string | null; }
interface SponsoredRow { rewarded: number | null; pending: number | null; }

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateReferralCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
}

function sanitizeUsername(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  return cleaned.length >= 3 ? cleaned : `Joueur${cleaned}`.slice(0, 16);
}

/** Crée le profil s'il n'existe pas. Le pseudo vient de Better Auth ; un suffixe est ajouté en cas de collision. */
export async function ensureProfile(env: Env, user: { id: string; name: string }): Promise<void> {
  const existing = await env.DB.prepare('SELECT 1 FROM player_profiles WHERE user_id = ?').bind(user.id).first();
  if (existing) return;
  const base = USERNAME_PATTERN.test(user.name) ? user.name : sanitizeUsername(user.name);
  const now = new Date().toISOString();
  for (let attempt = 0; attempt < 5; attempt++) {
    const suffix = attempt === 0 ? '' : String(Math.floor(1000 + Math.random() * 9000));
    const username = `${base.slice(0, 16 - suffix.length)}${suffix}`;
    const result = await env.DB.prepare(`INSERT OR IGNORE INTO player_profiles
      (user_id, username, avatar, coins, crowns, boosters_opened, streak, best_streak, referral_code, created_at, updated_at)
      VALUES (?, ?, '', ?, 0, 0, 0, 0, ?, ?, ?)`)
      .bind(user.id, username, STARTING_COINS, generateReferralCode(), now, now).run();
    if (result.meta.changes) return;
    const created = await env.DB.prepare('SELECT 1 FROM player_profiles WHERE user_id = ?').bind(user.id).first();
    if (created) return;
  }
  throw new Error('Impossible de créer un pseudo unique.');
}

/** Supprime toutes les données de jeu d'un compte (appelé avant la suppression Better Auth). */
export async function deleteUserData(env: Env, userId: string): Promise<void> {
  const db = env.DB;
  await db.batch([
    // Le parrainage d'un filleul reste « consommé » : on ne supprime pas sa ligne, on oublie le parrain.
    db.prepare('UPDATE referrals SET referrer_id = NULL WHERE referrer_id = ?').bind(userId),
    db.prepare('DELETE FROM referrals WHERE referee_id = ?').bind(userId),
    db.prepare('UPDATE notifications SET actor_id = NULL WHERE actor_id = ?').bind(userId),
    db.prepare('DELETE FROM notifications WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM gifts WHERE from_user_id = ? OR to_user_id = ?').bind(userId, userId),
    db.prepare('DELETE FROM friendships WHERE user_id = ? OR friend_id = ?').bind(userId, userId),
    db.prepare('DELETE FROM friend_requests WHERE from_id = ? OR to_id = ?').bind(userId, userId),
    db.prepare('DELETE FROM quest_claims WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM wishlist WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM booster_history WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM player_inventory WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM player_profiles WHERE user_id = ?').bind(userId),
  ]);
}

/**
 * Notifications « wishlist » pour les cartes reçues, puis retrait de la wishlist.
 * `guardSql` est une condition EXISTS qui n'est vraie que si l'opération principale a réussi.
 */
export function wishlistHitStatements(env: Env, userId: string, cosmeticIds: string[], guardSql: string, guardParams: unknown[], now: string): D1PreparedStatement[] {
  const ids = [...new Set(cosmeticIds)];
  if (!ids.length) return [];
  // Liste passée en un seul paramètre JSON : D1 limite le nombre de paramètres liés par requête (100).
  const list = JSON.stringify(ids);
  return [
    env.DB.prepare(`INSERT INTO notifications (id, user_id, kind, cosmetic_id, created_at)
      SELECT lower(hex(randomblob(16))), w.user_id, 'wishlist_hit', w.cosmetic_id, ?
      FROM wishlist w WHERE w.user_id = ? AND w.cosmetic_id IN (SELECT value FROM json_each(?)) AND ${guardSql}`)
      .bind(now, userId, list, ...guardParams),
    env.DB.prepare(`DELETE FROM wishlist WHERE user_id = ? AND cosmetic_id IN (SELECT value FROM json_each(?)) AND ${guardSql}`)
      .bind(userId, list, ...guardParams),
  ];
}

export function notificationStatement(env: Env, userId: string, kind: NotificationKind, actorId: string | null, cosmeticId: string | null, amount: number | null, guardSql: string, guardParams: unknown[], now: string): D1PreparedStatement {
  return env.DB.prepare(`INSERT INTO notifications (id, user_id, kind, actor_id, cosmetic_id, amount, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${guardSql}`)
    .bind(crypto.randomUUID(), userId, kind, actorId, cosmeticId, amount, now, ...guardParams);
}

export async function loadPlayerState(env: Env, userId: string): Promise<PlayerStateResponse> {
  const db = env.DB;
  const day = new Date().toISOString().slice(0, 10);
  const [profileResult, inventoryResult, historyResult, wishlistResult, notificationsResult, claimsResult, metricsResult, referralResult, sponsoredResult] = await db.batch([
    db.prepare(`SELECT username, avatar, coins, crowns, boosters_opened, last_daily_reward, streak, best_streak, referral_code, created_at
      FROM player_profiles WHERE user_id = ?`).bind(userId),
    db.prepare(`SELECT cosmetic_id, count, first_obtained, last_obtained, favorite FROM player_inventory WHERE user_id = ?`).bind(userId),
    db.prepare(`SELECT id, booster_id, opened_at, cards_json FROM booster_history WHERE user_id = ? ORDER BY opened_at DESC LIMIT 100`).bind(userId),
    db.prepare(`SELECT cosmetic_id, added_at FROM wishlist WHERE user_id = ?`).bind(userId),
    db.prepare(`SELECT n.id, n.kind, n.actor_id, p.username AS actor_name, n.cosmetic_id, n.amount, n.created_at, n.read_at
      FROM notifications n LEFT JOIN player_profiles p ON p.user_id = n.actor_id
      WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 40`).bind(userId),
    db.prepare(`SELECT quest_id, period FROM quest_claims WHERE user_id = ? AND (period = 'once' OR period = ?)`).bind(userId, day),
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM booster_history WHERE user_id = ?1 AND opened_at >= ?2) AS boosters_today,
      (SELECT COUNT(DISTINCT booster_id) FROM booster_history WHERE user_id = ?1) AS booster_categories,
      (SELECT COUNT(*) FROM player_inventory WHERE user_id = ?1 AND first_obtained >= ?2) AS new_cards_today,
      (SELECT COUNT(*) FROM wishlist WHERE user_id = ?1 AND added_at >= ?2) AS wishlist_today,
      (SELECT COUNT(*) FROM wishlist WHERE user_id = ?1) AS wishlist_count,
      (SELECT COUNT(*) FROM gifts WHERE from_user_id = ?1 AND created_at >= ?2) AS gifts_today,
      (SELECT COUNT(*) FROM gifts WHERE from_user_id = ?1) AS gifts_sent,
      (SELECT COUNT(*) FROM wallet_transactions WHERE user_id = ?1 AND reason LIKE 'recycle:%' AND created_at >= ?2) AS recycles_today,
      (SELECT COUNT(*) FROM wallet_transactions WHERE user_id = ?1 AND reason LIKE 'craft:%') AS crafts,
      (SELECT COALESCE(SUM(amount), 0) FROM wallet_transactions WHERE user_id = ?1 AND currency = 'coins' AND amount > 0) AS coins_earned,
      (SELECT COUNT(*) FROM friendships WHERE user_id = ?1) AS friends,
      (SELECT COUNT(*) FROM referrals WHERE referrer_id = ?1 AND rewarded_at IS NOT NULL) AS referrals_rewarded,
      (SELECT COUNT(*) FROM quest_claims WHERE user_id = ?1) AS quests_claimed,
      (SELECT MAX(created_at) FROM wallet_transactions WHERE user_id = ?1 AND reason = 'income') AS last_income`).bind(userId, day),
    db.prepare(`SELECT r.rewarded_at, p.username AS referrer_name FROM referrals r
      LEFT JOIN player_profiles p ON p.user_id = r.referrer_id WHERE r.referee_id = ?`).bind(userId),
    db.prepare(`SELECT SUM(rewarded_at IS NOT NULL) AS rewarded, SUM(rewarded_at IS NULL) AS pending
      FROM referrals WHERE referrer_id = ?`).bind(userId),
  ]);

  const profile = (profileResult.results as ProfileRow[] | undefined)?.[0];
  if (!profile) throw new Error('Profil joueur introuvable.');

  const collection: PlayerState['collection'] = {};
  let legendaryCards = 0;
  const legendaryIndex = RARITIES.indexOf('Legendary');
  for (const row of (inventoryResult.results ?? []) as InventoryRow[]) {
    collection[row.cosmetic_id] = {
      cosmeticId: row.cosmetic_id,
      count: Number(row.count),
      firstObtained: row.first_obtained,
      lastObtained: row.last_obtained,
      favorite: Number(row.favorite) === 1,
    };
    if (RARITIES.indexOf(getTcgRarityById(row.cosmetic_id)) >= legendaryIndex) legendaryCards++;
  }

  const history: PlayerState['history'] = ((historyResult.results ?? []) as HistoryRow[]).map((row) => {
    let cards: PullCard[] = [];
    try {
      const parsed: unknown = JSON.parse(row.cards_json);
      if (Array.isArray(parsed)) cards = parsed as PullCard[];
    } catch { /* Une entrée d'historique corrompue est ignorée. */ }
    return { id: row.id, openedAt: row.opened_at, boosterId: row.booster_id, cards };
  });

  const wishlist: PlayerState['wishlist'] = {};
  for (const row of (wishlistResult.results ?? []) as WishlistRow[]) wishlist[row.cosmetic_id] = row.added_at;

  const notifications: PlayerState['notifications'] = ((notificationsResult.results ?? []) as NotificationRow[]).map((row) => ({
    id: row.id,
    kind: row.kind as NotificationKind,
    actorId: row.actor_id ?? undefined,
    actorName: row.actor_name ?? undefined,
    cosmeticId: row.cosmetic_id ?? undefined,
    amount: row.amount ?? undefined,
    createdAt: row.created_at,
    read: Boolean(row.read_at),
  }));

  const m = ((metricsResult.results ?? []) as MetricsRow[])[0];
  const metrics: Metrics = {
    boostersToday: Number(m?.boosters_today ?? 0),
    newCardsToday: Number(m?.new_cards_today ?? 0),
    wishlistToday: Number(m?.wishlist_today ?? 0),
    giftsToday: Number(m?.gifts_today ?? 0),
    recyclesToday: Number(m?.recycles_today ?? 0),
    checkinToday: profile.last_daily_reward === day ? 1 : 0,
    boostersTotal: Number(profile.boosters_opened),
    boosterCategories: Number(m?.booster_categories ?? 0),
    uniqueCards: Object.keys(collection).length,
    legendaryCards,
    bestStreak: Number(profile.best_streak),
    giftsSent: Number(m?.gifts_sent ?? 0),
    friends: Number(m?.friends ?? 0),
    coinsEarned: Number(m?.coins_earned ?? 0),
    wishlistCount: Number(m?.wishlist_count ?? 0),
    crafts: Number(m?.crafts ?? 0),
    referralsRewarded: Number(m?.referrals_rewarded ?? 0),
    hasAvatar: profile.avatar ? 1 : 0,
    questsClaimed: Number(m?.quests_claimed ?? 0),
  };

  const referral = ((referralResult.results ?? []) as ReferralRow[])[0];
  const sponsored = ((sponsoredResult.results ?? []) as SponsoredRow[])[0];
  const accountAgeDays = (Date.now() - new Date(profile.created_at).getTime()) / 86_400_000;

  // La série est rompue si la dernière connexion date d'avant-hier ou plus.
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const streakAlive = profile.last_daily_reward === day || profile.last_daily_reward === yesterday;

  return {
    schemaVersion: 2,
    profile: {
      id: userId,
      username: profile.username,
      avatar: profile.avatar || '',
      coins: Number(profile.coins),
      crowns: Number(profile.crowns),
      boostersOpened: Number(profile.boosters_opened),
      lastDailyReward: profile.last_daily_reward || undefined,
      streak: streakAlive ? Number(profile.streak) : 0,
      bestStreak: Number(profile.best_streak),
      referralCode: profile.referral_code,
      createdAt: profile.created_at,
    },
    collection,
    history,
    wishlist,
    notifications,
    quests: {
      day,
      daily: dailyQuestIds(userId, day),
      claimed: ((claimsResult.results ?? []) as ClaimRow[]).map((row) => `${row.quest_id}@${row.period}`),
      metrics,
    },
    referral: {
      referrerName: referral ? referral.referrer_name ?? undefined : undefined,
      rewarded: Boolean(referral?.rewarded_at),
      canEnter: !referral && accountAgeDays <= REFERRAL.windowDays,
      sponsoredRewarded: Number(sponsored?.rewarded ?? 0),
      sponsoredPending: Number(sponsored?.pending ?? 0),
    },
    // Ravitaillement : accumulation depuis la dernière récupération (ou la création du profil).
    income: { since: m?.last_income || profile.created_at, serverTime: new Date().toISOString() },
  };
}
