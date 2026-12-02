import { fail, getAuthenticatedUser, json, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';
import { incomeStatus } from '../../../src/data/economy';

// Ravitaillement : le serveur recalcule les Éclats accumulés depuis la dernière récupération
// (journalisée dans wallet_transactions, reason = 'income'). Le client n'envoie rien.
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);

  try {
    const db = env.DB;
    const row = await db.prepare(`SELECT p.created_at,
        (SELECT MAX(created_at) FROM wallet_transactions WHERE user_id = p.user_id AND reason = 'income') AS last_income
      FROM player_profiles p WHERE p.user_id = ?`)
      .bind(user.id).first<{ created_at: string; last_income: string | null }>();
    if (!row) return fail(request, 'load_failed', 404);

    const since = row.last_income || row.created_at;
    const nowMs = Date.now();
    const status = incomeStatus(new Date(since).getTime(), nowMs);
    if (status.coins <= 0) return fail(request, 'income_not_ready', 409);

    const now = new Date(nowMs).toISOString();
    const txId = crypto.randomUUID();
    // 1. Journal, seulement si aucune récupération n'a eu lieu depuis la lecture (concurrence optimiste).
    // 2. Crédit, seulement si la ligne de journal ci-dessus existe (garde EXISTS).
    const [insert] = await db.batch([
      db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT ?, ?, 'coins', ?, 'income', ?
        WHERE NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE user_id = ? AND reason = 'income' AND created_at > ?)`)
        .bind(txId, user.id, status.coins, now, user.id, row.last_income ?? ''),
      db.prepare(`UPDATE player_profiles SET coins = coins + ?, updated_at = ?
        WHERE user_id = ? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE id = ?)`)
        .bind(status.coins, now, user.id, txId),
    ]);
    if (!Number(insert?.meta.changes ?? 0)) return fail(request, 'income_not_ready', 409);

    return json({ player: await loadPlayerState(env, user.id), coins: status.coins });
  } catch (error) {
    console.error('Erreur ravitaillement:', error);
    return fail(request, 'server_error', 500);
  }
};
