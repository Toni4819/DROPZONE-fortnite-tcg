import { fail, getAuthenticatedUser, json, type Env } from '../_shared/auth';
import { ensureProfile, loadPlayerState } from '../_shared/player-state';

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);

  try {
    await ensureProfile(env, user);
    const player = await loadPlayerState(env, user.id);
    return json({ player, account: { id: user.id, email: user.email } });
  } catch (error) {
    console.error('Erreur de chargement du joueur:', error);
    return fail(request, 'load_failed', 500);
  }
};
