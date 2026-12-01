import { fail, getAuthenticatedUser, json, type Env } from '../../_shared/auth';

// Expressions SQL fixes (jamais construites à partir de l'entrée utilisateur).
const BOARDS: Record<string, string> = {
  collection: '(SELECT COUNT(*) FROM player_inventory i WHERE i.user_id = p.user_id)',
  boosters: 'p.boosters_opened',
  prestige: `(SELECT COALESCE(SUM(amount), 0) FROM wallet_transactions w WHERE w.user_id = p.user_id AND w.currency = 'crowns' AND w.amount > 0)`,
  streak: 'p.best_streak',
};

// GET ?by=collection|boosters|prestige|streak : top 50 + rang du joueur.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const by = new URL(request.url).searchParams.get('by') || 'collection';
  const expression = BOARDS[by];
  if (!expression) return fail(request, 'invalid_request', 400);

  try {
    const db = env.DB;
    const [top, mine] = await db.batch([
      db.prepare(`SELECT p.user_id AS id, p.username, p.avatar, ${expression} AS value
        FROM player_profiles p ORDER BY value DESC, p.created_at ASC LIMIT 50`),
      db.prepare(`WITH scores AS (SELECT p.user_id, ${expression} AS value FROM player_profiles p)
        SELECT (SELECT value FROM scores WHERE user_id = ?1) AS value,
               (SELECT COUNT(*) FROM scores WHERE value > (SELECT value FROM scores WHERE user_id = ?1)) + 1 AS rank`).bind(user.id),
    ]);
    const me = ((mine.results ?? []) as Array<{ value: number; rank: number }>)[0];
    return json({ by, entries: top.results ?? [], me: me ? { value: Number(me.value ?? 0), rank: Number(me.rank) } : null });
  } catch (error) {
    console.error('Erreur classement:', error);
    return fail(request, 'server_error', 500);
  }
};
