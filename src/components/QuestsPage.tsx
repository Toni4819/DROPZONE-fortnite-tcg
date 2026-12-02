import { useState } from 'react';
import type { PlayerState } from '../types';
import { REFERRAL, STREAK_REWARDS } from '../data/economy';
import { ACHIEVEMENTS, claimKey, DAILY_QUESTS, isQuestComplete, MISSIONS, questProgress, type QuestDefinition } from '../data/quests';
import { useI18n, type MessageKey } from '../i18n';
import Icon from './Icon';
import { Currency, PageHeading } from './ui';

interface Props {
  player: PlayerState;
  onClaim: (questId: string) => Promise<void>;
  onCheckin: () => Promise<void>;
}

function hoursUntilReset(): number {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 3_600_000));
}

export default function QuestsPage({ player, onClaim, onCheckin }: Props) {
  const { t, formatNumber } = useI18n();
  const [busy, setBusy] = useState('');
  const { metrics, claimed, day, daily } = player.quests;
  const claimedSet = new Set(claimed);
  const checkedIn = player.profile.lastDailyReward === day;
  // Jour de la série affiché : celui qui vient d'être validé, ou celui qui sera validé aujourd'hui.
  const streakDay = checkedIn ? player.profile.streak : player.profile.streak + 1;
  const cycleDay = ((Math.max(1, streakDay) - 1) % STREAK_REWARDS.length) + 1;

  async function run(id: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(id);
    try { await action(); } finally { setBusy(''); }
  }

  function questTitle(quest: QuestDefinition): string {
    if (quest.kind === 'achievement') return t(`ach.${quest.group}` as MessageKey, { target: quest.target });
    return t(`quest.${quest.id}` as MessageKey, { target: quest.target });
  }

  function renderQuest(quest: QuestDefinition) {
    const done = claimedSet.has(claimKey(quest, day));
    const complete = isQuestComplete(quest, metrics);
    const progress = questProgress(quest, metrics);
    return <div key={quest.id} className={`quest-row ${done ? 'done' : complete ? 'ready' : ''}`}>
      <div className="quest-main">
        <strong>{questTitle(quest)}</strong>
        <div className="quest-progress"><div className="progress-track"><i style={{ width: `${progress / quest.target * 100}%` }} /></div><small>{formatNumber(progress)} / {formatNumber(quest.target)}</small></div>
      </div>
      <div className="quest-reward">
        {quest.reward.coins > 0 && <Currency kind="coins" value={quest.reward.coins} signed />}
        {quest.reward.crowns > 0 && <Currency kind="crowns" value={quest.reward.crowns} signed />}
      </div>
      <button className={`button button-small ${complete && !done ? 'button-primary' : 'button-ghost'}`} disabled={done || !complete || Boolean(busy)} onClick={() => void run(quest.id, () => onClaim(quest.id))}>
        {done ? t('quests.claimed') : busy === quest.id ? '…' : complete ? t('quests.claim') : t('quests.inProgress')}
      </button>
    </div>;
  }

  const dailyQuests = daily.map((id) => DAILY_QUESTS.find((quest) => quest.id === id)).filter((quest): quest is QuestDefinition => Boolean(quest));
  const missions = [...MISSIONS].sort((a, b) => Number(claimedSet.has(claimKey(a, day))) - Number(claimedSet.has(claimKey(b, day))));
  // Un succès par famille : le premier palier non réclamé (ou le dernier si tout est réclamé).
  const groups = [...new Set(ACHIEVEMENTS.map((quest) => quest.group))];
  const achievementRows = groups.map((group) => {
    const tiers = ACHIEVEMENTS.filter((quest) => quest.group === group);
    const current = tiers.find((quest) => !claimedSet.has(claimKey(quest, day))) ?? tiers[tiers.length - 1];
    return { group, tiers, current };
  });
  const achievementsDone = ACHIEVEMENTS.filter((quest) => claimedSet.has(claimKey(quest, day))).length;
  const referralClaims = Math.min(REFERRAL.questsRequired, metrics.questsClaimed);

  return <>
    <PageHeading eyebrow={t('quests.eyebrow')} title={t('quests.title')} description={t('quests.description')} />

    <section className="panel streak-panel">
      <div className="streak-head">
        <div className="streak-flame"><Icon name="flame" size={22} /><strong>{formatNumber(player.profile.streak)}</strong></div>
        <div><span className="eyebrow">{t('streak.eyebrow')}</span><h3>{t('streak.title', { count: player.profile.streak })}</h3><p>{t('streak.text', { best: player.profile.bestStreak })}</p></div>
        <button className="button button-primary" disabled={checkedIn || busy === 'checkin'} onClick={() => void run('checkin', onCheckin)}>{checkedIn ? t('streak.done') : t('streak.claim')}</button>
      </div>
      <div className="streak-days">{STREAK_REWARDS.map((reward, index) => {
        const dayNumber = index + 1;
        const state = dayNumber < cycleDay || (dayNumber === cycleDay && checkedIn) ? 'past' : dayNumber === cycleDay ? 'today' : 'future';
        return <div key={dayNumber} className={`streak-day ${state}`}><small>{t('streak.day', { day: dayNumber })}</small><Currency kind="coins" value={reward.coins} />{reward.crowns > 0 && <Currency kind="crowns" value={reward.crowns} />}</div>;
      })}</div>
    </section>

    <div className="section-heading"><div><span className="eyebrow">{t('quests.dailyEyebrow')}</span><h2>{t('quests.daily')}</h2></div><span className="muted-count">{t('quests.reset', { hours: hoursUntilReset() })}</span></div>
    <section className="panel quest-list">{dailyQuests.map((quest) => renderQuest(quest))}</section>

    <div className="section-heading"><div><span className="eyebrow">{t('quests.missionsEyebrow')}</span><h2>{t('quests.missions')}</h2></div><span className="muted-count">{t('quests.missionsHint')}</span></div>
    <section className="panel quest-list">{missions.map((quest) => renderQuest(quest))}</section>

    <div className="section-heading"><div><span className="eyebrow">{t('quests.achievementsEyebrow')}</span><h2>{t('quests.achievements')}</h2></div><span className="muted-count">{formatNumber(achievementsDone)} / {formatNumber(ACHIEVEMENTS.length)}</span></div>
    <section className="panel quest-list">{achievementRows.map(({ group, tiers, current }) => <div key={group} className="achievement-wrap">
      {renderQuest(current)}
      <div className="tier-dots">{tiers.map((quest) => <i key={quest.id} className={claimedSet.has(claimKey(quest, day)) ? 'on' : isQuestComplete(quest, metrics) ? 'ready' : ''} title={formatNumber(quest.target)} />)}</div>
    </div>)}</section>

    {player.referral.referrerName && !player.referral.rewarded && <section className="panel referral-progress">
      <span className="eyebrow">{t('referral.eyebrow')}</span>
      <h3>{t('referral.progressTitle', { name: player.referral.referrerName })}</h3>
      <p>{t('referral.progressText', { count: REFERRAL.questsRequired, coins: REFERRAL.coins, crowns: REFERRAL.crowns })}</p>
      <div className="progress-track"><i style={{ width: `${referralClaims / REFERRAL.questsRequired * 100}%` }} /></div>
      <small>{referralClaims} / {REFERRAL.questsRequired}</small>
    </section>}
  </>;
}
