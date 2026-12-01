import type { ApiResource, AppData, EndpointState, Language } from '../types';
import { normaliseCatalog } from './catalog';

const BASE = 'https://fortnite-api.com';
const memoryCache = new Map<string, { value: unknown; at: number }>();
const CACHE_TTL = 15 * 60 * 1000;
const STORAGE_PREFIX = 'dropzone_api_v2_';

function unwrap<T>(payload: ApiResource<T> | T): T {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const response = payload as ApiResource<T>;
    if (response.error) throw new Error(response.error.message || 'API error');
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
    // Les gros catalogues ne sont pas persistés dans localStorage (quota limité).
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
  const timeout = window.setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(`${BASE}${path}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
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

function endpointError(error: unknown): string {
  if (error instanceof Error && error.name === 'AbortError') return 'Timeout (25 s)';
  return error instanceof Error ? error.message : 'Unknown error';
}

export async function fetchAppData(language: Language, onEndpoint?: (key: string, state: EndpointState) => void, force = false): Promise<AppData> {
  const states: Record<string, EndpointState> = {};
  const run = async <T,>(key: string, path: string, persist = true): Promise<T | undefined> => {
    states[key] = { loading: true };
    onEndpoint?.(key, states[key]);
    try {
      const data = await get<T>(path, `${language}_${key}`, persist, force);
      states[key] = { loading: false, updatedAt: new Date().toISOString() };
      onEndpoint?.(key, states[key]);
      return data;
    } catch (error) {
      states[key] = { loading: false, error: endpointError(error) };
      onEndpoint?.(key, states[key]);
      return undefined;
    }
  };

  // /v2/cosmetics contient déjà toutes les familles (br, pistes, instruments, véhicules, kits LEGO, Fall Guys).
  const [all, fresh, shop, news, playlists, banners, map] = await Promise.all([
    run<unknown>('cosmetics', `/v2/cosmetics?language=${language}`, false),
    run<unknown>('new', `/v2/cosmetics/new?language=${language}`),
    run<unknown>('shop', `/v2/shop?language=${language}`),
    run<unknown>('news', `/v2/news?language=${language}`),
    run<unknown>('playlists', `/v1/playlists?language=${language}`),
    run<unknown>('banners', `/v1/banners?language=${language}`),
    run<unknown>('map', `/v1/map?language=${language}`),
  ]);

  const freshItems = fresh && typeof fresh === 'object' ? (fresh as Record<string, unknown>).items : undefined;
  const newCosmetics = normaliseCatalog(freshItems);
  const cosmetics = normaliseCatalog(all);
  // Si le catalogue global échoue, les nouveautés restent affichables.
  if (!cosmetics.length) cosmetics.push(...newCosmetics);

  return {
    cosmetics, newCosmetics,
    shop, news, playlists: asArray(playlists), banners: asArray(banners), map,
    endpointStates: states, lastRefresh: new Date().toISOString(),
  };
}
