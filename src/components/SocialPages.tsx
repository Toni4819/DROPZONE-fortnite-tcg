import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CategoryKey, Cosmetic, PublicProfile, UserSummary } from '../types';
import { BOOSTERS } from '../data/boosters';
import { normaliseSearch, searchScore, type SearchEntry } from '../data/search';
import { apiFetch, errorMessage } from '../data/server';
import { useI18n } from '../i18n';
import CosmeticCard from './CosmeticCard';
import Icon from './Icon';
import { Avatar, EmptyNotice, PageHeading, StatCard } from './ui';

type FriendAction = 'request' | 'accept' | 'decline' | 'remove';
interface FriendsPayload { friends: UserSummary[]; incoming: UserSummary[]; outgoing: UserSummary[]; }

function friendAction(action: FriendAction, userId: string) {
  return apiFetch<{ ok: boolean }>('/api/social/friends', { method: 'POST', body: { action, userId } });
}

interface CommunityProps {
  myId: string;
  onUser: (userId: string) => void;
  notify: (message: string) => void;
  onChanged: () => void;
}

export function CommunityPage({ myId, onUser, notify, onChanged }: CommunityProps) {
  const { t } = useI18n();
  const [friends, setFriends] = useState<FriendsPayload | null>(null);
  const [friendsError, setFriendsError] = useState('');
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; users: UserSummary[] } | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<FriendsPayload>('/api/social/friends').then(
      (payload) => { if (active) { setFriends(payload); setFriendsError(''); } },
      (error: unknown) => { if (active) setFriendsError(errorMessage(error, t('error.generic'))); },
    );
    return () => { active = false; };
  }, [version, t]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    let active = true;
    // Petit délai pour ne pas interroger le serveur à chaque frappe.
    const timer = window.setTimeout(() => {
      apiFetch<{ users: UserSummary[] }>(`/api/social/search?q=${encodeURIComponent(term)}`).then(
        (payload) => { if (active) setResults({ query: term, users: payload.users }); },
        (error: unknown) => { if (active) notify(errorMessage(error, t('error.generic'))); },
      );
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, notify, t]);

  async function act(action: FriendAction, userId: string, success: string) {
    try {
      await friendAction(action, userId);
      notify(success);
      setVersion((value) => value + 1);
      onChanged();
    } catch (error) { notify(errorMessage(error, t('error.generic'))); }
  }

  const relation = (id: string) => friends?.friends.some((item) => item.id === id) ? 'friend'
    : friends?.incoming.some((item) => item.id === id) ? 'incoming'
      : friends?.outgoing.some((item) => item.id === id) ? 'outgoing' : 'none';

  function userRow(user: UserSummary, actions: ReactNode) {
    return <div className="user-line" key={user.id}>
      <button type="button" className="user-link" onClick={() => onUser(user.id)}><Avatar name={user.username} src={user.avatar} size="sm" /><strong>{user.username}</strong></button>
      <div className="user-actions">{actions}</div>
    </div>;
  }

  const showResults = query.trim().length >= 2 && results?.query === query.trim();

  return <>
    <PageHeading eyebrow={t('community.eyebrow')} title={t('community.title')} description={t('community.description')} />
    <section className="panel">
      <label className="search-box wide"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('community.searchPlaceholder')} maxLength={36} /></label>
      {showResults && <div className="user-list">{results.users.length ? results.users.map((user) => userRow(user, user.id === myId
        ? <span className="muted-count">{t('community.you')}</span>
        : relation(user.id) === 'none' ? <button className="button button-ghost button-small" onClick={() => void act('request', user.id, t('community.requestSent'))}>{t('community.add')}</button>
          : <span className="muted-count">{t(`community.relation.${relation(user.id)}`)}</span>)) : <p className="muted-copy">{t('community.noResult')}</p>}</div>}
    </section>

    {friendsError && <EmptyNotice icon="unavailable" title={t('api.unavailable')} text={friendsError} />}
    {friends && <>
      {friends.incoming.length > 0 && <>
        <div className="section-heading"><div><span className="eyebrow">{t('community.incomingEyebrow')}</span><h2>{t('community.incoming')}</h2></div></div>
        <section className="panel user-list">{friends.incoming.map((user) => userRow(user, <>
          <button className="button button-primary button-small" onClick={() => void act('accept', user.id, t('community.accepted'))}>{t('community.accept')}</button>
          <button className="button button-ghost button-small" onClick={() => void act('decline', user.id, t('community.declined'))}>{t('community.decline')}</button>
        </>))}</section>
      </>}
      <div className="section-heading"><div><span className="eyebrow">{t('community.friendsEyebrow')}</span><h2>{t('community.friends', { count: friends.friends.length })}</h2></div></div>
      <section className="panel user-list">{friends.friends.length ? friends.friends.map((user) => userRow(user, <>
        <button className="button button-ghost button-small" onClick={() => onUser(user.id)}>{t('community.viewLocker')}</button>
        <button className="button button-ghost button-small" onClick={() => { if (window.confirm(t('community.removeConfirm', { name: user.username }))) void act('remove', user.id, t('community.removed')); }}>{t('community.remove')}</button>
      </>)) : <p className="muted-copy">{t('community.noFriends')}</p>}</section>
      {friends.outgoing.length > 0 && <>
        <div className="section-heading"><div><span className="eyebrow">{t('community.outgoingEyebrow')}</span><h2>{t('community.outgoing')}</h2></div></div>
        <section className="panel user-list">{friends.outgoing.map((user) => userRow(user, <button className="button button-ghost button-small" onClick={() => void act('decline', user.id, t('community.cancelled'))}>{t('community.cancel')}</button>))}</section>
      </>}
    </>}
  </>;
}

type Board = 'collection' | 'boosters' | 'prestige' | 'streak';
interface LeaderboardPayload { entries: Array<UserSummary & { value: number }>; me: { value: number; rank: number } | null; }

export function LeaderboardPage({ myId, onUser }: { myId: string; onUser: (userId: string) => void }) {
  const { t, formatNumber } = useI18n();
  const [board, setBoard] = useState<Board>('collection');
  const [data, setData] = useState<{ board: Board; payload?: LeaderboardPayload; error?: string } | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<LeaderboardPayload>(`/api/social/leaderboard?by=${board}`).then(
      (payload) => { if (active) setData({ board, payload }); },
      (error: unknown) => { if (active) setData({ board, error: errorMessage(error, t('error.generic')) }); },
    );
    return () => { active = false; };
  }, [board, t]);

  const current = data?.board === board ? data : null;
  const boards: Board[] = ['collection', 'boosters', 'prestige', 'streak'];

  return <>
    <PageHeading eyebrow={t('leaderboard.eyebrow')} title={t('leaderboard.title')} description={t('leaderboard.description')} />
    <div className="tab-row">{boards.map((item) => <button key={item} className={board === item ? 'active' : ''} onClick={() => setBoard(item)}>{t(`leaderboard.${item}`)}</button>)}</div>
    {current?.payload?.me && <div className="leader-me panel"><span>{t('leaderboard.yourRank')}</span><strong>#{formatNumber(current.payload.me.rank)}</strong><small>{formatNumber(current.payload.me.value)} {t(`leaderboard.unit.${board}`)}</small></div>}
    {!current ? <p className="muted-copy">{t('common.loading')}</p>
      : current.error ? <EmptyNotice icon="unavailable" title={t('api.unavailable')} text={current.error} />
        : <section className="panel leader-list">{current.payload?.entries.map((entry, index) => <button type="button" key={entry.id} className={`leader-row ${entry.id === myId ? 'mine' : ''} ${index < 3 ? `top-${index + 1}` : ''}`} onClick={() => onUser(entry.id)}>
          <span className="leader-rank">{index + 1}</span><Avatar name={entry.username} src={entry.avatar} size="sm" /><strong>{entry.username}</strong><b>{formatNumber(Number(entry.value))}</b><small>{t(`leaderboard.unit.${board}`)}</small>
        </button>)}</section>}
  </>;
}

interface ProfileProps {
  userId: string;
  cosmeticsById: Map<string, Cosmetic>;
  searchIndex: Map<string, SearchEntry>;
  catalogueSize: number;
  onCosmetic: (cosmetic: Cosmetic) => void;
  onBack: () => void;
  onChallenge: (userId: string, name: string) => void;
  notify: (message: string) => void;
}

export function PublicProfilePage({ userId, cosmeticsById, searchIndex, catalogueSize, onCosmetic, onBack, onChallenge, notify }: ProfileProps) {
  const { t, formatNumber, formatDate } = useI18n();
  const [state, setState] = useState<{ id: string; profile?: PublicProfile; error?: string; version: number } | null>(null);
  const [version, setVersion] = useState(0);
  const [category, setCategory] = useState<CategoryKey | 'all'>('all');
  const [query, setQuery] = useState('');
  const [pageState, setPageState] = useState({ key: '', page: 1 });

  useEffect(() => {
    let active = true;
    apiFetch<{ profile: PublicProfile }>(`/api/social/user?id=${encodeURIComponent(userId)}`).then(
      (payload) => { if (active) setState({ id: userId, profile: payload.profile, version }); },
      (error: unknown) => { if (active) setState({ id: userId, error: errorMessage(error, t('error.generic')), version }); },
    );
    return () => { active = false; };
  }, [userId, version, t]);

  const profile = state?.id === userId ? state.profile : undefined;
  const cards = useMemo(() => {
    if (!profile) return [];
    const term = normaliseSearch(query);
    const score = (item: Cosmetic) => { const entry = searchIndex.get(item.id); return entry ? searchScore(entry, term) : 0; };
    return Object.keys(profile.collection)
      .map((id) => cosmeticsById.get(id))
      .filter((item): item is Cosmetic => Boolean(item))
      .filter((item) => (category === 'all' || item.category === category) && (!term || score(item) > 0))
      .sort((a, b) => (term ? score(b) - score(a) : 0) || Number(profile.favorites.includes(b.id)) - Number(profile.favorites.includes(a.id)) || a.name.localeCompare(b.name));
  }, [profile, cosmeticsById, searchIndex, category, query]);

  const pageKey = `${userId}|${category}|${query}`;
  const page = pageState.key === pageKey ? pageState.page : 1;
  const pageSize = 48;
  const totalPages = Math.max(1, Math.ceil(cards.length / pageSize));

  async function act(action: FriendAction, success: string) {
    try { await friendAction(action, userId); notify(success); setVersion((value) => value + 1); }
    catch (error) { notify(errorMessage(error, t('error.generic'))); }
  }

  if (state?.id === userId && state.error) return <><button className="text-link back-link" onClick={onBack}>← {t('common.back')}</button><EmptyNotice icon="unavailable" title={t('api.unavailable')} text={state.error} /></>;
  if (!profile) return <p className="muted-copy">{t('common.loading')}</p>;

  const relationButton = profile.relation === 'self' ? null
    : profile.relation === 'friend' ? <span className="relation-pill"><Icon name="check" size={13} /> {t('community.relation.friend')}</span>
      : profile.relation === 'incoming' ? <button className="button button-primary button-small" onClick={() => void act('accept', t('community.accepted'))}>{t('community.accept')}</button>
        : profile.relation === 'outgoing' ? <span className="relation-pill">{t('community.relation.outgoing')}</span>
          : <button className="button button-primary button-small" onClick={() => void act('request', t('community.requestSent'))}>{t('community.add')}</button>;

  return <>
    <button className="text-link back-link" onClick={onBack}>← {t('common.back')}</button>
    <section className="profile-hero panel">
      <Avatar name={profile.username} src={profile.avatar} size="lg" />
      <div className="profile-main"><span className="eyebrow">{t('profile.since', { date: formatDate(profile.createdAt) })}</span><h2 className="profile-title">{profile.username}</h2><span className="profile-sub uuid">UUID · {profile.id}</span></div>
      <div className="profile-wallet">{relationButton}{profile.relation !== 'self' && <button className="button button-ghost button-small" onClick={() => onChallenge(profile.id, profile.username)}><Icon name="swords" size={13} />{t('battle.challengeButton')}</button>}</div>
    </section>
    <div className="stat-grid profile-stats">
      <StatCard label={t('stats.unique')} value={formatNumber(profile.uniqueCards)} icon="sparkles" detail={catalogueSize ? `${(profile.uniqueCards / catalogueSize * 100).toFixed(1)} %` : ''} />
      <StatCard label={t('stats.total')} value={formatNumber(profile.totalCards)} icon="collection" detail={t('stats.totalDetail')} />
      <StatCard label={t('stats.boosters')} value={formatNumber(profile.boostersOpened)} icon="booster" detail={t('stats.boostersDetail')} />
      <StatCard label={t('stats.streak')} value={formatNumber(profile.streak)} icon="flame" detail={t('stats.bestStreak', { count: profile.bestStreak })} />
    </div>
    <div className="section-heading"><div><span className="eyebrow">{t('locker.eyebrow')}</span><h2>{t('locker.title', { name: profile.username })}</h2></div><span className="muted-count">{t('stats.achievementsCount', { count: profile.achievements })}</span></div>
    <div className="filter-bar">
      <label className="search-box"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('catalog.search')} /></label>
      <select value={category} onChange={(event) => setCategory(event.target.value as CategoryKey | 'all')}><option value="all">{t('catalog.allCategories')}</option>{BOOSTERS.map((booster) => <option key={booster.id} value={booster.id}>{t(`cat.${booster.id}`)}</option>)}</select>
    </div>
    {cards.length ? <div className="card-grid">{cards.slice((page - 1) * pageSize, page * pageSize).map((cosmetic, index) => <CosmeticCard key={cosmetic.id} cosmetic={cosmetic} count={profile.collection[cosmetic.id]} favorite={profile.favorites.includes(cosmetic.id)} index={index} onClick={() => onCosmetic(cosmetic)} />)}</div>
      : <EmptyNotice icon="collection" title={t('locker.empty')} text={t('locker.emptyText')} />}
    {cards.length > pageSize && <div className="pagination"><button disabled={page <= 1} onClick={() => setPageState({ key: pageKey, page: page - 1 })}>← {t('catalog.prev')}</button><span>{t('catalog.page', { page, total: totalPages })}</span><button disabled={page >= totalPages} onClick={() => setPageState({ key: pageKey, page: page + 1 })}>{t('catalog.next')} →</button></div>}
  </>;
}
