import type { PlayerState } from '../types';
import { emptyMetrics } from './quests';
import { STARTING_COINS } from './economy';

// Copie locale de l'état joueur (cache d'affichage) et export JSON.
// La source de vérité reste le serveur ; les réglages sont dans settings.ts.
const KEY = 'dropzone_player_v2';
const SCHEMA_VERSION = 2;

export function createDefaultState(): PlayerState {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      id: '', username: '', avatar: '', coins: STARTING_COINS, crowns: 0, boostersOpened: 0,
      streak: 0, bestStreak: 0, referralCode: '', createdAt: now,
    },
    collection: {}, history: [], wishlist: {}, notifications: [],
    quests: { day: now.slice(0, 10), daily: [], claimed: [], metrics: emptyMetrics() },
    referral: { rewarded: false, canEnter: false, sponsoredRewarded: 0, sponsoredPending: 0 },
    income: { since: now, serverTime: now },
  };
}

function validateState(value: unknown): PlayerState | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<PlayerState>;
  if (candidate.schemaVersion !== SCHEMA_VERSION || !candidate.profile || !candidate.collection || typeof candidate.collection !== 'object') return null;
  return { ...createDefaultState(), ...candidate } as PlayerState;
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
  if (!valid) throw new Error('Invalid DROPZONE backup.');
  return valid;
}

export function clearState(): PlayerState {
  try { localStorage.removeItem(KEY); } catch { /* Ignore storage errors. */ }
  return createDefaultState();
}
