import { getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';

interface ProfileInput { name?: unknown; avatar?: unknown; }

export const onRequestPatch = async (context: { request: Request; env: Env }) => {
  const user = await getAuthenticatedUser(context.request, context.env);
  if (!user) return json({ error: 'Connexion requise.' }, 401);

  const body = await readJson<ProfileInput>(context.request);
  if (!body) return json({ error: 'Requête invalide.' }, 400);

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const avatar = typeof body.avatar === 'string' ? body.avatar.trim() : '';
  if (name.length < 1 || name.length > 24) return json({ error: 'Le pseudo doit contenir entre 1 et 24 caractères.' }, 400);
  if (avatar.length > 500) return json({ error: 'URL d’avatar trop longue.' }, 400);
  if (avatar) {
    try {
      const url = new URL(avatar);
      if (url.protocol !== 'https:') throw new Error('Protocole invalide');
    } catch {
      return json({ error: 'L’avatar doit être une URL HTTPS valide.' }, 400);
    }
  }

  await context.env.DB.prepare(`UPDATE player_profiles SET display_name = ?, avatar = ?, updated_at = ? WHERE user_id = ?`)
    .bind(name, avatar, new Date().toISOString(), user.id).run();
  return json({ ok: true, name, avatar });
};
