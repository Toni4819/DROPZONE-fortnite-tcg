import { fail, getAuthenticatedUser, json, type Env } from '../../_shared/auth';
import type { PublicProfile } from '../../../src/types';

interface ProfileRow {
  user_id: string; username: string; avatar: string; created_at: string; boosters_opened: number;
  streak: number; best_streak: number; last_daily_reward: string | null;
}

// GET ?id=<uuid> : profil public et casier (collection) d'un joueur.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const id = (new URL(request.url).searchParams.get('id') || '').trim();
  if (!id || id.length > 64) return fail(request, 'invalid_request', 400);

  try {
    const db = env.DB;
    const [profileResult, inventoryResult, achievementsResult, relationResult] = await db.batch([
      db.prepare(`SELECT user_id, username, avatar, created_at, boosters_opened, streak, best_streak, last_daily_reward
        FROM player_profiles WHERE user_id = ?`).bind(id),
      db.prepare('SELECT cosmetic_id, count, favorite FROM player_inventory WHERE user_id = ?').bind(id),
      db.prepare(`SELECT COUNT(*) AS total FROM quest_claims WHERE user_id = ? AND quest_id LIKE 'a\\_%' ESCAPE '\\'`).bind(id),
      db.prepare(`SELECT
        EXISTS (SELECT 1 FROM friendships WHERE user_id = ?1 AND friend_id = ?2) AS friend,
        EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ?2 AND to_id = ?1) AS incoming,
        EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ?1 AND to_id = ?2) AS outgoing`).bind(user.id, id),
    ]);
    const profile = (profileResult.results as ProfileRow[] | undefined)?.[0];
    if (!profile) return fail(request, 'user_not_found', 404);

    const collection: Record<string, number> = {};
    const favorites: string[] = [];
    let totalCards = 0;
    for (const row of (inventoryResult.results ?? []) as Array<{ cosmetic_id: string; count: number; favorite: number }>) {
      collection[row.cosmetic_id] = Number(row.count);
      totalCards += Number(row.count);
      if (Number(row.favorite) === 1) favorites.push(row.cosmetic_id);
    }
    const relation = ((relationResult.results ?? []) as Array<{ friend: number; incoming: number; outgoing: number }>)[0];
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const streakAlive = profile.last_daily_reward !== null && profile.last_daily_reward >= yesterday;

    const result: PublicProfile = {
      id: profile.user_id,
      username: profile.username,
      avatar: profile.avatar,
      createdAt: profile.created_at,
      boostersOpened: Number(profile.boosters_opened),
      streak: streakAlive ? Number(profile.streak) : 0,
      bestStreak: Number(profile.best_streak),
      uniqueCards: Object.keys(collection).length,
      totalCards,
      achievements: Number(((achievementsResult.results ?? []) as Array<{ total: number }>)[0]?.total ?? 0),
      collection,
      favorites,
      relation: profile.user_id === user.id ? 'self'
        : relation?.friend ? 'friend' : relation?.incoming ? 'incoming' : relation?.outgoing ? 'outgoing' : 'none',
    };
    return json({ profile: result });
  } catch (error) {
    console.error('Erreur profil public:', error);
    return fail(request, 'server_error', 500);
  }
};
