import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';
import { RECYCLE_VALUE } from '../../../src/data/economy';
import { getTcgRarityById } from '../../../src/data/rarity';

interface RecycleInput { cosmeticId?: unknown; }

// Recycle tous les doublons d'une carte (garde 1 exemplaire) contre des Couronnes.
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<RecycleInput>(request);
  if (!body || typeof body.cosmeticId !== 'string' || body.cosmeticId.length > 100) return fail(request, 'invalid_request', 400);
  const cosmeticId = body.cosmeticId;

  try {
    const row = await env.DB.prepare('SELECT count FROM player_inventory WHERE user_id = ? AND cosmetic_id = ?')
      .bind(user.id, cosmeticId).first<{ count: number }>();
    const count = Number(row?.count ?? 0);
    if (count < 2) return fail(request, row ? 'no_duplicates' : 'card_not_owned', 409);

    const extras = count - 1;
    const crowns = extras * RECYCLE_VALUE[getTcgRarityById(cosmeticId)];
    const now = new Date().toISOString();
    // Concurrence optimiste sur le nombre d'exemplaires lu, puis crédit chaîné.
    const [update] = await env.DB.batch([
      env.DB.prepare('UPDATE player_inventory SET count = 1 WHERE user_id = ? AND cosmetic_id = ? AND count = ?').bind(user.id, cosmeticId, count),
      env.DB.prepare('UPDATE player_profiles SET crowns = crowns + ?, updated_at = ? WHERE user_id = ? AND changes() > 0').bind(crowns, now, user.id),
      env.DB.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT ?, ?, 'crowns', ?, ?, ? WHERE changes() > 0`).bind(crypto.randomUUID(), user.id, crowns, `recycle:${cosmeticId}`, now),
    ]);
    if (!Number(update?.meta.changes ?? 0)) return fail(request, 'no_duplicates', 409);
    return json({ player: await loadPlayerState(env, user.id), crowns, recycled: extras });
  } catch (error) {
    console.error('Erreur recyclage:', error);
    return fail(request, 'server_error', 500);
  }
};
