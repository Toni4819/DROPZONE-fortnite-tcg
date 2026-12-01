import { getAuthenticatedUser, json, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';

// Reset only the collection and opening history. Wallet balance and its ledger
// are intentionally preserved so this endpoint cannot be used to mint coins.
export const onRequestPost = async (context: { request: Request; env: Env }) => {
  const user = await getAuthenticatedUser(context.request, context.env);
  if (!user) return json({ error: 'Connexion requise.' }, 401);

  const now = new Date().toISOString();
  await context.env.DB.batch([
    context.env.DB.prepare('DELETE FROM player_inventory WHERE user_id = ?').bind(user.id),
    context.env.DB.prepare('DELETE FROM booster_history WHERE user_id = ?').bind(user.id),
    context.env.DB.prepare(`UPDATE player_profiles SET boosters_opened = 0, updated_at = ? WHERE user_id = ?`).bind(now, user.id),
  ]);
  return json({ player: await loadPlayerState(context.env, user.id) });
};
