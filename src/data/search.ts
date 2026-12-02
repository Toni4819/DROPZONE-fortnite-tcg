import type { Cosmetic } from '../types';

// Recherche dans le catalogue : insensible à la casse, aux accents et à la ponctuation
// (« spiderman », « spider man » et « Spider-Man » se valent), mots dans n'importe quel ordre.

/** Texte normalisé : minuscules, sans accents, ponctuation remplacée par des espaces. */
export function normaliseSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export interface SearchEntry {
  /** Nom normalisé. */
  name: string;
  /** Nom normalisé sans espaces (« spider man » → « spiderman »). */
  compact: string;
  /** Tous les champs utiles, normalisés. */
  text: string;
}

/**
 * Index de recherche d'un cosmétique. `labels` ajoute des textes traduits (catégorie, rareté TCG)
 * pour qu'on puisse chercher « tenue légendaire ».
 */
export function searchEntry(cosmetic: Cosmetic, labels: string[]): SearchEntry {
  const name = normaliseSearch(cosmetic.name);
  const fields = [
    cosmetic.name, cosmetic.id, cosmetic.description, cosmetic.type?.displayValue, cosmetic.type?.value,
    cosmetic.rarity?.displayValue, cosmetic.series?.value, cosmetic.set?.value, cosmetic.set?.text,
    cosmetic.introduction?.text, ...labels,
    ...(cosmetic.variants ?? []).flatMap((variant) => (variant.options ?? []).map((option) => option.name)),
  ];
  const text = normaliseSearch(fields.filter(Boolean).join(' '));
  return { name, compact: name.replace(/ /g, ''), text: `${text} ${text.replace(/ /g, '')}` };
}

/**
 * Score de pertinence (0 = aucun résultat). Chaque mot de la requête doit apparaître quelque part ;
 * les correspondances sur le nom passent en premier.
 */
export function searchScore(entry: SearchEntry, query: string): number {
  if (!query) return 1;
  const compactQuery = query.replace(/ /g, '');
  if (entry.name === query || entry.compact === compactQuery) return 100;
  const words = query.split(' ');
  if (!words.every((word) => entry.text.includes(word))) {
    // Requête collée (« spiderman ») contre un texte espacé : on tente la version compacte.
    return entry.text.includes(compactQuery) ? 10 : 0;
  }
  if (entry.name.startsWith(query) || entry.compact.startsWith(compactQuery)) return 80;
  if (words.every((word) => entry.name.split(' ').some((part) => part.startsWith(word)))) return 60;
  if (entry.name.includes(query) || entry.compact.includes(compactQuery)) return 50;
  if (words.some((word) => entry.name.includes(word))) return 30;
  return 10;
}
