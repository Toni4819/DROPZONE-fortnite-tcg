import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { getCatalogue, secureRandom } from '../../_shared/catalog';
import { loadPlayerState, wishlistHitStatements } from '../../_shared/player-state';
import { findBooster } from '../../../src/data/boosters';
import { BOOSTER_ODDS, getTcgRarityById, RARITIES } from '../../../src/data/rarity';
import type { PullCard, TcgRarity } from '../../../src/types';

interface OpenInput { boosterId?: unknown; }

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

    const results: PullCard[] = [];
    for (let index = 0; index < booster.cards; index++) {
      const target = pickRarity(BOOSTER_ODDS);
      // Si la catégorie n'a aucune carte de cette rareté, on descend jusqu'à en trouver une.
      let candidates: string[] = [];
      for (let level = RARITIES.indexOf(target); level >= 0 && !candidates.length; level--) candidates = byRarity.get(RARITIES[level]) ?? [];
      if (!candidates.length) candidates = pool;
      const cosmeticId = candidates[Math.floor(secureRandom() * candidates.length)];
      results.push({ cosmeticId, rarity: getTcgRarityById(cosmeticId) });
    }

    const now = new Date().toISOString();
    const historyId = crypto.randomUUID();
    const db = env.DB;
    // Chaîne atomique : chaque écriture dépend du succès de la précédente (changes() > 0),
    // et tout part du débit conditionnel du solde.
    const statements = [
      db.prepare(`UPDATE player_profiles
        SET coins = coins - ?, boosters_opened = boosters_opened + 1, updated_at = ?
        WHERE user_id = ? AND coins >= ?`).bind(booster.price, now, user.id, booster.price),
      db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT ?, ?, 'coins', ?, ?, ? WHERE changes() > 0`).bind(crypto.randomUUID(), user.id, -booster.price, `booster:${booster.id}`, now),
    ];
    for (const { cosmeticId } of results) {
      statements.push(db.prepare(`INSERT INTO player_inventory
        (user_id, cosmetic_id, count, first_obtained, last_obtained, favorite)
        SELECT ?, ?, 1, ?, ?, 0 WHERE changes() > 0
        ON CONFLICT(user_id, cosmetic_id) DO UPDATE SET
          count = player_inventory.count + 1,
          last_obtained = excluded.last_obtained`)
        .bind(user.id, cosmeticId, now, now));
    }
    statements.push(db.prepare(`INSERT INTO booster_history (id, user_id, booster_id, opened_at, cards_json)
      SELECT ?, ?, ?, ?, ? WHERE changes() > 0`)
      .bind(historyId, user.id, booster.id, now, JSON.stringify(results)));

    // Wishlist : lue avant l'écriture pour signaler les cartes concernées au client.
    const wishlisted = await db.prepare(`SELECT cosmetic_id FROM wishlist WHERE user_id = ? AND cosmetic_id IN (${results.map(() => '?').join(', ')})`)
      .bind(user.id, ...results.map((card) => card.cosmeticId)).all<{ cosmetic_id: string }>();
    const wishedIds = (wishlisted.results ?? []).map((row) => row.cosmetic_id);
    statements.push(...wishlistHitStatements(env, user.id, wishedIds, 'EXISTS (SELECT 1 FROM booster_history WHERE id = ?)', [historyId], now));

    const batch = await db.batch(statements);
    if (Number(batch[0]?.meta.changes ?? 0) !== 1) return fail(request, 'insufficient_coins', 409);

    return json({ results, wishlistHits: wishedIds, player: await loadPlayerState(env, user.id) });
  } catch (error) {
    console.error('Erreur ouverture booster:', error);
    return fail(request, 'catalogue_unavailable', 502);
  }
};
