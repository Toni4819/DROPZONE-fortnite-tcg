import { fail, getAuthenticatedUser, json, type Env } from '../../_shared/auth';

// POST : marque toutes les notifications du joueur comme lues.
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  try {
    await env.DB.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
      .bind(new Date().toISOString(), user.id).run();
    return json({ ok: true });
  } catch (error) {
    console.error('Erreur notifications:', error);
    return fail(request, 'server_error', 500);
  }
};
