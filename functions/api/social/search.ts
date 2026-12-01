import { fail, getAuthenticatedUser, json, type Env } from '../../_shared/auth';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET ?q= : recherche par début de pseudo (insensible à la casse) ou par UUID exact.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const query = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 36);
  if (!query) return json({ users: [] });

  try {
    if (UUID.test(query)) {
      const result = await env.DB.prepare('SELECT user_id AS id, username, avatar FROM player_profiles WHERE user_id = ?').bind(query.toLowerCase()).all();
      return json({ users: result.results ?? [] });
    }
    const escaped = query.replace(/[\\%_]/g, (char) => `\\${char}`);
    const result = await env.DB.prepare(`SELECT user_id AS id, username, avatar FROM player_profiles
      WHERE username LIKE ? ESCAPE '\\' ORDER BY length(username), username LIMIT 20`).bind(`${escaped}%`).all();
    return json({ users: result.results ?? [] });
  } catch (error) {
    console.error('Erreur recherche:', error);
    return fail(request, 'server_error', 500);
  }
};
