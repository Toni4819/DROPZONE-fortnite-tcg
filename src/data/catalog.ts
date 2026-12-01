import type { CategoryKey, Cosmetic } from '../types';

// Normalisation du catalogue Fortnite-API (/v2/cosmetics). PARTAGÉ avec le backend :
// le serveur et le client doivent voir exactement le même ensemble de cartes.
// Code pur : pas de DOM, window, localStorage ni React.

const BR_CATEGORIES: Record<string, CategoryKey> = {
  outfit: 'outfit', backpack: 'backpack', pet: 'backpack', petcarrier: 'backpack', pickaxe: 'pickaxe',
  glider: 'glider', emote: 'emote', emoji: 'emoji', spray: 'spray', banner: 'banner', wrap: 'wrap',
  loadingscreen: 'loadingscreen', contrail: 'contrail', music: 'music', shoe: 'shoe', sidekick: 'sidekick',
  aura: 'aura', toy: 'aura',
};

const SOURCE_CATEGORIES: Record<string, CategoryKey> = {
  tracks: 'jamtrack', instruments: 'instrument', cars: 'vehicle', legoKits: 'legokit', beans: 'bean',
};

// Les entrées « lego » sont des variantes LEGO des tenues, sans nom propre : elles ne sont pas des cartes.
const IGNORED_SOURCES = new Set(['lego']);
// Entrées techniques de l'API (pas de nom réel).
const PLACEHOLDER_NAMES = new Set(['null', 'tbd', 'undefined']);

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function flatImages(value: unknown): Record<string, string> {
  const images: Record<string, string> = {};
  const raw = record(value);
  if (!raw) return images;
  for (const [key, url] of Object.entries(raw)) {
    if (typeof url === 'string' && url.startsWith('https://')) images[key] = url;
    else {
      const nested = record(url);
      if (nested) for (const [nestedKey, nestedUrl] of Object.entries(nested)) {
        if (typeof nestedUrl === 'string' && nestedUrl.startsWith('https://')) images[nestedKey] = nestedUrl;
      }
    }
  }
  return images;
}

function cleanText(value: unknown): string | undefined {
  const text = str(value);
  return text && !PLACEHOLDER_NAMES.has(text.toLowerCase()) ? text : undefined;
}

export function normaliseEntry(item: unknown, source: string): Cosmetic | null {
  const raw = record(item);
  if (!raw || IGNORED_SOURCES.has(source)) return null;
  const id = str(raw.id);
  const name = cleanText(source === 'tracks' ? raw.title : raw.name);
  if (!id || !name) return null;

  const type = record(raw.type) as Cosmetic['type'];
  const category = source === 'br'
    ? BR_CATEGORIES[str(type?.value)] ?? 'other'
    : SOURCE_CATEGORIES[source] ?? 'other';
  const images = source === 'tracks'
    ? (str(raw.albumArt) ? { icon: str(raw.albumArt) } : {})
    : flatImages(raw.images);
  if (!Object.keys(images).length) return null;

  const description = source === 'tracks'
    ? [str(raw.artist), str(raw.album), raw.releaseYear ? String(raw.releaseYear) : ''].filter(Boolean).join(' · ')
    : cleanText(raw.description);

  return {
    id,
    name,
    category,
    description,
    type: source === 'tracks' ? { value: 'jamtrack' } : type,
    rarity: record(raw.rarity) as Cosmetic['rarity'],
    series: record(raw.series) as Cosmetic['series'],
    set: record(raw.set) as Cosmetic['set'],
    introduction: record(raw.introduction) as Cosmetic['introduction'],
    images,
    variants: Array.isArray(raw.variants) ? raw.variants as Cosmetic['variants'] : undefined,
    showcaseVideo: str(raw.showcaseVideo) || undefined,
    added: str(raw.added) || undefined,
    apiSource: source,
  };
}

/** Accepte la propriété `data` de /v2/cosmetics (un objet { br: [], tracks: [], … }) ou un tableau. */
export function normaliseCatalog(payload: unknown, fallbackSource = 'br'): Cosmetic[] {
  const output = new Map<string, Cosmetic>();
  const add = (items: unknown, source: string) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const cosmetic = normaliseEntry(item, source);
      if (cosmetic && !output.has(cosmetic.id)) output.set(cosmetic.id, cosmetic);
    }
  };
  if (Array.isArray(payload)) add(payload, fallbackSource);
  else {
    const object = record(payload);
    if (object) for (const [source, items] of Object.entries(object)) add(items, source);
  }
  return [...output.values()];
}
