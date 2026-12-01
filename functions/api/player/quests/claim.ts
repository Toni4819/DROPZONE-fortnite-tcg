import { fail, getAuthenticatedUser, json, readJson, type Env } from '../../../_shared/auth';
import { loadPlayerState } from '../../../_shared/player-state';
import { REFERRAL } from '../../../../src/data/economy';
import { findQuest, isQuestComplete, questPeriod } from '../../../../src/data/quests';

interface ClaimInput { questId?: unknown; }

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(request, env);
  if (!user) return fail(request, 'auth_required', 401);
  const body = await readJson<ClaimInput>(request);
  if (!body || typeof body.questId !== 'string' || body.questId.length > 60) return fail(request, 'invalid_request', 400);
  const quest = findQuest(body.questId);
  if (!quest) return fail(request, 'quest_unknown', 404);

  try {
    // La progression est recalculée côté serveur à partir de la base.
    const state = await loadPlayerState(env, user.id);
    const day = state.quests.day;
    const period = questPeriod(quest, day);
    if (quest.kind === 'daily' && !state.quests.daily.includes(quest.id)) return fail(request, 'quest_not_available', 409);
    if (state.quests.claimed.includes(`${quest.id}@${period}`)) return fail(request, 'quest_already_claimed', 409);
    if (!isQuestComplete(quest, state.quests.metrics)) return fail(request, 'quest_incomplete', 409);

    const db = env.DB;
    const now = new Date().toISOString();
    const { coins, crowns } = quest.reward;
    // La ligne quest_claims (clé primaire) rend la réclamation idempotente ; le crédit en dépend.
    const statements = [
      db.prepare('INSERT OR IGNORE INTO quest_claims (user_id, quest_id, period, claimed_at) VALUES (?, ?, ?, ?)').bind(user.id, quest.id, period, now),
      db.prepare(`UPDATE player_profiles SET coins = coins + ?, crowns = crowns + ?, updated_at = ?
        WHERE user_id = ? AND changes() > 0`).bind(coins, crowns, now, user.id),
    ];
    const guard = 'EXISTS (SELECT 1 FROM quest_claims WHERE user_id = ? AND quest_id = ? AND period = ? AND claimed_at = ?)';
    const guardParams = [user.id, quest.id, period, now];
    if (coins > 0) statements.push(db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
      SELECT ?, ?, 'coins', ?, ?, ? WHERE ${guard}`).bind(crypto.randomUUID(), user.id, coins, `quest:${quest.id}`, now, ...guardParams));
    if (crowns > 0) statements.push(db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
      SELECT ?, ?, 'crowns', ?, ?, ? WHERE ${guard}`).bind(crypto.randomUUID(), user.id, crowns, `quest:${quest.id}`, now, ...guardParams));

    // Parrainage : récompense unique quand le filleul a réclamé assez de quêtes.
    const rewardId = crypto.randomUUID();
    statements.push(
      db.prepare(`UPDATE referrals SET rewarded_at = ?, reward_id = ?
        WHERE referee_id = ? AND rewarded_at IS NULL AND referrer_id IS NOT NULL
          AND (SELECT COUNT(*) FROM quest_claims WHERE user_id = ?) >= ?
          AND (SELECT COUNT(*) FROM referrals r2 WHERE r2.referrer_id = referrals.referrer_id AND r2.rewarded_at IS NOT NULL) < ?`)
        .bind(now, rewardId, user.id, user.id, REFERRAL.questsRequired, REFERRAL.maxRewardedPerReferrer),
      db.prepare(`UPDATE player_profiles SET coins = coins + ?, crowns = crowns + ?, updated_at = ?
        WHERE user_id IN (SELECT referee_id FROM referrals WHERE reward_id = ? UNION SELECT referrer_id FROM referrals WHERE reward_id = ?)`)
        .bind(REFERRAL.coins, REFERRAL.crowns, now, rewardId, rewardId),
    );
    for (const column of ['referee_id', 'referrer_id']) {
      statements.push(
        db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
          SELECT lower(hex(randomblob(16))), ${column}, 'coins', ?, 'referral', ? FROM referrals WHERE reward_id = ?`)
          .bind(REFERRAL.coins, now, rewardId),
        db.prepare(`INSERT INTO wallet_transactions (id, user_id, currency, amount, reason, created_at)
          SELECT lower(hex(randomblob(16))), ${column}, 'crowns', ?, 'referral', ? FROM referrals WHERE reward_id = ?`)
          .bind(REFERRAL.crowns, now, rewardId),
      );
    }
    statements.push(
      db.prepare(`INSERT INTO notifications (id, user_id, kind, actor_id, amount, created_at)
        SELECT lower(hex(randomblob(16))), referee_id, 'referral_reward', referrer_id, ?, ? FROM referrals WHERE reward_id = ?`)
        .bind(REFERRAL.coins, now, rewardId),
      db.prepare(`INSERT INTO notifications (id, user_id, kind, actor_id, amount, created_at)
        SELECT lower(hex(randomblob(16))), referrer_id, 'referral_reward', referee_id, ?, ? FROM referrals WHERE reward_id = ?`)
        .bind(REFERRAL.coins, now, rewardId),
    );

    const [claim] = await db.batch(statements);
    if (!Number(claim?.meta.changes ?? 0)) return fail(request, 'quest_already_claimed', 409);
    return json({ player: await loadPlayerState(env, user.id), reward: quest.reward });
  } catch (error) {
    console.error('Erreur réclamation de quête:', error);
    return fail(request, 'server_error', 500);
  }
};
