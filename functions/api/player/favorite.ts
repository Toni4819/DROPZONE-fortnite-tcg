import { getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';

interface FavoriteInput { cosmeticId?: unknown; favorite?: unknown; }

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  const user = await getAuthenticatedUser(context.request, context.env);
  if (!user) return json({ error: 'Connexion requise.' }, 401);
  const body = await readJson<FavoriteInput>(context.request);
  if (!body || typeof body.cosmeticId !== 'string' || body.cosmeticId.length > 100 || typeof body.favorite !== 'boolean') {
    return json({ error: 'Données invalides.' }, 400);
  }
  const result = await context.env.DB.prepare(`UPDATE player_inventory SET favorite = ? WHERE user_id = ? AND cosmetic_id = ?`)
    .bind(body.favorite ? 1 : 0, user.id, body.cosmeticId).run();
  if (!result.meta.changes) return json({ error: 'Cette carte ne figure pas dans ta collection.' }, 404);
  return json({ ok: true });
};
