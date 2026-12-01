import type { CategoryKey, Cosmetic } from '../types';

/** Clé de catégorie (traduite par l'interface avec `cat.<clé>`). */
export function categoryOf(cosmetic: Cosmetic): CategoryKey {
  return cosmetic.category || 'other';
}

/** Images candidates, de la plus belle à la plus légère (repli si une URL échoue). */
export function imagesOf(cosmetic: Cosmetic): string[] {
  const images = cosmetic.images || {};
  const ordered = [images.featured, images.icon, images.large, images.small, images.smallIcon, images.coverart, images.masterpiece];
  return [...new Set(ordered.filter((url): url is string => Boolean(url)))];
}

export function imageOf(cosmetic: Cosmetic): string {
  return imagesOf(cosmetic)[0] || '';
}
