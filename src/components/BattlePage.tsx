import { useEffect, useMemo, useState } from 'react';
import type { BattleCard, BattleElement, BattleOpponentKind, BattleRecord, BattleStats, Cosmetic, IconName, PlayerState } from '../types';
import {
  BATTLE_BOT_KINDS, type BattleBotKind, BATTLE_REWARDED_WINS_PER_DAY, BATTLE_REWARDS, BATTLE_TEAM_SIZE, battleCard, battlePower, strongestTeam,
} from '../data/combat';
import { imageOf } from '../data/cosmetics';
import { RARITY_META } from '../data/rarity';
import { normaliseSearch } from '../data/search';
import { apiFetch, errorMessage } from '../data/server';
import { useSettings } from '../data/settings';
import { useI18n } from '../i18n';
import Icon from './Icon';
import { Currency, EmptyNotice, PageHeading, StatCard } from './ui';

interface Props {
  player: PlayerState;
  cosmeticsById: Map<string, Cosmetic>;
  /** Joueur défié depuis son profil public (sinon : combat contre un bot). */
  challenge: { id: string; name: string } | null;
  onClearChallenge: () => void;
  onPlayer: (next: PlayerState) => void;
  onCosmetic: (cosmetic: Cosmetic) => void;
  notify: (message: string) => void;
}

interface HistoryPayload { battles: BattleRecord[]; stats: BattleStats; }
interface FightPayload extends HistoryPayload { battle: BattleRecord; player: PlayerState; }

const ELEMENT_ICONS: Record<BattleElement, IconName> = { assault: 'swords', tactic: 'target', shield: 'shield' };
const STEP_MS = 520;
const LIST_STEP = 48;

function FighterCard({ card, cosmetic, hp, active, hit, onClick }: { card: BattleCard; cosmetic?: Cosmetic; hp?: number; active?: boolean; hit?: boolean; onClick?: () => void }) {
  const { t } = useI18n();
  const color = RARITY_META[card.rarity].color;
  const life = hp ?? card.health;
  const ko = hp !== undefined && hp <= 0;
  return <button type="button" className={`fighter ${active ? 'active' : ''} ${ko ? 'ko' : ''} ${hit ? 'hit' : ''}`} style={{ borderColor: `${color}88` }} onClick={onClick} disabled={!onClick}>
    <span className="fighter-art">{cosmetic ? <img src={imageOf(cosmetic)} alt="" loading="lazy" /> : <Icon name="sparkles" size={26} />}{ko && <span className="fighter-ko"><Icon name="skull" size={22} /></span>}</span>
    <strong>{cosmetic?.name ?? t('battle.unknownCard')}</strong>
    <small style={{ color }}>{t(`rarity.${card.rarity}`)} · <Icon name={ELEMENT_ICONS[card.element]} size={11} /> {t(`battle.element.${card.element}`)}</small>
    <span className="fighter-stats"><span><Icon name="swords" size={11} />{card.attack}</span><span><Icon name="heartPulse" size={11} />{Math.max(0, life)}/{card.health}</span></span>
    {hp !== undefined && <span className="fighter-hp"><i style={{ width: `${Math.max(0, life) / card.health * 100}%` }} /></span>}
  </button>;
}

export default function BattlePage({ player, cosmeticsById, challenge, onClearChallenge, onPlayer, onCosmetic, notify }: Props) {
  const { t, formatDate, formatNumber } = useI18n();
  const { reduceMotion } = useSettings();
  const [team, setTeam] = useState<string[]>([]);
  const [bot, setBot] = useState<BattleBotKind>('normal');
  const opponent: BattleOpponentKind = challenge ? 'player' : bot;
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(LIST_STEP);
  const [history, setHistory] = useState<HistoryPayload | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [busy, setBusy] = useState(false);
  const [replay, setReplay] = useState<{ battle: BattleRecord; step: number } | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<HistoryPayload>('/api/battles').then(
      (payload) => { if (active) setHistory(payload); },
      (error: unknown) => { if (active) setHistoryError(errorMessage(error, t('error.generic'))); },
    );
    return () => { active = false; };
  }, [t]);

  // Rediffusion : un coup toutes les STEP_MS (le setState se fait dans le callback du minuteur).
  useEffect(() => {
    if (!replay || replay.step >= replay.battle.log.length) return;
    const timer = window.setTimeout(() => setReplay((current) => current && { ...current, step: reduceMotion ? current.battle.log.length : current.step + 1 }), reduceMotion ? 0 : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [replay, reduceMotion]);

  // Cartes possédées, de la plus puissante à la moins puissante.
  const owned = useMemo(() => Object.keys(player.collection).map((id) => ({ card: battleCard(id), cosmetic: cosmeticsById.get(id) }))
    .sort((a, b) => battlePower(b.card) - battlePower(a.card) || (a.cosmetic?.name ?? '').localeCompare(b.cosmetic?.name ?? '')), [player.collection, cosmeticsById]);
  const filtered = useMemo(() => {
    const term = normaliseSearch(query);
    return term ? owned.filter((entry) => normaliseSearch(entry.cosmetic?.name ?? '').includes(term)) : owned;
  }, [owned, query]);
  const selected = team.filter((id) => player.collection[id]);

  function toggle(id: string) {
    setTeam((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= BATTLE_TEAM_SIZE ? current : [...current, id]);
  }

  async function fight() {
    if (busy || selected.length !== BATTLE_TEAM_SIZE) return;
    setBusy(true);
    try {
      const payload = await apiFetch<FightPayload>('/api/battles', { method: 'POST', body: { team: selected, opponent, opponentId: challenge?.id } });
      onPlayer(payload.player);
      setHistory({ battles: payload.battles, stats: payload.stats });
      setReplay({ battle: payload.battle, step: 0 });
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    } catch (error) {
      notify(errorMessage(error, t('error.generic')));
    } finally {
      setBusy(false);
    }
  }

  function opponentLabel(battle: BattleRecord): string {
    return battle.opponent.kind === 'player' ? battle.opponent.name ?? t('battle.formerPlayer') : t(`battle.bot.${battle.opponent.kind}`);
  }

  function renderArena(battle: BattleRecord, step: number) {
    const hp = [battle.team.map((card) => card.health), battle.opponentTeam.map((card) => card.health)];
    const front = [0, 0];
    for (const event of battle.log.slice(0, step)) {
      const target = 1 - event.side;
      hp[target][event.to] = Math.max(0, hp[target][event.to] - event.damage);
      front[event.side] = event.from;
      front[target] = event.to;
    }
    const last = step > 0 ? battle.log[step - 1] : undefined;
    const done = step >= battle.log.length;
    const sides = [battle.team, battle.opponentTeam];
    const names = [player.profile.username, opponentLabel(battle)];
    return <section className={`panel battle-arena ${done ? `ended ${battle.result}` : ''}`}>
      <div className="arena-head">
        <span className="eyebrow">{done ? t('battle.finished') : t('battle.round', { round: last?.round ?? 1 })}</span>
        {!done && <button className="text-link" onClick={() => setReplay({ battle, step: battle.log.length })}>{t('battle.skip')} →</button>}
      </div>
      {[0, 1].map((side) => <div className={`arena-side side-${side}`} key={side}>
        <span className="arena-name">{side === 0 ? <Icon name="profile" size={13} /> : <Icon name={battle.opponent.kind === 'player' ? 'community' : 'bot'} size={13} />}{names[side]}</span>
        <div className="arena-row">{sides[side].map((card, index) => <FighterCard key={`${card.cosmeticId}-${index}`} card={card} cosmetic={cosmeticsById.get(card.cosmeticId)} hp={hp[side][index]}
          active={!done && front[side] === index} hit={Boolean(last && 1 - last.side === side && last.to === index)} />)}</div>
        {side === 0 && <div className="arena-log" aria-live="polite">{last
          ? t(last.crit ? 'battle.logCrit' : 'battle.logHit', { attacker: cosmeticsById.get(sides[last.side][last.from].cosmeticId)?.name ?? '?', target: cosmeticsById.get(sides[1 - last.side][last.to].cosmeticId)?.name ?? '?', damage: last.damage })
            + (last.ko ? ` ${t('battle.logKo')}` : '')
          : t('battle.ready')}</div>}
      </div>)}
      {done && <div className="arena-result">
        <strong>{t(`battle.result.${battle.result}`)}</strong>
        {battle.result === 'win' && (battle.reward.coins > 0
          ? <span className="arena-reward"><Currency kind="coins" value={battle.reward.coins} signed />{battle.reward.crowns > 0 && <Currency kind="crowns" value={battle.reward.crowns} signed />}</span>
          : <small>{t('battle.noReward', { max: BATTLE_REWARDED_WINS_PER_DAY })}</small>)}
        <button className="button button-ghost button-small" onClick={() => setReplay(null)}>{t('common.close')}</button>
      </div>}
    </section>;
  }

  const stats = history?.stats;
  const rewardsLeft = Math.max(0, BATTLE_REWARDED_WINS_PER_DAY - (stats?.rewardedToday ?? 0));

  return <>
    <PageHeading eyebrow={t('battle.eyebrow')} title={t('battle.title')} description={t('battle.description', { size: BATTLE_TEAM_SIZE })} />
    {replay && renderArena(replay.battle, replay.step)}

    <div className="stat-grid">
      <StatCard label={t('battle.wins')} value={formatNumber(stats?.wins ?? 0)} icon="leaderboard" detail={t('battle.record', { losses: stats?.losses ?? 0, draws: stats?.draws ?? 0 })} accent />
      <StatCard label={t('battle.rewardsLeft')} value={`${rewardsLeft} / ${BATTLE_REWARDED_WINS_PER_DAY}`} icon="gift" detail={t('battle.rewardsLeftDetail')} />
      <StatCard label={t('battle.teamPower')} value={formatNumber(selected.reduce((sum, id) => sum + battleCard(id).attack, 0))} icon="swords" detail={t('battle.teamPowerDetail')} />
      <StatCard label={t('battle.cardsOwned')} value={formatNumber(owned.length)} icon="collection" detail={t('battle.cardsOwnedDetail')} />
    </div>

    <section className="panel battle-setup">
      <div className="panel-heading"><div><span className="eyebrow">{t('battle.opponentEyebrow')}</span><h3>{t('battle.opponent')}</h3></div></div>
      {challenge
        ? <div className="battle-challenge"><Icon name="community" size={18} /><div><strong>{t('battle.challenge', { name: challenge.name })}</strong><small>{t('battle.challengeText')}</small></div>
          <span className="arena-reward"><Currency kind="coins" value={BATTLE_REWARDS.player.coins} signed /><Currency kind="crowns" value={BATTLE_REWARDS.player.crowns} signed /></span>
          <button className="text-link" onClick={onClearChallenge}>{t('battle.vsBots')}</button></div>
        : <div className="battle-opponents">{BATTLE_BOT_KINDS.map((kind) => <button key={kind} type="button" className={`battle-opponent ${bot === kind ? 'active' : ''}`} onClick={() => setBot(kind)} aria-pressed={bot === kind}>
          <Icon name="bot" size={20} /><strong>{t(`battle.bot.${kind}`)}</strong><small>{t(`battle.botText.${kind}`)}</small>
          <span className="arena-reward"><Currency kind="coins" value={BATTLE_REWARDS[kind].coins} signed />{BATTLE_REWARDS[kind].crowns > 0 && <Currency kind="crowns" value={BATTLE_REWARDS[kind].crowns} signed />}</span>
        </button>)}</div>}
      <p className="battle-rules">{t('battle.rules')}</p>

      <div className="panel-heading"><div><span className="eyebrow">{t('battle.teamEyebrow')}</span><h3>{t('battle.team', { count: selected.length, size: BATTLE_TEAM_SIZE })}</h3></div>
        <button className="button button-ghost button-small" disabled={owned.length < BATTLE_TEAM_SIZE} onClick={() => setTeam(strongestTeam(Object.keys(player.collection)).map((card) => card.cosmeticId))}><Icon name="sparkles" size={13} />{t('battle.autoTeam')}</button></div>
      <div className="battle-team">{Array.from({ length: BATTLE_TEAM_SIZE }, (_, index) => {
        const id = selected[index];
        return id ? <FighterCard key={id} card={battleCard(id)} cosmetic={cosmeticsById.get(id)} onClick={() => toggle(id)} />
          : <div className="fighter empty" key={`empty-${index}`}><Icon name="userPlus" size={22} /><small>{t('battle.slot', { index: index + 1 })}</small></div>;
      })}</div>
      <button className="button button-primary battle-go" disabled={busy || selected.length !== BATTLE_TEAM_SIZE} onClick={() => void fight()}><Icon name="swords" size={15} />{busy ? t('common.wait') : t('battle.fight')}</button>
    </section>

    <div className="section-heading"><div><span className="eyebrow">{t('battle.pickEyebrow')}</span><h2>{t('battle.pick')}</h2></div><span className="muted-count">{t('battle.pickHint')}</span></div>
    {owned.length < BATTLE_TEAM_SIZE
      ? <EmptyNotice icon="booster" title={t('battle.needCards', { size: BATTLE_TEAM_SIZE })} text={t('battle.needCardsText')} />
      : <>
        <div className="filter-bar"><label className="search-box"><Icon name="search" /><input value={query} onChange={(event) => { setQuery(event.target.value); setLimit(LIST_STEP); }} placeholder={t('catalog.search')} /></label></div>
        <div className="battle-pick-grid">{filtered.slice(0, limit).map(({ card, cosmetic }) => <div className={`battle-pick ${selected.includes(card.cosmeticId) ? 'selected' : ''}`} key={card.cosmeticId}>
          <FighterCard card={card} cosmetic={cosmetic} onClick={() => toggle(card.cosmeticId)} />
          {cosmetic && <button type="button" className="battle-pick-info" onClick={() => onCosmetic(cosmetic)} aria-label={t('battle.details')} title={t('battle.details')}><Icon name="eye" size={13} /></button>}
          {selected.includes(card.cosmeticId) && <span className="battle-pick-check"><Icon name="check" size={13} /></span>}
        </div>)}</div>
        {filtered.length > limit && <button className="button button-ghost centered-button" onClick={() => setLimit(limit + LIST_STEP)}>{t('common.showMore')}</button>}
      </>}

    <div className="section-heading"><div><span className="eyebrow">{t('battle.historyEyebrow')}</span><h2>{t('battle.history')}</h2></div></div>
    {historyError ? <EmptyNotice icon="unavailable" title={t('api.unavailable')} text={historyError} />
      : !history ? <p className="muted-copy">{t('common.loading')}</p>
        : history.battles.length ? <div className="battle-history">{history.battles.map((battle) => <button type="button" className={`battle-row ${battle.result}`} key={battle.id} onClick={() => { setReplay({ battle, step: 0 }); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }}>
          <span className="battle-result-pill">{t(`battle.result.${battle.result}`)}</span>
          <div><strong>{t('battle.vs', { name: opponentLabel(battle) })}</strong><small>{formatDate(battle.createdAt, true)} · {battle.team.map((card) => cosmeticsById.get(card.cosmeticId)?.name ?? '?').join(', ')}</small></div>
          <span className="arena-reward">{battle.reward.coins > 0 ? <><Currency kind="coins" value={battle.reward.coins} signed />{battle.reward.crowns > 0 && <Currency kind="crowns" value={battle.reward.crowns} signed />}</> : <small>—</small>}</span>
          <Icon name="play" size={14} />
        </button>)}</div>
          : <EmptyNotice icon="swords" title={t('battle.historyEmpty')} text={t('battle.historyEmptyText')} />}
  </>;
}
