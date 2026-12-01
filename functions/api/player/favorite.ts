import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';

interface FavoriteInput { cosmeticId?: unknown; favorite?: unknown; }

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<FavoriteInput>(request);
  if (!body || typeof body.cosmeticId !== 'string' || body.cosmeticId.length > 100 || typeof body.favorite !== 'boolean') {
    return fail(request, 'invalid_request', 400);
  }
  try {
    const result = await env.DB.prepare('UPDATE player_inventory SET favorite = ? WHERE user_id = ? AND cosmetic_id = ?')
      .bind(body.favorite ? 1 : 0, user.id, body.cosmeticId).run();
    if (!result.meta.changes) return fail(request, 'card_not_owned', 404);
    return json({ ok: true });
  } catch (error) {
    console.error('Erreur favori:', error);
    return fail(request, 'server_error', 500);
  }
};
