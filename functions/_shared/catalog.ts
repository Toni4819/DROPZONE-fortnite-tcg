import { normaliseCatalog } from '../../src/data/catalog';
import type { CategoryKey } from '../../src/types';

// Catalogue côté serveur : mêmes règles que le client (normaliseCatalog), mais seuls
// l'identifiant et la catégorie sont gardés en mémoire de l'isolate (10 min).

interface ServerCatalogue {
  at: number;
  byCategory: Map<CategoryKey, string[]>;
  ids: Set<string>;
}

let cache: ServerCatalogue | null = null;
let pending: Promise<ServerCatalogue> | null = null;
const CACHE_TTL = 10 * 60 * 1000;

async function fetchCatalogue(): Promise<ServerCatalogue> {
  const response = await fetch('https://fortnite-api.com/v2/cosmetics?language=en', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error(`Fortnite-API a répondu HTTP ${response.status}.`);
  const payload = await response.json() as { data?: unknown; error?: { message?: string } };
  if (payload.error) throw new Error(payload.error.message || 'Fortnite-API a renvoyé une erreur.');
  const items = normaliseCatalog(payload.data);
  if (!items.length) throw new Error('Le catalogue Fortnite est vide.');
  const byCategory = new Map<CategoryKey, string[]>();
  const ids = new Set<string>();
  for (const item of items) {
    ids.add(item.id);
    const list = byCategory.get(item.category);
    if (list) list.push(item.id);
    else byCategory.set(item.category, [item.id]);
  }
  return { at: Date.now(), byCategory, ids };
}

export async function getCatalogue(): Promise<ServerCatalogue> {
  if (cache && Date.now() - cache.at < CACHE_TTL) return cache;
  pending ??= fetchCatalogue().then((result) => { cache = result; return result; }).finally(() => { pending = null; });
  return pending;
}

export function secureRandom(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0] / 0x1_0000_0000;
}
