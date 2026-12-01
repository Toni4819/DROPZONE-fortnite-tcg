import { getAuthenticatedUser, json, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  const user = await getAuthenticatedUser(context.request, context.env);
  if (!user) return json({ error: 'Connexion requise.' }, 401);

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const result = await context.env.DB.prepare(`UPDATE player_profiles
    SET coins = coins + 150, last_daily_reward = ?, updated_at = ?
    WHERE user_id = ? AND (last_daily_reward IS NULL OR last_daily_reward <> ?)`)
    .bind(today, now, user.id, today).run();

  if (!result.meta.changes) return json({ error: 'Ta récompense quotidienne a déjà été récupérée.' }, 409);
  await context.env.DB.prepare(`INSERT INTO wallet_transactions (id, user_id, amount, reason, created_at)
    VALUES (?, ?, 150, 'daily_reward', ?)`)
    .bind(crypto.randomUUID(), user.id, now).run();

  return json({ player: await loadPlayerState(context.env, user.id), claimed: 150 });
};
