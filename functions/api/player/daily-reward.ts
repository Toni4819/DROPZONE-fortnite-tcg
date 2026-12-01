import { fail, getAuthenticatedUser, json, today, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';
import { streakReward } from '../../../src/data/economy';

// Connexion quotidienne avec série : la récompense augmente sur un cycle de 7 jours
// et la série repart à 1 si un jour est manqué (dates UTC).
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);

  try {
    const day = today();
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const row = await env.DB.prepare('SELECT last_daily_reward, streak FROM player_profiles WHERE user_id = ?')
      .bind(user.id).first<{ last_daily_reward: string | null; streak: number }>();
    if (!row) return fail(request, 'load_failed', 404);
    if (row.last_daily_reward === day) return fail(request, 'daily_already_claimed', 409);

    const streak = row.last_daily_reward === yesterday ? Number(row.streak) + 1 : 1;
    const reward = streakReward(streak);
    const now = new Date().toISOString();
    const db = env.DB;
    // Concurrence optimiste : l'UPDATE n'a lieu que si last_daily_reward n'a pas changé depuis la lecture.
    const statements = [
      db.prepare(`UPDATE player_profiles
        SET coins = coins + ?, crowns = crowns + ?, streak = ?, best_streak = MAX(best_streak, ?),
            last_daily_reward = ?, updated_at = ?
        WHERE user_id = ? AND last_daily_reward IS ?`)
        .bind(reward.coins, reward.crowns, streak, streak, day, now, user.id, row.last_daily_reward),
      db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT ?, ?, 'coins', ?, 'daily_reward', ? WHERE changes() > 0`)
        .bind(crypto.randomUUID(), user.id, reward.coins, now),
    ];
    if (reward.crowns > 0) {
      statements.push(db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT ?, ?, 'crowns', ?, 'daily_reward', ? WHERE changes() > 0`)
        .bind(crypto.randomUUID(), user.id, reward.crowns, now));
    }
    const [result] = await db.batch(statements);
    if (!Number(result?.meta.changes ?? 0)) return fail(request, 'daily_already_claimed', 409);

    return json({ player: await loadPlayerState(env, user.id), streak, reward });
  } catch (error) {
    console.error('Erreur récompense quotidienne:', error);
    return fail(request, 'server_error', 500);
  }
};
