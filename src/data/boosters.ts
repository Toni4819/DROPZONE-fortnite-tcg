import type { CategoryKey, IconName } from '../types';

// PARTAGÉ avec le backend : un booster par catégorie de cosmétique, même prix et mêmes cotes pour tous.
export interface BoosterDefinition {
  id: CategoryKey;
  cards: number;
  price: number;
  accent: string;
  /** Icône SVG (voir src/components/Icon.tsx) : même nom que la catégorie. */
  icon: IconName;
}

export const BOOSTER_CARDS = 5;
export const BOOSTER_PRICE = 100;
/** Nombre maximal de boosters ouverts en une seule requête (option « Tout »). */
export const MAX_MULTI_OPEN = 50;
/** Quantités proposées dans le menu d'ouverture (en plus de « Tout »). */
export const OPEN_QUANTITIES = [1, 5, 10] as const;

const DEFINITIONS: Array<[Exclude<CategoryKey, 'other'>, string]> = [
  ['outfit', '#ff8c43'],
  ['backpack', '#5e9cff'],
  ['pickaxe', '#b67aff'],
  ['glider', '#69c5df'],
  ['emote', '#f17bcb'],
  ['emoji', '#ffd166'],
  ['spray', '#ff6b73'],
  ['banner', '#91a0b7'],
  ['wrap', '#68d7a1'],
  ['loadingscreen', '#7f8cff'],
  ['contrail', '#9be7ff'],
  ['music', '#f5d875'],
  ['jamtrack', '#ff9fd5'],
  ['instrument', '#ffb34e'],
  ['vehicle', '#53c78a'],
  ['legokit', '#ffcf3f'],
  ['shoe', '#c4a5ff'],
  ['sidekick', '#7ee0c3'],
  ['aura', '#d4f06b'],
  ['bean', '#ff7eb6'],
];

export const BOOSTERS: BoosterDefinition[] = DEFINITIONS.map(([id, accent]) => ({
  id, accent, icon: id, cards: BOOSTER_CARDS, price: BOOSTER_PRICE,
}));

export function findBooster(id: string): BoosterDefinition | undefined {
  return BOOSTERS.find((booster) => booster.id === id);
}

/** Nombre de boosters qu'un solde permet d'ouvrir, plafonné à MAX_MULTI_OPEN. */
export function maxOpenable(coins: number, price: number): number {
  return Math.max(0, Math.min(MAX_MULTI_OPEN, Math.floor(coins / price)));
}
