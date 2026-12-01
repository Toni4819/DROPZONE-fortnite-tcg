import type { Cosmetic, TcgRarity } from '../types';

export const RARITIES: TcgRarity[] = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Exclusive'];

export const RARITY_META: Record<TcgRarity, { label: string; color: string; weight: number }> = {
  Common: { label: 'Commun', color: '#91a0b7', weight: 50 },
  Uncommon: { label: 'Peu commun', color: '#53c78a', weight: 25 },
  Rare: { label: 'Rare', color: '#54a9ff', weight: 14 },
  Epic: { label: 'Épique', color: '#b67aff', weight: 7 },
  Legendary: { label: 'Légendaire', color: '#ffb34e', weight: 3 },
  Mythic: { label: 'Mythique', color: '#ff6b73', weight: 0.8 },
  Exclusive: { label: 'Exclusif', color: '#f4e58a', weight: 0.2 },
};

// Attribution stable : un cosmétique garde la même rareté TCG dans toutes les ouvertures.
export function getTcgRarity(cosmetic: Cosmetic): TcgRarity {
  const id = cosmetic.id || cosmetic.name;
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

export const BOOSTER_ODDS: Record<string, Partial<Record<TcgRarity, number>>> = {
  classic: { Common: 52, Uncommon: 25, Rare: 14, Epic: 6, Legendary: 2.5, Mythic: 0.4, Exclusive: 0.1 },
  rare: { Common: 28, Uncommon: 28, Rare: 25, Epic: 13, Legendary: 4.5, Mythic: 1, Exclusive: 0.5 },
  legendary: { Common: 10, Uncommon: 15, Rare: 27, Epic: 27, Legendary: 16, Mythic: 4, Exclusive: 2 },
  lego: { Common: 48, Uncommon: 26, Rare: 15, Epic: 7, Legendary: 3, Mythic: 0.8, Exclusive: 0.2 },
  music: { Common: 35, Uncommon: 28, Rare: 20, Epic: 11, Legendary: 4.5, Mythic: 1, Exclusive: 0.5 },
  vehicles: { Common: 36, Uncommon: 28, Rare: 20, Epic: 10, Legendary: 4, Mythic: 1.5, Exclusive: 0.5 },
  ultimate: { Common: 12, Uncommon: 16, Rare: 24, Epic: 24, Legendary: 16, Mythic: 6, Exclusive: 2 },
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
