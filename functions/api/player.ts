import { getAuthenticatedUser, json, type Env } from '../_shared/auth';
import { ensureProfile, loadPlayerState } from '../_shared/player-state';

export const onRequestGet = async (context: { request: Request; env: Env }) => {
  const user = await getAuthenticatedUser(context.request, context.env);
  if (!user) return json({ error: 'Connexion requise.' }, 401);

  try {
    await ensureProfile(context.env, user);
    const player = await loadPlayerState(context.env, user.id);
    return json({ player, account: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    console.error('Erreur de chargement du joueur:', error);
    return json({ error: 'Impossible de charger ton profil.' }, 500);
  }
};
