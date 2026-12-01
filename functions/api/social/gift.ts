import { fail, getAuthenticatedUser, json, readJson, today, type Env } from '../../_shared/auth';
import { loadPlayerState, notificationStatement, wishlistHitStatements } from '../../_shared/player-state';
import { GIFT_DAILY_LIMIT } from '../../../src/data/economy';

interface GiftInput { friendId?: unknown; cosmeticId?: unknown; }

// Offre un exemplaire en double à un ami (limite quotidienne).
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<GiftInput>(request);
  if (!body || typeof body.friendId !== 'string' || body.friendId.length > 64 || typeof body.cosmeticId !== 'string' || body.cosmeticId.length > 100) {
    return fail(request, 'invalid_request', 400);
  }
  const friendId = body.friendId;
  const cosmeticId = body.cosmeticId;
  const db = env.DB;
  const day = today();

  try {
    // Contrôles préalables pour des messages d'erreur précis ; ils sont répétés dans l'UPDATE pour l'atomicité.
    const [friendship, card, sent] = await Promise.all([
      db.prepare('SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?').bind(user.id, friendId).first(),
      db.prepare('SELECT count FROM player_inventory WHERE user_id = ? AND cosmetic_id = ?').bind(user.id, cosmeticId).first<{ count: number }>(),
      db.prepare('SELECT COUNT(*) AS total FROM gifts WHERE from_user_id = ? AND created_at >= ?').bind(user.id, day).first<{ total: number }>(),
    ]);
    if (!friendship) return fail(request, 'not_friends', 403);
    if (!card) return fail(request, 'card_not_owned', 404);
    if (Number(card.count) < 2) return fail(request, 'gift_duplicates_only', 409);
    if (Number(sent?.total ?? 0) >= GIFT_DAILY_LIMIT) return fail(request, 'gift_limit', 429);

    const now = new Date().toISOString();
    const giftId = crypto.randomUUID();
    const guard = 'EXISTS (SELECT 1 FROM gifts WHERE id = ?)';
    const [debit] = await db.batch([
      db.prepare(`UPDATE player_inventory SET count = count - 1
        WHERE user_id = ? AND cosmetic_id = ? AND count >= 2
          AND EXISTS (SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?)
          AND (SELECT COUNT(*) FROM gifts WHERE from_user_id = ? AND created_at >= ?) < ?`)
        .bind(user.id, cosmeticId, user.id, friendId, user.id, day, GIFT_DAILY_LIMIT),
      db.prepare(`INSERT INTO gifts (id, from_user_id, to_user_id, cosmetic_id, created_at)
        SELECT ?, ?, ?, ?, ? WHERE changes() > 0`).bind(giftId, user.id, friendId, cosmeticId, now),
      db.prepare(`INSERT INTO player_inventory (user_id, cosmetic_id, count, first_obtained, last_obtained, favorite)
        SELECT ?, ?, 1, ?, ?, 0 WHERE ${guard}
        ON CONFLICT(user_id, cosmetic_id) DO UPDATE SET count = player_inventory.count + 1, last_obtained = excluded.last_obtained`)
        .bind(friendId, cosmeticId, now, now, giftId),
      notificationStatement(env, friendId, 'gift_received', user.id, cosmeticId, null, guard, [giftId], now),
      ...wishlistHitStatements(env, friendId, [cosmeticId], guard, [giftId], now),
    ]);
    if (!Number(debit?.meta.changes ?? 0)) return fail(request, 'gift_limit', 409);
    return json({ player: await loadPlayerState(env, user.id) });
  } catch (error) {
    console.error('Erreur cadeau:', error);
    return fail(request, 'server_error', 500);
  }
};
