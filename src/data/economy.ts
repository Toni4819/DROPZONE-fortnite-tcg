import type { TcgRarity } from '../types';

// Règles économiques. PARTAGÉ avec le backend : le serveur applique ces valeurs, le client les affiche.
// - coins (« Éclats ») : monnaie de jeu, sert à ouvrir des boosters.
// - crowns (« Couronnes ») : monnaie de prestige, gagnée par les succès, les séries et le recyclage ;
//   elle sert à fabriquer une carte précise (comme la poussière arcanique de Hearthstone).

export const STARTING_COINS = 1200;

/** Récompense de connexion quotidienne selon le jour de la série (cycle de 7 jours). */
export const STREAK_REWARDS: Array<{ coins: number; crowns: number }> = [
  { coins: 100, crowns: 0 },
  { coins: 120, crowns: 0 },
  { coins: 140, crowns: 0 },
  { coins: 160, crowns: 0 },
  { coins: 180, crowns: 0 },
  { coins: 220, crowns: 0 },
  { coins: 300, crowns: 10 },
];

export function streakReward(streakDay: number): { coins: number; crowns: number } {
  return STREAK_REWARDS[(Math.max(1, streakDay) - 1) % STREAK_REWARDS.length];
}

/**
 * Ravitaillement : des Éclats s'accumulent avec le temps depuis la dernière récupération
 * (palier toutes les `intervalMinutes`), jusqu'à un plafond. Récupérer remet le compteur à zéro.
 */
export const INCOME = {
  intervalMinutes: 10,
  coinsPerTick: 10,
  /** Plafond : 48 paliers = 8 h = 480 Éclats. */
  maxTicks: 48,
};

export interface IncomeStatus {
  ticks: number;
  coins: number;
  full: boolean;
  /** Millisecondes avant le prochain palier (0 si le plafond est atteint). */
  msToNextTick: number;
  /** Millisecondes avant le plafond (0 s'il est atteint). */
  msToFull: number;
  /** Avancement du palier en cours, entre 0 et 1. */
  tickProgress: number;
}

/** Calcul pur, identique côté serveur et client. */
export function incomeStatus(sinceMs: number, nowMs: number): IncomeStatus {
  const interval = INCOME.intervalMinutes * 60_000;
  const elapsed = Math.max(0, nowMs - sinceMs);
  const ticks = Math.min(INCOME.maxTicks, Math.floor(elapsed / interval));
  const full = ticks >= INCOME.maxTicks;
  return {
    ticks,
    coins: ticks * INCOME.coinsPerTick,
    full,
    msToNextTick: full ? 0 : interval - (elapsed % interval),
    msToFull: full ? 0 : INCOME.maxTicks * interval - elapsed,
    tickProgress: full ? 1 : (elapsed % interval) / interval,
  };
}

/** Couronnes rendues pour chaque exemplaire en double recyclé. */
export const RECYCLE_VALUE: Record<TcgRarity, number> = {
  Common: 1, Uncommon: 2, Rare: 4, Epic: 10, Legendary: 25, Mythic: 60, Exclusive: 150,
};

/** Couronnes nécessaires pour fabriquer une carte. */
export const CRAFT_COST: Record<TcgRarity, number> = {
  Common: 40, Uncommon: 80, Rare: 200, Epic: 500, Legendary: 1200, Mythic: 3000, Exclusive: 7500,
};

export const GIFT_DAILY_LIMIT = 3;
export const WISHLIST_MAX = 100;
export const FRIENDS_MAX = 200;

export const REFERRAL = {
  /** Quêtes que le filleul doit réclamer pour débloquer la récompense. */
  questsRequired: 5,
  /** Délai pour saisir un code après la création du compte. */
  windowDays: 7,
  /** Nombre maximal de filleuls récompensés par parrain. */
  maxRewardedPerReferrer: 10,
  coins: 500,
  crowns: 25,
};

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;
