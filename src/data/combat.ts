import type { BattleCard, BattleElement, BattleEvent, BattleOpponentKind, BattleResult, TcgRarity } from '../types';
import { getTcgRarityById, RARITIES } from './rarity';

// Système de combat (PARTAGÉ front/back, fichier pur).
// Les statistiques d'une carte ne dépendent que de son identifiant : le serveur les recalcule
// toujours lui-même et le client ne fait que les afficher.

export const BATTLE_TEAM_SIZE = 3;
/** Victoires récompensées par jour (UTC). Les combats suivants restent possibles, sans gain. */
export const BATTLE_REWARDED_WINS_PER_DAY = 10;
/** Au-delà, le combat s'arrête et le camp qui garde le plus de PV (en proportion) l'emporte. */
export const BATTLE_MAX_ROUNDS = 40;

export const BATTLE_BOT_KINDS = ['easy', 'normal', 'hard'] as const;
export type BattleBotKind = typeof BATTLE_BOT_KINDS[number];

/** Raretés tirées pour l'équipe adverse de chaque difficulté. */
export const BATTLE_BOT_RARITIES: Record<BattleBotKind, TcgRarity[]> = {
  easy: ['Common', 'Uncommon'],
  normal: ['Uncommon', 'Rare', 'Epic'],
  hard: ['Rare', 'Epic', 'Legendary', 'Mythic'],
};

/** Récompense d'une victoire selon l'adversaire. */
export const BATTLE_REWARDS: Record<BattleOpponentKind, { coins: number; crowns: number }> = {
  easy: { coins: 30, crowns: 0 },
  normal: { coins: 60, crowns: 0 },
  hard: { coins: 120, crowns: 5 },
  player: { coins: 80, crowns: 3 },
};

const BASE_STATS: Record<TcgRarity, { attack: number; health: number }> = {
  Common: { attack: 12, health: 40 },
  Uncommon: { attack: 15, health: 48 },
  Rare: { attack: 19, health: 58 },
  Epic: { attack: 24, health: 70 },
  Legendary: { attack: 30, health: 84 },
  Mythic: { attack: 37, health: 100 },
  Exclusive: { attack: 45, health: 120 },
};

export const ELEMENTS: BattleElement[] = ['assault', 'tactic', 'shield'];
/** Élément avantagé contre chaque élément : assaut > tactique > bouclier > assaut. */
const BEATS: Record<BattleElement, BattleElement> = { assault: 'tactic', tactic: 'shield', shield: 'assault' };
export const ADVANTAGE_MULTIPLIER = 1.3;
export const DISADVANTAGE_MULTIPLIER = 0.8;
export const CRIT_CHANCE = 0.1;
export const CRIT_MULTIPLIER = 1.5;

function hashId(id: string, salt: string): number {
  let hash = 2166136261;
  const text = `${salt}:${id}`;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** Statistiques stables d'une carte : rareté TCG + variation de ±20 % (attaque contre PV) + élément. */
export function battleCard(cosmeticId: string): BattleCard {
  const rarity = getTcgRarityById(cosmeticId);
  const base = BASE_STATS[rarity];
  const hash = hashId(cosmeticId, 'battle');
  const swing = (hash % 41 - 20) / 100;
  return {
    cosmeticId,
    rarity,
    element: ELEMENTS[(hash >>> 8) % ELEMENTS.length],
    attack: Math.round(base.attack * (1 + swing)),
    health: Math.round(base.health * (1 - swing)),
  };
}

/** Puissance indicative d'une carte (tri, choix de l'équipe d'un joueur défié). */
export function battlePower(card: BattleCard): number {
  return card.attack * card.health;
}

export function elementMultiplier(attacker: BattleElement, defender: BattleElement): number {
  if (BEATS[attacker] === defender) return ADVANTAGE_MULTIPLIER;
  if (BEATS[defender] === attacker) return DISADVANTAGE_MULTIPLIER;
  return 1;
}

/** Les cartes les plus puissantes d'une liste (rareté prioritaire, puis identifiant pour rester stable). */
export function strongestTeam(cosmeticIds: string[], size = BATTLE_TEAM_SIZE): BattleCard[] {
  return cosmeticIds.map(battleCard)
    .sort((a, b) => battlePower(b) - battlePower(a) || RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || a.cosmeticId.localeCompare(b.cosmeticId))
    .slice(0, size);
}

/**
 * Simule un combat 3 contre 3. Les cartes de tête s'affrontent à tour de rôle (la plus forte
 * en attaque commence) ; une carte K.O. est remplacée par la suivante. `random` renvoie un nombre dans [0, 1[
 * (côté serveur : crypto.getRandomValues, jamais Math.random).
 */
export function simulateBattle(team: BattleCard[], opponents: BattleCard[], random: () => number): { result: BattleResult; log: BattleEvent[] } {
  const hp = [team.map((card) => card.health), opponents.map((card) => card.health)];
  const sides = [team, opponents];
  const front = [0, 0];
  const log: BattleEvent[] = [];

  for (let round = 1; round <= BATTLE_MAX_ROUNDS && front[0] < team.length && front[1] < opponents.length; round++) {
    // La carte à l'attaque la plus haute frappe en premier (égalité : au hasard) ; une carte K.O. ne riposte pas.
    const a = sides[0][front[0]].attack, b = sides[1][front[1]].attack;
    const first = a > b ? 0 : b > a ? 1 : random() < 0.5 ? 0 : 1;
    for (const side of [first, 1 - first]) {
      const target = 1 - side;
      if (hp[side][front[side]] === 0) continue;
      const attacker = sides[side][front[side]];
      const defender = sides[target][front[target]];
      const crit = random() < CRIT_CHANCE;
      const roll = 0.85 + random() * 0.3;
      const damage = Math.max(1, Math.round(attacker.attack * elementMultiplier(attacker.element, defender.element) * roll * (crit ? CRIT_MULTIPLIER : 1)));
      hp[target][front[target]] = Math.max(0, hp[target][front[target]] - damage);
      log.push({ round, side: side as 0 | 1, from: front[side], to: front[target], damage, crit, ko: hp[target][front[target]] === 0 });
    }
    for (const side of [0, 1]) if (hp[side][front[side]] === 0) front[side]++;
  }

  const alive = [front[0] < team.length, front[1] < opponents.length];
  let result: BattleResult;
  if (alive[0] && !alive[1]) result = 'win';
  else if (!alive[0] && alive[1]) result = 'loss';
  else if (!alive[0] && !alive[1]) result = 'draw';
  else {
    // Limite de manches : proportion de PV restants.
    const ratio = (side: number) => hp[side].reduce((sum, value) => sum + value, 0) / sides[side].reduce((sum, card) => sum + card.health, 0);
    const diff = ratio(0) - ratio(1);
    result = Math.abs(diff) < 0.001 ? 'draw' : diff > 0 ? 'win' : 'loss';
  }
  return { result, log };
}

export function isBattleBotKind(value: unknown): value is BattleBotKind {
  return typeof value === 'string' && (BATTLE_BOT_KINDS as readonly string[]).includes(value);
}
