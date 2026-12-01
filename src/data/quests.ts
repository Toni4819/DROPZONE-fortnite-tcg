import type { MetricKey, Metrics } from '../types';

// Quêtes, missions et succès. PARTAGÉ avec le backend : le serveur vérifie la progression
// (calculée à partir de la base) avant de verser une récompense.

export type QuestKind = 'daily' | 'mission' | 'achievement';

export interface QuestDefinition {
  id: string;
  kind: QuestKind;
  metric: MetricKey;
  target: number;
  reward: { coins: number; crowns: number };
  /** Famille de succès (paliers) ; sert aussi de clé de traduction. */
  group?: string;
}

function quest(id: string, kind: QuestKind, metric: MetricKey, target: number, coins: number, crowns = 0, group?: string): QuestDefinition {
  return { id, kind, metric, target, reward: { coins, crowns }, group };
}

export const DAILY_QUESTS: QuestDefinition[] = [
  quest('d_open_1', 'daily', 'boostersToday', 1, 60),
  quest('d_open_3', 'daily', 'boostersToday', 3, 150),
  quest('d_new_3', 'daily', 'newCardsToday', 3, 100),
  quest('d_checkin', 'daily', 'checkinToday', 1, 40),
  quest('d_wishlist', 'daily', 'wishlistToday', 1, 50),
  quest('d_gift', 'daily', 'giftsToday', 1, 100),
  quest('d_recycle', 'daily', 'recyclesToday', 1, 60),
];

export const MISSIONS: QuestDefinition[] = [
  quest('m_first_booster', 'mission', 'boostersTotal', 1, 100),
  quest('m_avatar', 'mission', 'hasAvatar', 1, 50),
  quest('m_wishlist_5', 'mission', 'wishlistCount', 5, 100),
  quest('m_friend', 'mission', 'friends', 1, 200),
  quest('m_gift', 'mission', 'giftsSent', 1, 150),
  quest('m_open_10', 'mission', 'boostersTotal', 10, 300),
  quest('m_categories_5', 'mission', 'boosterCategories', 5, 400, 5),
  quest('m_craft', 'mission', 'crafts', 1, 200),
  quest('m_streak_7', 'mission', 'bestStreak', 7, 500, 10),
  quest('m_unique_100', 'mission', 'uniqueCards', 100, 500, 10),
  quest('m_categories_all', 'mission', 'boosterCategories', 20, 1500, 30),
  quest('m_referral', 'mission', 'referralsRewarded', 1, 300, 10),
];

function tiers(group: string, metric: MetricKey, steps: Array<[number, number]>): QuestDefinition[] {
  return steps.map(([target, crowns]) => quest(`a_${group}_${target}`, 'achievement', metric, target, 0, crowns, group));
}

export const ACHIEVEMENTS: QuestDefinition[] = [
  ...tiers('boosters', 'boostersTotal', [[10, 5], [50, 15], [100, 30], [500, 75], [1000, 150]]),
  ...tiers('coins', 'coinsEarned', [[1000, 5], [10000, 20], [50000, 50], [250000, 100]]),
  ...tiers('unique', 'uniqueCards', [[50, 10], [250, 30], [1000, 100], [5000, 300]]),
  ...tiers('legendary', 'legendaryCards', [[1, 10], [10, 30], [50, 100]]),
  ...tiers('streak', 'bestStreak', [[7, 10], [30, 50], [100, 150]]),
  ...tiers('gifts', 'giftsSent', [[1, 5], [10, 20], [50, 50]]),
  ...tiers('friends', 'friends', [[1, 5], [5, 15], [20, 40]]),
];

export const ALL_QUESTS: QuestDefinition[] = [...DAILY_QUESTS, ...MISSIONS, ...ACHIEVEMENTS];

export function findQuest(id: string): QuestDefinition | undefined {
  return ALL_QUESTS.find((item) => item.id === id);
}

export function questPeriod(definition: QuestDefinition, day: string): string {
  return definition.kind === 'daily' ? day : 'once';
}

export function claimKey(definition: QuestDefinition, day: string): string {
  return `${definition.id}@${questPeriod(definition, day)}`;
}

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
}

/** 3 quêtes du jour par joueur, déterministes (même résultat côté client et serveur). */
export function dailyQuestIds(userId: string, day: string): string[] {
  const boosterQuest = hash(`${userId}|${day}|open`) % 2 === 0 ? 'd_open_1' : 'd_open_3';
  const others = DAILY_QUESTS.filter((item) => !item.id.startsWith('d_open_'))
    .map((item) => ({ id: item.id, score: hash(`${userId}|${day}|${item.id}`) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 2)
    .map((item) => item.id);
  return [boosterQuest, ...others];
}

export function questProgress(definition: QuestDefinition, metrics: Metrics): number {
  return Math.min(definition.target, Math.max(0, metrics[definition.metric] ?? 0));
}

export function isQuestComplete(definition: QuestDefinition, metrics: Metrics): boolean {
  return (metrics[definition.metric] ?? 0) >= definition.target;
}

export function emptyMetrics(): Metrics {
  return {
    boostersToday: 0, newCardsToday: 0, wishlistToday: 0, giftsToday: 0, recyclesToday: 0, checkinToday: 0,
    boostersTotal: 0, boosterCategories: 0, uniqueCards: 0, legendaryCards: 0, bestStreak: 0, giftsSent: 0,
    friends: 0, coinsEarned: 0, wishlistCount: 0, crafts: 0, referralsRewarded: 0, hasAvatar: 0, questsClaimed: 0,
  };
}

/** Quêtes actuellement réclamables (pour les badges de l'interface). */
export function claimableCount(userId: string, day: string, metrics: Metrics, claimed: string[]): number {
  const done = new Set(claimed);
  const daily = new Set(dailyQuestIds(userId, day));
  return ALL_QUESTS.filter((item) => (item.kind !== 'daily' || daily.has(item.id))
    && !done.has(claimKey(item, day)) && isQuestComplete(item, metrics)).length;
}
