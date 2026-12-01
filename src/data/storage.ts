import type { PlayerState, OwnedCard, PullRecord, TcgRarity } from '../types';

const KEY = 'dropzone_player_v1';
const SCHEMA_VERSION = 1;
const VALID_RARITIES: TcgRarity[] = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Exclusive'];

export function createDefaultState(): PlayerState {
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: { name: 'Joueur', avatar: '', coins: 1200, boostersOpened: 0, createdAt: new Date().toISOString() },
    collection: {}, history: [], settings: { sound: true, reduceMotion: false, language: 'fr' },
  };
}

function validateState(value: unknown): PlayerState | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<PlayerState>;
  if (!candidate.profile || typeof candidate.profile !== 'object' || !candidate.collection || typeof candidate.collection !== 'object' || Array.isArray(candidate.collection)) return null;
  const defaults = createDefaultState();
  const rawProfile = candidate.profile;
  const collection: Record<string, OwnedCard> = {};
  for (const [id, raw] of Object.entries(candidate.collection)) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<OwnedCard>;
    const count = Math.floor(Number(item.count));
    if (!id || !Number.isFinite(count) || count < 1) continue;
    collection[id] = {
      cosmeticId: id,
      count,
      firstObtained: typeof item.firstObtained === 'string' ? item.firstObtained : new Date().toISOString(),
      lastObtained: typeof item.lastObtained === 'string' ? item.lastObtained : new Date().toISOString(),
      favorite: item.favorite === true,
    };
  }
  const history: PullRecord[] = Array.isArray(candidate.history) ? candidate.history.slice(0, 100).flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = raw as Partial<PullRecord>;
    if (typeof item.id !== 'string' || typeof item.boosterId !== 'string' || !Array.isArray(item.cards)) return [];
    const cards = item.cards.flatMap((card) => {
      if (!card || typeof card !== 'object') return [];
      const entry = card as { cosmeticId?: unknown; rarity?: unknown };
      return typeof entry.cosmeticId === 'string' && VALID_RARITIES.includes(entry.rarity as TcgRarity)
        ? [{ cosmeticId: entry.cosmeticId, rarity: entry.rarity as TcgRarity }]
        : [];
    });
    return [{ id: item.id, boosterId: item.boosterId, openedAt: typeof item.openedAt === 'string' ? item.openedAt : new Date().toISOString(), cards }];
  }) : [];
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      name: typeof rawProfile.name === 'string' ? rawProfile.name.slice(0, 24) : defaults.profile.name,
      avatar: typeof rawProfile.avatar === 'string' ? rawProfile.avatar : '',
      coins: Math.max(0, Math.floor(Number(rawProfile.coins) || 0)),
      boostersOpened: Math.max(0, Math.floor(Number(rawProfile.boostersOpened) || 0)),
      lastDailyReward: typeof rawProfile.lastDailyReward === 'string' ? rawProfile.lastDailyReward : undefined,
      createdAt: typeof rawProfile.createdAt === 'string' ? rawProfile.createdAt : defaults.profile.createdAt,
    },
    collection,
    history,
    settings: {
      sound: candidate.settings?.sound !== false,
      reduceMotion: candidate.settings?.reduceMotion === true,
      language: 'fr',
    },
  };
}

export function loadState(): PlayerState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return createDefaultState();
    return validateState(JSON.parse(raw)) ?? createDefaultState();
  } catch { return createDefaultState(); }
}

export function saveState(state: PlayerState): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { return false; }
}

export function exportState(state: PlayerState): void {
  const blob = new Blob([JSON.stringify({ app: 'DROPZONE', exportedAt: new Date().toISOString(), state }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `dropzone-backup-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function importState(file: File): Promise<PlayerState> {
  const parsed: unknown = JSON.parse(await file.text());
  const candidate = parsed && typeof parsed === 'object' && 'state' in parsed ? (parsed as { state: unknown }).state : parsed;
  const valid = validateState(candidate);
  if (!valid) throw new Error('Ce fichier ne contient pas une sauvegarde DROPZONE valide.');
  return valid;
}

export function clearState(): PlayerState {
  try { localStorage.removeItem(KEY); } catch { /* Ignore storage errors. */ }
  return createDefaultState();
}
