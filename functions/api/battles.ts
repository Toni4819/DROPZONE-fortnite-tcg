import { fail, getAuthenticatedUser, json, readJson, today, type Env } from '../_shared/auth';
import { getCatalogue, secureRandom } from '../_shared/catalog';
import { loadPlayerState } from '../_shared/player-state';
import {
  BATTLE_BOT_RARITIES, BATTLE_REWARDED_WINS_PER_DAY, BATTLE_REWARDS, BATTLE_TEAM_SIZE, battleCard, isBattleBotKind,
  simulateBattle, strongestTeam,
} from '../../src/data/combat';
import { getTcgRarityById } from '../../src/data/rarity';
import type { BattleCard, BattleEvent, BattleOpponentKind, BattleRecord, BattleResult, BattleStats, TcgRarity } from '../../src/types';

interface BattleInput { team?: unknown; opponent?: unknown; opponentId?: unknown; }

interface BattleRow {
  id: string; opponent_kind: BattleOpponentKind; opponent_id: string | null; opponent_name: string | null; result: BattleResult;
  team_json: string; opponent_team_json: string; log_json: string; reward_coins: number; reward_crowns: number; created_at: string;
}
interface StatsRow { wins: number | null; losses: number | null; draws: number | null; rewarded_today: number | null; }

const HISTORY_LIMIT = 20;

function parseList<T>(text: string): T[] {
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed as T[] : [];
  } catch { return []; }
}

function toRecord(row: BattleRow): BattleRecord {
  return {
    id: row.id,
    createdAt: row.created_at,
    opponent: { kind: row.opponent_kind, id: row.opponent_id ?? undefined, name: row.opponent_name ?? undefined },
    result: row.result,
    team: parseList<BattleCard>(row.team_json),
    opponentTeam: parseList<BattleCard>(row.opponent_team_json),
    log: parseList<BattleEvent>(row.log_json),
    reward: { coins: Number(row.reward_coins), crowns: Number(row.reward_crowns) },
  };
}

async function loadBattles(env: Env, userId: string): Promise<{ battles: BattleRecord[]; stats: BattleStats }> {
  const db = env.DB;
  const [listResult, statsResult] = await db.batch([
    db.prepare(`SELECT id, opponent_kind, opponent_id, opponent_name, result, team_json, opponent_team_json, log_json,
      reward_coins, reward_crowns, created_at FROM battles WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`).bind(userId, HISTORY_LIMIT),
    db.prepare(`SELECT SUM(result = 'win') AS wins, SUM(result = 'loss') AS losses, SUM(result = 'draw') AS draws,
      SUM(reward_coins > 0 AND created_at >= ?2) AS rewarded_today FROM battles WHERE user_id = ?1`).bind(userId, today()),
  ]);
  const stats = ((statsResult.results ?? []) as StatsRow[])[0];
  return {
    battles: ((listResult.results ?? []) as BattleRow[]).map(toRecord),
    stats: {
      wins: Number(stats?.wins ?? 0),
      losses: Number(stats?.losses ?? 0),
      draws: Number(stats?.draws ?? 0),
      rewardedToday: Number(stats?.rewarded_today ?? 0),
    },
  };
}

// Cartes du catalogue regroupées par rareté TCG (recalculé seulement quand le catalogue change).
const byRarityCache = new WeakMap<object, Map<TcgRarity, string[]>>();
function idsByRarity(catalogue: { ids: Set<string> }): Map<TcgRarity, string[]> {
  let map = byRarityCache.get(catalogue);
  if (!map) {
    map = new Map();
    for (const id of catalogue.ids) {
      const rarity = getTcgRarityById(id);
      const list = map.get(rarity);
      if (list) list.push(id);
      else map.set(rarity, [id]);
    }
    byRarityCache.set(catalogue, map);
  }
  return map;
}

function pick<T>(list: T[]): T {
  return list[Math.floor(secureRandom() * list.length)];
}

// GET : 20 derniers combats + bilan.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  try {
    return json(await loadBattles(env, user.id));
  } catch (error) {
    console.error('Erreur historique des combats:', error);
    return fail(request, 'server_error', 500);
  }
};

// POST { team: [3 cosmeticId], opponent: 'easy'|'normal'|'hard'|'player', opponentId? } : combat résolu par le serveur.
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<BattleInput>(request);
  const ids = Array.isArray(body?.team) ? body.team : [];
  if (ids.length !== BATTLE_TEAM_SIZE || !ids.every((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 100)
    || new Set(ids).size !== BATTLE_TEAM_SIZE) return fail(request, 'battle_team_invalid', 400);
  const kind = body?.opponent;
  if (kind !== 'player' && !isBattleBotKind(kind)) return fail(request, 'battle_opponent_invalid', 400);
  const opponentId = typeof body?.opponentId === 'string' ? body.opponentId.trim() : '';
  if (kind === 'player' && (!opponentId || opponentId.length > 64)) return fail(request, 'battle_opponent_invalid', 400);
  if (kind === 'player' && opponentId === user.id) return fail(request, 'battle_self', 400);

  try {
    const db = env.DB;
    // L'équipe doit être possédée : le serveur ne fait jamais confiance au client.
    const owned = await db.prepare('SELECT COUNT(*) AS total FROM player_inventory WHERE user_id = ? AND cosmetic_id IN (SELECT value FROM json_each(?))')
      .bind(user.id, JSON.stringify(ids)).first<{ total: number }>();
    if (Number(owned?.total ?? 0) !== BATTLE_TEAM_SIZE) return fail(request, 'card_not_owned', 403);
    const team = ids.map(battleCard);

    let opponentTeam: BattleCard[];
    let opponentName: string | null = null;
    if (kind === 'player') {
      const [profileResult, inventoryResult] = await db.batch([
        db.prepare('SELECT username FROM player_profiles WHERE user_id = ?').bind(opponentId),
        db.prepare('SELECT cosmetic_id FROM player_inventory WHERE user_id = ?').bind(opponentId),
      ]);
      const profile = ((profileResult.results ?? []) as Array<{ username: string }>)[0];
      if (!profile) return fail(request, 'user_not_found', 404);
      // L'adversaire défend avec ses 3 cartes les plus puissantes.
      opponentTeam = strongestTeam(((inventoryResult.results ?? []) as Array<{ cosmetic_id: string }>).map((row) => row.cosmetic_id));
      if (opponentTeam.length < BATTLE_TEAM_SIZE) return fail(request, 'battle_opponent_no_team', 409);
      opponentName = profile.username;
    } else {
      let catalogue;
      try { catalogue = await getCatalogue(); } catch (error) {
        console.error('Catalogue indisponible (combat):', error);
        return fail(request, 'catalogue_unavailable', 503);
      }
      const pools = idsByRarity(catalogue);
      const rarities = BATTLE_BOT_RARITIES[kind].filter((rarity) => pools.get(rarity)?.length);
      if (!rarities.length) return fail(request, 'catalogue_unavailable', 503);
      const chosen = new Set<string>();
      for (let attempt = 0; chosen.size < BATTLE_TEAM_SIZE && attempt < 30; attempt++) chosen.add(pick(pools.get(pick(rarities)) ?? []));
      if (chosen.size < BATTLE_TEAM_SIZE) return fail(request, 'catalogue_unavailable', 503);
      opponentTeam = [...chosen].map(battleCard);
    }

    const { result, log } = simulateBattle(team, opponentTeam, secureRandom);
    const reward = result === 'win' ? BATTLE_REWARDS[kind] : { coins: 0, crowns: 0 };
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    // La limite quotidienne est vérifiée dans l'INSERT lui-même (atomique) ; le crédit dépend de la ligne créée.
    const rewardedToday = `(SELECT COUNT(*) FROM battles WHERE user_id = ? AND reward_coins > 0 AND created_at >= ?) < ${BATTLE_REWARDED_WINS_PER_DAY}`;
    const day = today();
    const [, , , , rewardResult] = await db.batch([
      db.prepare(`INSERT INTO battles (id, user_id, opponent_kind, opponent_id, opponent_name, result, team_json, opponent_team_json, log_json,
          reward_coins, reward_crowns, created_at)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?,
          CASE WHEN ${rewardedToday} THEN ? ELSE 0 END,
          CASE WHEN ${rewardedToday} THEN ? ELSE 0 END, ?`)
        .bind(id, user.id, kind, kind === 'player' ? opponentId : null, opponentName, result, JSON.stringify(team), JSON.stringify(opponentTeam), JSON.stringify(log),
          user.id, day, reward.coins, user.id, day, reward.crowns, now),
      db.prepare(`UPDATE player_profiles SET
          coins = coins + (SELECT reward_coins FROM battles WHERE id = ?1),
          crowns = crowns + (SELECT reward_crowns FROM battles WHERE id = ?1), updated_at = ?2
        WHERE user_id = ?3 AND EXISTS (SELECT 1 FROM battles WHERE id = ?1 AND reward_coins > 0)`).bind(id, now, user.id),
      db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT lower(hex(randomblob(16))), user_id, 'coins', reward_coins, 'battle:' || opponent_kind, ? FROM battles WHERE id = ? AND reward_coins > 0`).bind(now, id),
      db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
        SELECT lower(hex(randomblob(16))), user_id, 'crowns', reward_crowns, 'battle:' || opponent_kind, ? FROM battles WHERE id = ? AND reward_crowns > 0`).bind(now, id),
      db.prepare('SELECT reward_coins, reward_crowns FROM battles WHERE id = ?').bind(id),
    ]);
    const granted = ((rewardResult.results ?? []) as Array<{ reward_coins: number; reward_crowns: number }>)[0];
    const battle: BattleRecord = {
      id, createdAt: now, opponent: { kind, id: kind === 'player' ? opponentId : undefined, name: opponentName ?? undefined },
      result, team, opponentTeam, log,
      reward: { coins: Number(granted?.reward_coins ?? 0), crowns: Number(granted?.reward_crowns ?? 0) },
    };
    const [player, history] = await Promise.all([loadPlayerState(env, user.id), loadBattles(env, user.id)]);
    return json({ battle, player, ...history });
  } catch (error) {
    console.error('Erreur combat:', error);
    return fail(request, 'server_error', 500);
  }
};
