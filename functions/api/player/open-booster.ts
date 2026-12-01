import { getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';
import { BOOSTERS } from '../../../src/data/boosters';
import { BOOSTER_ODDS, getTcgRarity, RARITIES } from '../../../src/data/rarity';
import type { Cosmetic, TcgRarity } from '../../../src/types';

interface OpenInput { boosterId?: unknown; }
interface FortnitePayload { data?: unknown; error?: { message?: string }; }

let cosmeticsCache: { at: number; items: Cosmetic[] } | null = null;
const CACHE_TTL = 10 * 60 * 1000;

function collectCosmetics(value: unknown, output: Cosmetic[]) {
  if (Array.isArray(value)) {
    for (const item of value) collectCosmetics(item, output);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const object = value as Record<string, unknown>;
  if (typeof object.id === 'string' && typeof object.name === 'string') {
    output.push(object as unknown as Cosmetic);
    return;
  }
  for (const child of Object.values(object)) collectCosmetics(child, output);
}

async function getCosmetics(): Promise<Cosmetic[]> {
  if (cosmeticsCache && Date.now() - cosmeticsCache.at < CACHE_TTL) return cosmeticsCache.items;
  const response = await fetch('https://fortnite-api.com/v2/cosmetics?language=fr', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Fortnite-API a répondu HTTP ${response.status}.`);
  const payload = await response.json() as FortnitePayload;
  if (payload.error) throw new Error(payload.error.message || 'Fortnite-API a renvoyé une erreur.');
  const collected: Cosmetic[] = [];
  collectCosmetics(payload.data, collected);
  const unique = [...new Map(collected.map((item) => [item.id, item])).values()];
  if (!unique.length) throw new Error('Le catalogue Fortnite est vide.');
  cosmeticsCache = { at: Date.now(), items: unique };
  return unique;
}

function secureRandom(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0] / 0x1_0000_0000;
}

function pickRarity(odds: Partial<Record<TcgRarity, number>>): TcgRarity {
  const entries = RARITIES.map((rarity) => [rarity, odds[rarity] ?? 0] as const).filter((entry) => entry[1] > 0);
  const total = entries.reduce((sum, entry) => sum + entry[1], 0);
  let value = secureRandom() * total;
  for (const [rarity, weight] of entries) {
    value -= weight;
    if (value <= 0) return rarity;
  }
  return 'Common';
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const user = await getAuthenticatedUser(context.request, context.env);
  if (!user) return json({ error: 'Connexion requise.' }, 401);
  const body = await readJson<OpenInput>(context.request);
  if (!body || typeof body.boosterId !== 'string') return json({ error: 'Booster invalide.' }, 400);

  const booster = BOOSTERS.find((item) => item.id === body.boosterId);
  if (!booster) return json({ error: 'Ce booster n’existe pas.' }, 404);

  try {
    const catalogue = await getCosmetics();
    const eligible = booster.categories
      ? catalogue.filter((cosmetic) => booster.categories!.some((term) =>
        `${cosmetic.type?.value || ''} ${cosmetic.type?.displayValue || ''}`.toLowerCase().includes(term)))
      : catalogue;
    const pool = eligible.length ? eligible : catalogue;
    const odds = BOOSTER_ODDS[booster.oddsKey] || BOOSTER_ODDS.classic;
    const results: Array<{ cosmetic: Cosmetic; rarity: TcgRarity }> = [];

    for (let index = 0; index < booster.cards; index++) {
      const targetRarity = pickRarity(odds);
      let rarityPool = pool.filter((cosmetic) => getTcgRarity(cosmetic) === targetRarity);
      if (!rarityPool.length) {
        const fallback = pool.filter((cosmetic) => RARITIES.indexOf(getTcgRarity(cosmetic)) >= Math.max(0, RARITIES.indexOf(targetRarity) - 1));
        rarityPool = fallback.length ? fallback : pool;
      }
      const cosmetic = rarityPool[Math.floor(secureRandom() * rarityPool.length)];
      results.push({ cosmetic, rarity: getTcgRarity(cosmetic) });
    }

    const now = new Date().toISOString();
    const historyId = crypto.randomUUID();
    const cardsForHistory = results.map(({ cosmetic, rarity }) => ({ cosmeticId: cosmetic.id, rarity }));
    const statements = [
      context.env.DB.prepare(`UPDATE player_profiles
        SET coins = coins - ?, boosters_opened = boosters_opened + 1, updated_at = ?
        WHERE user_id = ? AND coins >= ?`).bind(booster.price, now, user.id, booster.price),
      context.env.DB.prepare(`INSERT INTO wallet_transactions (id, user_id, amount, reason, created_at)
        SELECT ?, ?, ?, ?, ? WHERE changes() > 0`).bind(crypto.randomUUID(), user.id, -booster.price, `booster:${booster.id}`, now),
    ];

    for (const { cosmetic } of results) {
      statements.push(context.env.DB.prepare(`INSERT INTO player_inventory
        (user_id, cosmetic_id, count, first_obtained, last_obtained, favorite)
        SELECT ?, ?, 1, ?, ?, 0 WHERE changes() > 0
        ON CONFLICT(user_id, cosmetic_id) DO UPDATE SET
          count = player_inventory.count + 1,
          last_obtained = excluded.last_obtained`)
        .bind(user.id, cosmetic.id, now, now));
    }

    statements.push(context.env.DB.prepare(`INSERT INTO booster_history (id, user_id, booster_id, opened_at, cards_json)
      SELECT ?, ?, ?, ?, ? WHERE changes() > 0`)
      .bind(historyId, user.id, booster.id, now, JSON.stringify(cardsForHistory)));

    const batch = await context.env.DB.batch(statements);
    if (Number(batch[0]?.meta.changes ?? 0) !== 1) {
      return json({ error: 'Pas assez de coins pour ce booster.' }, 409);
    }

    return json({
      results,
      player: await loadPlayerState(context.env, user.id),
    });
  } catch (error) {
    console.error('Erreur ouverture booster:', error);
    // Le détail reste dans les logs serveur ; le client reçoit un message générique.
    return json({ error: 'Impossible d’ouvrir ce booster pour le moment. Réessaie dans un instant.' }, 502);
  }
};
