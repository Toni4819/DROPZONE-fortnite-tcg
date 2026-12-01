import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { USERNAME_PATTERN } from '../../../src/data/economy';

interface ProfileInput { username?: unknown; avatar?: unknown; }

function validAvatar(avatar: string): boolean {
  if (!avatar) return true;
  if (avatar.length > 500) return false;
  try { return new URL(avatar).protocol === 'https:'; } catch { return false; }
}

// Modifie le pseudo (unique, insensible à la casse) et l'avatar. Le compte reste identifié par son UUID.
export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);

  const body = await readJson<ProfileInput>(request);
  if (!body) return fail(request, 'invalid_request', 400);
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const avatar = typeof body.avatar === 'string' ? body.avatar.trim() : '';
  if (!USERNAME_PATTERN.test(username)) return fail(request, 'invalid_username', 400);
  if (!validAvatar(avatar)) return fail(request, 'invalid_avatar', 400);

  try {
    const taken = await env.DB.prepare('SELECT 1 FROM player_profiles WHERE username = ? AND user_id <> ?').bind(username, user.id).first();
    if (taken) return fail(request, 'username_taken', 409);
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare('UPDATE player_profiles SET username = ?, avatar = ?, updated_at = ? WHERE user_id = ?').bind(username, avatar, now, user.id),
      // Nom Better Auth gardé synchronisé (dates Better Auth en millisecondes).
      env.DB.prepare('UPDATE `user` SET name = ?, updatedAt = ? WHERE id = ?').bind(username, Date.now(), user.id),
    ]);
    return json({ ok: true, username, avatar });
  } catch (error) {
    // Collision simultanée sur l'index UNIQUE.
    if (error instanceof Error && error.message.includes('UNIQUE')) return fail(request, 'username_taken', 409);
    console.error('Erreur profil:', error);
    return fail(request, 'server_error', 500);
  }
};
