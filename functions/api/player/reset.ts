import { fail, getAuthenticatedUser, json, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';

// Réinitialise uniquement la collection et l'historique d'ouvertures. Les soldes, le journal
// des transactions et les quêtes réclamées sont conservés volontairement : cet endpoint ne doit
// jamais permettre de créer de la valeur.
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);

  try {
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM player_inventory WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM booster_history WHERE user_id = ?').bind(user.id),
      env.DB.prepare('UPDATE player_profiles SET boosters_opened = 0, updated_at = ? WHERE user_id = ?').bind(now, user.id),
    ]);
    return json({ player: await loadPlayerState(env, user.id) });
  } catch (error) {
    console.error('Erreur réinitialisation:', error);
    return fail(request, 'server_error', 500);
  }
};
