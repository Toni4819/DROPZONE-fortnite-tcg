import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { getCatalogue } from '../../_shared/catalog';
import { loadPlayerState, wishlistHitStatements } from '../../_shared/player-state';
import { CRAFT_COST } from '../../../src/data/economy';
import { getTcgRarityById } from '../../../src/data/rarity';

interface CraftInput { cosmeticId?: unknown; }

// Fabrique une carte non possédée contre des Couronnes (monnaie de prestige).
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<CraftInput>(request);
  if (!body || typeof body.cosmeticId !== 'string' || body.cosmeticId.length > 100) return fail(request, 'invalid_request', 400);
  const cosmeticId = body.cosmeticId;

  try {
    const catalogue = await getCatalogue();
    if (!catalogue.ids.has(cosmeticId)) return fail(request, 'card_unknown', 404);
    const cost = CRAFT_COST[getTcgRarityById(cosmeticId)];
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();
    const db = env.DB;
    const [debit] = await db.batch([
      // Débit conditionnel : solde suffisant ET carte pas encore possédée.
      db.prepare(`UPDATE player_profiles SET crowns = crowns - ?, updated_at = ?
        WHERE user_id = ? AND crowns >= ?
          AND NOT EXISTS (SELECT 1 FROM player_inventory WHERE user_id = ? AND cosmetic_id = ?)`)
        .bind(cost, now, user.id, cost, user.id, cosmeticId),
      db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT ?, ?, 'crowns', ?, ?, ? WHERE changes() > 0`).bind(txId, user.id, -cost, `craft:${cosmeticId}`, now),
      db.prepare(`INSERT INTO player_inventory (user_id, cosmetic_id, count, first_obtained, last_obtained, favorite)
        SELECT ?, ?, 1, ?, ?, 0 WHERE changes() > 0`).bind(user.id, cosmeticId, now, now),
      ...wishlistHitStatements(env, user.id, [cosmeticId], 'EXISTS (SELECT 1 FROM wallet_transactions WHERE id = ?)', [txId], now),
    ]);
    if (!Number(debit?.meta.changes ?? 0)) {
      const owned = await db.prepare('SELECT 1 FROM player_inventory WHERE user_id = ? AND cosmetic_id = ?').bind(user.id, cosmeticId).first();
      return fail(request, owned ? 'card_already_owned' : 'insufficient_crowns', 409);
    }
    return json({ player: await loadPlayerState(env, user.id), cost });
  } catch (error) {
    console.error('Erreur fabrication:', error);
    return fail(request, 'server_error', 500);
  }
};
