import type { CategoryKey } from '../types';

// PARTAGÉ avec le backend : un booster par catégorie de cosmétique, même prix et mêmes cotes pour tous.
export interface BoosterDefinition {
  id: CategoryKey;
  cards: number;
  price: number;
  accent: string;
  icon: string;
}

export const BOOSTER_CARDS = 5;
export const BOOSTER_PRICE = 100;

const DEFINITIONS: Array<[CategoryKey, string, string]> = [
  ['outfit', '#ff8c43', '♟'],
  ['backpack', '#5e9cff', '◒'],
  ['pickaxe', '#b67aff', '⛏'],
  ['glider', '#69c5df', '⌂'],
  ['emote', '#f17bcb', '✺'],
  ['emoji', '#ffd166', '☺'],
  ['spray', '#ff6b73', '✎'],
  ['banner', '#91a0b7', '⚑'],
  ['wrap', '#68d7a1', '◈'],
  ['loadingscreen', '#7f8cff', '▭'],
  ['contrail', '#9be7ff', '≋'],
  ['music', '#f5d875', '♫'],
  ['jamtrack', '#ff9fd5', '♪'],
  ['instrument', '#ffb34e', '♬'],
  ['vehicle', '#53c78a', '⛟'],
  ['legokit', '#ffcf3f', '▦'],
  ['shoe', '#c4a5ff', '⌓'],
  ['sidekick', '#7ee0c3', '❖'],
  ['aura', '#d4f06b', '✧'],
  ['bean', '#ff7eb6', '●'],
];

export const BOOSTERS: BoosterDefinition[] = DEFINITIONS.map(([id, accent, icon]) => ({
  id, accent, icon, cards: BOOSTER_CARDS, price: BOOSTER_PRICE,
}));

export function findBooster(id: string): BoosterDefinition | undefined {
  return BOOSTERS.find((booster) => booster.id === id);
}
