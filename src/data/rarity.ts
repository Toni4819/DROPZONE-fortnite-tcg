import type { Cosmetic, TcgRarity } from '../types';

export const RARITIES: TcgRarity[] = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Exclusive'];

export const RARITY_META: Record<TcgRarity, { label: string; color: string; weight: number }> = {
  Common: { label: 'Commun', color: '#91a0b7', weight: 60 },
  Uncommon: { label: 'Peu commun', color: '#53c78a', weight: 25 },
  Rare: { label: 'Rare', color: '#54a9ff', weight: 10 },
  Epic: { label: 'Épique', color: '#b67aff', weight: 3.6 },
  Legendary: { label: 'Légendaire', color: '#ffb34e', weight: 1.1 },
  Mythic: { label: 'Mythique', color: '#ff6b73', weight: 0.25 },
  Exclusive: { label: 'Exclusif', color: '#f4e58a', weight: 0.05 },
};

// Attribution stable : un cosmétique garde la même rareté TCG dans toutes les ouvertures.
// Ne dépend que de l'identifiant, ce qui permet au serveur de la calculer sans catalogue.
export function getTcgRarityById(id: string): TcgRarity {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  const roll = (hash >>> 0) % 10000 / 100;
  if (roll < 0.2) return 'Exclusive';
  if (roll < 1) return 'Mythic';
  if (roll < 4) return 'Legendary';
  if (roll < 11) return 'Epic';
  if (roll < 25) return 'Rare';
  if (roll < 50) return 'Uncommon';
  return 'Common';
}

export function getTcgRarity(cosmetic: Cosmetic): TcgRarity {
  return getTcgRarityById(cosmetic.id || cosmetic.name);
}

// Cotes uniques : tous les boosters ont la même répartition (total = 100).
export const BOOSTER_ODDS: Partial<Record<TcgRarity, number>> = {
  Common: 60, Uncommon: 25, Rare: 10, Epic: 3.6, Legendary: 1.1, Mythic: 0.25, Exclusive: 0.05,
};

export function chooseRarity(odds: Partial<Record<TcgRarity, number>>): TcgRarity {
  const entries = RARITIES.map((rarity) => [rarity, odds[rarity] ?? 0] as const).filter((entry) => entry[1] > 0);
  const total = entries.reduce((sum, entry) => sum + entry[1], 0);
  let value = Math.random() * total;
  for (const [rarity, weight] of entries) {
    value -= weight;
    if (value <= 0) return rarity;
  }
  return 'Common';
}
