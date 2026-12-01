import type { ApiResource, AppData, Cosmetic, EndpointState } from '../types';

const BASE = 'https://fortnite-api.com';
const LANGUAGE = 'fr';
const memoryCache = new Map<string, { value: unknown; at: number }>();
const CACHE_TTL = 15 * 60 * 1000;
const STORAGE_PREFIX = 'dropzone_api_v1_';

function unwrap<T>(payload: ApiResource<T> | T): T {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const response = payload as ApiResource<T>;
    if (response.error) throw new Error(response.error.message || 'Réponse API en erreur');
    return response.data as T;
  }
  return payload as T;
}

function readSmallCache(key: string): unknown | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { at: number; value: unknown };
    if (Date.now() - parsed.at > CACHE_TTL) return undefined;
    return parsed.value;
  } catch { return undefined; }
}

function writeSmallCache(key: string, value: unknown): void {
  try {
    const serialized = JSON.stringify({ at: Date.now(), value });
    // Les gros catalogues ne sont pas persistés dans localStorage : quota réservé au profil du joueur.
    if (serialized.length < 850_000) localStorage.setItem(STORAGE_PREFIX + key, serialized);
  } catch { /* Cache facultatif : l'application continue en mémoire. */ }
}

async function get<T>(path: string, cacheKey: string, persist = true, force = false): Promise<T> {
  const cached = memoryCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL) return cached.value as T;
  if (!force && persist) {
    const stored = readSmallCache(cacheKey);
    if (stored !== undefined) {
      memoryCache.set(cacheKey, { value: stored, at: Date.now() });
      return stored as T;
    }
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${BASE}${path}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Erreur HTTP ${response.status}`);
    const data = unwrap(await response.json() as ApiResource<T> | T);
    memoryCache.set(cacheKey, { value: data, at: Date.now() });
    if (persist) writeSmallCache(cacheKey, data);
    return data;
  } finally { window.clearTimeout(timeout); }
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of ['items', 'entries', 'cosmetics', 'data']) if (Array.isArray(obj[key])) return obj[key] as unknown[];
  }
  return [];
}

function normaliseCosmetic(item: unknown, source = 'catalogue'): Cosmetic | null {
  if (!item || typeof item !== 'object') return null;
  const raw = item as Record<string, unknown>;
  const id = typeof raw.id === 'string' ? raw.id : '';
  const name = typeof raw.name === 'string' ? raw.name : '';
  if (!id || !name) return null;
  return { ...raw, id, name, apiSource: source } as Cosmetic;
}

function extractAllCosmetics(payload: unknown, source: string): Cosmetic[] {
  if (Array.isArray(payload)) return payload.map((item) => normaliseCosmetic(item, source)).filter((item): item is Cosmetic => Boolean(item));
  if (!payload || typeof payload !== 'object') return [];
  const object = payload as Record<string, unknown>;
  const collected: unknown[] = [];
  for (const value of Object.values(object)) {
    if (Array.isArray(value)) collected.push(...value);
    else if (value && typeof value === 'object') {
      const nested = value as Record<string, unknown>;
      for (const nestedValue of Object.values(nested)) if (Array.isArray(nestedValue)) collected.push(...nestedValue);
    }
  }
  return collected.map((item) => normaliseCosmetic(item, source)).filter((item): item is Cosmetic => Boolean(item));
}

function endpointError(error: unknown): string {
  if (error instanceof Error && error.name === 'AbortError') return 'Délai dépassé (20 s).';
  return error instanceof Error ? error.message : 'Erreur inconnue';
}

export async function fetchAppData(onEndpoint?: (key: string, state: EndpointState) => void, force = false): Promise<AppData> {
  const states: Record<string, EndpointState> = {};
  const run = async <T,>(key: string, path: string, persist = true): Promise<T | undefined> => {
    states[key] = { loading: true };
    onEndpoint?.(key, states[key]);
    try {
      const data = await get<T>(path, key, persist, force);
      states[key] = { loading: false, updatedAt: new Date().toISOString() };
      onEndpoint?.(key, states[key]);
      return data;
    } catch (error) {
      states[key] = { loading: false, error: endpointError(error) };
      onEndpoint?.(key, states[key]);
      return undefined;
    }
  };

  const results = await Promise.all([
    run<unknown>('cosmetics', `/v2/cosmetics?language=${LANGUAGE}`, false),
    run<unknown>('br', `/v2/cosmetics/br?language=${LANGUAGE}`, false),
    run<unknown>('new', `/v2/cosmetics/new?language=${LANGUAGE}`),
    run<unknown>('tracks', `/v2/cosmetics/tracks?language=${LANGUAGE}`, false),
    run<unknown>('instruments', `/v2/cosmetics/instruments?language=${LANGUAGE}`, false),
    run<unknown>('cars', `/v2/cosmetics/cars?language=${LANGUAGE}`, false),
    run<unknown>('lego', `/v2/cosmetics/lego?language=${LANGUAGE}`, false),
    run<unknown>('legoKits', '/v2/cosmetics/lego/kits', false),
    run<unknown>('shop', '/v2/shop'),
    run<unknown>('news', `/v2/news?language=${LANGUAGE}`),
    run<unknown>('playlists', '/v1/playlists'),
    run<unknown>('banners', '/v1/banners'),
    run<unknown>('map', '/v1/map'),
  ]);

  const [all, br, fresh, tracks, instruments, cars, lego, legoKits, shop, news, playlists, banners, map] = results;
  const combined = [
    ...extractAllCosmetics(all, 'cosmetics'), ...extractAllCosmetics(br, 'br'),
    ...extractAllCosmetics(tracks, 'tracks'), ...extractAllCosmetics(instruments, 'instruments'),
    ...extractAllCosmetics(cars, 'cars'), ...extractAllCosmetics(lego, 'lego'),
    ...extractAllCosmetics(legoKits, 'legoKits'), ...extractAllCosmetics(fresh, 'new'),
  ];
  const deduped = new Map<string, Cosmetic>();
  combined.forEach((item) => { if (!deduped.has(item.id)) deduped.set(item.id, item); });
  const newCosmetics = extractAllCosmetics(fresh, 'new');
  // En cas d'échec du endpoint global, les endpoints spécialisés restent exploitables.
  return {
    cosmetics: [...deduped.values()], newCosmetics,
    shop, news, playlists: asArray(unwrapMaybe(playlists)), banners: asArray(unwrapMaybe(banners)), map,
    endpointStates: states, lastRefresh: new Date().toISOString(),
  };
}

function unwrapMaybe(value: unknown): unknown {
  if (value && typeof value === 'object' && 'data' in value) return (value as ApiResource).data;
  return value;
}
