import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { getCatalogue } from '../../_shared/catalog';
import { WISHLIST_MAX } from '../../../src/data/economy';

interface WishlistInput { cosmeticId?: unknown; wished?: unknown; }

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<WishlistInput>(request);
  if (!body || typeof body.cosmeticId !== 'string' || body.cosmeticId.length > 100 || typeof body.wished !== 'boolean') {
    return fail(request, 'invalid_request', 400);
  }
  const cosmeticId = body.cosmeticId;

  try {
    if (!body.wished) {
      await env.DB.prepare('DELETE FROM wishlist WHERE user_id = ? AND cosmetic_id = ?').bind(user.id, cosmeticId).run();
      return json({ ok: true });
    }
    const catalogue = await getCatalogue();
    if (!catalogue.ids.has(cosmeticId)) return fail(request, 'card_unknown', 404);
    const owned = await env.DB.prepare('SELECT 1 FROM player_inventory WHERE user_id = ? AND cosmetic_id = ?').bind(user.id, cosmeticId).first();
    if (owned) return fail(request, 'card_already_owned', 409);
    // La limite est vérifiée dans la même requête que l'insertion.
    const result = await env.DB.prepare(`INSERT OR IGNORE INTO wishlist (user_id, cosmetic_id, added_at)
      SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM wishlist WHERE user_id = ?) < ?`)
      .bind(user.id, cosmeticId, new Date().toISOString(), user.id, WISHLIST_MAX).run();
    if (!result.meta.changes) {
      const exists = await env.DB.prepare('SELECT 1 FROM wishlist WHERE user_id = ? AND cosmetic_id = ?').bind(user.id, cosmeticId).first();
      if (!exists) return fail(request, 'wishlist_full', 409);
    }
    return json({ ok: true });
  } catch (error) {
    console.error('Erreur wishlist:', error);
    return fail(request, 'server_error', 500);
  }
};
