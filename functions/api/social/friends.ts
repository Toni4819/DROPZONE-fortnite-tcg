import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../_shared/auth';
import { notificationStatement } from '../../_shared/player-state';
import { FRIENDS_MAX } from '../../../src/data/economy';

interface FriendRow { id: string; username: string; avatar: string; since?: string; }
interface FriendInput { action?: unknown; userId?: unknown; }

const ACTIONS = new Set(['request', 'accept', 'decline', 'remove']);

// GET : amis, demandes reçues et envoyées.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  try {
    const db = env.DB;
    const [friends, incoming, outgoing] = await db.batch([
      db.prepare(`SELECT p.user_id AS id, p.username, p.avatar, f.since FROM friendships f
        JOIN player_profiles p ON p.user_id = f.friend_id WHERE f.user_id = ? ORDER BY p.username`).bind(user.id),
      db.prepare(`SELECT p.user_id AS id, p.username, p.avatar FROM friend_requests r
        JOIN player_profiles p ON p.user_id = r.from_id WHERE r.to_id = ? ORDER BY r.created_at DESC`).bind(user.id),
      db.prepare(`SELECT p.user_id AS id, p.username, p.avatar FROM friend_requests r
        JOIN player_profiles p ON p.user_id = r.to_id WHERE r.from_id = ? ORDER BY r.created_at DESC`).bind(user.id),
    ]);
    return json({
      friends: (friends.results ?? []) as FriendRow[],
      incoming: (incoming.results ?? []) as FriendRow[],
      outgoing: (outgoing.results ?? []) as FriendRow[],
    });
  } catch (error) {
    console.error('Erreur liste d’amis:', error);
    return fail(request, 'server_error', 500);
  }
};

// POST { action: request | accept | decline | remove, userId }
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<FriendInput>(request);
  if (!body || typeof body.action !== 'string' || !ACTIONS.has(body.action) || typeof body.userId !== 'string' || body.userId.length > 64) {
    return fail(request, 'invalid_request', 400);
  }
  const other = body.userId;
  if (other === user.id) return fail(request, 'friend_self', 400);
  const db = env.DB;
  const now = new Date().toISOString();

  try {
    const target = await db.prepare('SELECT 1 FROM player_profiles WHERE user_id = ?').bind(other).first();
    if (!target) return fail(request, 'user_not_found', 404);

    if (body.action === 'decline') {
      await db.prepare('DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').bind(other, user.id, user.id, other).run();
      return json({ ok: true });
    }
    if (body.action === 'remove') {
      await db.prepare('DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').bind(user.id, other, other, user.id).run();
      return json({ ok: true });
    }

    const already = await db.prepare('SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?').bind(user.id, other).first();
    if (already) return fail(request, 'friend_already', 409);
    const reverse = await db.prepare('SELECT 1 FROM friend_requests WHERE from_id = ? AND to_id = ?').bind(other, user.id).first();

    if (body.action === 'accept' || reverse) {
      if (!reverse) return fail(request, 'friend_request_missing', 404);
      const count = await db.prepare('SELECT COUNT(*) AS total FROM friendships WHERE user_id = ?').bind(user.id).first<{ total: number }>();
      if (Number(count?.total ?? 0) >= FRIENDS_MAX) return fail(request, 'friend_limit', 409);
      // Suppression de la demande puis amitié dans les deux sens, uniquement si la demande existait encore.
      const guard = 'EXISTS (SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ? AND since = ?)';
      await db.batch([
        db.prepare('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?').bind(other, user.id),
        db.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, since) SELECT ?, ?, ? WHERE changes() > 0').bind(user.id, other, now),
        db.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, since) SELECT ?, ?, ? WHERE changes() > 0').bind(other, user.id, now),
        db.prepare('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?').bind(user.id, other),
        notificationStatement(env, other, 'friend_accepted', user.id, null, null, guard, [user.id, other, now], now),
      ]);
      return json({ ok: true, status: 'friend' });
    }

    const result = await db.prepare('INSERT OR IGNORE INTO friend_requests (from_id, to_id, created_at) VALUES (?, ?, ?)').bind(user.id, other, now).run();
    if (result.meta.changes) {
      await notificationStatement(env, other, 'friend_request', user.id, null, null, '1 = 1', [], now).run();
    }
    return json({ ok: true, status: 'outgoing' });
  } catch (error) {
    console.error('Erreur amis:', error);
    return fail(request, 'server_error', 500);
  }
};
