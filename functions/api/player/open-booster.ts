import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { getCatalogue, secureRandom } from '../../_shared/catalog';
import { loadPlayerState, wishlistHitStatements } from '../../_shared/player-state';
import { findBooster, MAX_MULTI_OPEN } from '../../../src/data/boosters';
import { BOOSTER_ODDS, getTcgRarityById, RARITIES } from '../../../src/data/rarity';
import type { PullCard, TcgRarity } from '../../../src/types';

interface OpenInput { boosterId?: unknown; count?: unknown; }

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
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<OpenInput>(request);
  if (!body || typeof body.boosterId !== 'string') return fail(request, 'invalid_request', 400);
  // Nombre de boosters ouverts d'un coup (1 par défaut). Le prix total est recalculé ici.
  const count = body.count === undefined ? 1 : body.count;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > MAX_MULTI_OPEN) return fail(request, 'invalid_request', 400);

  const booster = findBooster(body.boosterId);
  if (!booster) return fail(request, 'booster_unknown', 404);

  try {
    const catalogue = await getCatalogue();
    const pool = catalogue.byCategory.get(booster.id) ?? [];
    if (!pool.length) return fail(request, 'catalogue_unavailable', 502);

    // Pré-classement du pool par rareté (la rareté ne dépend que de l'identifiant).
    const byRarity = new Map<TcgRarity, string[]>();
    for (const id of pool) {
      const rarity = getTcgRarityById(id);
      const list = byRarity.get(rarity);
      if (list) list.push(id);
      else byRarity.set(rarity, [id]);
    }

    function drawCard(): PullCard {
      const target = pickRarity(BOOSTER_ODDS);
      // Si la catégorie n'a aucune carte de cette rareté, on descend jusqu'à en trouver une.
      let candidates: string[] = [];
      for (let level = RARITIES.indexOf(target); level >= 0 && !candidates.length; level--) candidates = byRarity.get(RARITIES[level]) ?? [];
      if (!candidates.length) candidates = pool;
      const cosmeticId = candidates[Math.floor(secureRandom() * candidates.length)];
      return { cosmeticId, rarity: getTcgRarityById(cosmeticId) };
    }

    const packs: PullCard[][] = Array.from({ length: count }, () => Array.from({ length: booster.cards }, drawCard));
    const results = packs.flat();
    const totalPrice = booster.price * count;

    const start = Date.now();
    const now = new Date(start).toISOString();
    const txId = crypto.randomUUID();
    // Une ligne d'historique par booster (1 ms d'écart pour garder l'ordre d'ouverture).
    const history = packs.map((cards, index) => ({ id: crypto.randomUUID(), at: new Date(start + index).toISOString(), cards }));
    const lastAt = history[history.length - 1].at;
    const gains = new Map<string, number>();
    for (const { cosmeticId } of results) gains.set(cosmeticId, (gains.get(cosmeticId) ?? 0) + 1);
    const inventory = [...gains].map(([id, n]) => ({ id, n }));

    const db = env.DB;
    // Nombre d'instructions constant quel que soit `count` (limite D1 de 50 requêtes par invocation) :
    // les listes passent en JSON (json_each). Atomicité : débit conditionnel, puis journal (changes() > 0),
    // puis toutes les écritures gardées par l'existence de la transaction de débit.
    const guard = 'EXISTS (SELECT 1 FROM wallet_transactions WHERE id = ?)';
    const wishlisted = await db.prepare(`SELECT cosmetic_id FROM wishlist WHERE user_id = ? AND cosmetic_id IN (SELECT value FROM json_each(?))`)
      .bind(user.id, JSON.stringify(inventory.map((entry) => entry.id))).all<{ cosmetic_id: string }>();
    const wishedIds = (wishlisted.results ?? []).map((row) => row.cosmetic_id);

    const batch = await db.batch([
      db.prepare(`UPDATE player_profiles
        SET coins = coins - ?, boosters_opened = boosters_opened + ?, updated_at = ?
        WHERE user_id = ? AND coins >= ?`).bind(totalPrice, count, now, user.id, totalPrice),
      db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT ?, ?, 'coins', ?, ?, ? WHERE changes() > 0`).bind(txId, user.id, -totalPrice, `booster:${booster.id}`, now),
      db.prepare(`INSERT INTO player_inventory (user_id, cosmetic_id, count, first_obtained, last_obtained, favorite)
        SELECT ?, json_extract(value, '$.id'), json_extract(value, '$.n'), ?, ?, 0 FROM json_each(?) WHERE ${guard}
        ON CONFLICT(user_id, cosmetic_id) DO UPDATE SET
          count = player_inventory.count + excluded.count,
          last_obtained = excluded.last_obtained`)
        .bind(user.id, now, lastAt, JSON.stringify(inventory), txId),
      db.prepare(`INSERT INTO booster_history (id, user_id, booster_id, opened_at, cards_json)
        SELECT json_extract(value, '$.id'), ?, ?, json_extract(value, '$.at'), json_extract(value, '$.cards')
        FROM json_each(?) WHERE ${guard}`)
        .bind(user.id, booster.id, JSON.stringify(history), txId),
      ...wishlistHitStatements(env, user.id, wishedIds, guard, [txId], now),
    ]);
    if (Number(batch[0]?.meta.changes ?? 0) !== 1) return fail(request, 'insufficient_coins', 409);

    return json({ results, packs, wishlistHits: wishedIds, player: await loadPlayerState(env, user.id) });
  } catch (error) {
    console.error('Erreur ouverture booster:', error);
    return fail(request, 'catalogue_unavailable', 502);
  }
};
