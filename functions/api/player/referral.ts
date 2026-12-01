import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { loadPlayerState } from '../../_shared/player-state';
import { REFERRAL } from '../../../src/data/economy';

interface ReferralInput { code?: unknown; }

// Enregistre le parrain du joueur (une seule fois, dans les 7 jours suivant l'inscription).
// La récompense est versée plus tard, quand le filleul a réclamé assez de quêtes (voir quests/claim).
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<ReferralInput>(request);
  const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{8}$/.test(code)) return fail(request, 'referral_invalid', 400);

  try {
    const [referrer, me] = await Promise.all([
      env.DB.prepare('SELECT user_id FROM player_profiles WHERE referral_code = ?').bind(code).first<{ user_id: string }>(),
      env.DB.prepare('SELECT created_at FROM player_profiles WHERE user_id = ?').bind(user.id).first<{ created_at: string }>(),
    ]);
    if (!referrer) return fail(request, 'referral_invalid', 404);
    if (referrer.user_id === user.id) return fail(request, 'referral_self', 400);
    if (!me) return fail(request, 'load_failed', 404);
    if (Date.now() - new Date(me.created_at).getTime() > REFERRAL.windowDays * 86_400_000) return fail(request, 'referral_expired', 409);

    const result = await env.DB.prepare('INSERT OR IGNORE INTO referrals (referee_id, referrer_id, created_at) VALUES (?, ?, ?)')
      .bind(user.id, referrer.user_id, new Date().toISOString()).run();
    if (!result.meta.changes) return fail(request, 'referral_already', 409);
    return json({ player: await loadPlayerState(env, user.id) });
  } catch (error) {
    console.error('Erreur parrainage:', error);
    return fail(request, 'server_error', 500);
  }
};
