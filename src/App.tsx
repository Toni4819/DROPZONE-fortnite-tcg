import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import BattlePage from './components/BattlePage';
import BoosterDialog, { type OpenResult } from './components/BoosterDialog';
import CosmeticCard from './components/CosmeticCard';
import CosmeticModal from './components/CosmeticModal';
import IncomeWidget from './components/IncomeWidget';
import AccountSettings from './components/AccountSettings';
import Icon from './components/Icon';
import NotificationsMenu from './components/NotificationsMenu';
import QuestsPage from './components/QuestsPage';
import { CommunityPage, LeaderboardPage, PublicProfilePage } from './components/SocialPages';
import { ApiEmpty, Avatar, Currency, EmptyNotice, PageHeading, Segmented, SettingToggle, StatCard } from './components/ui';
import { categoryOf, imageOf } from './data/cosmetics';
import { fetchAppData } from './data/api';
import { BOOSTERS, findBooster } from './data/boosters';
import { BOOSTER_ODDS, getTcgRarity, RARITIES, RARITY_META } from './data/rarity';
import { normaliseSearch, searchEntry, searchScore } from './data/search';
import { streakReward } from './data/economy';
import { claimableCount, claimKey, DAILY_QUESTS, isQuestComplete, questProgress } from './data/quests';
import { createDefaultState, exportState } from './data/storage';
import { notificationText } from './data/notifications';
import { apiFetch, errorMessage } from './data/server';
import { updateSettings, useSettings } from './data/settings';
import { authClient } from './data/auth-client';
import { useI18n, type MessageKey } from './i18n';
import type { AppData, CategoryKey, Cosmetic, EndpointState, IconName, Language, PlayerState, PullCard, TcgRarity, ThemeSetting, UserSummary } from './types';

type Page = 'home' | 'boosters' | 'battle' | 'quests' | 'collection' | 'wishlist' | 'catalogue' | 'new' | 'community' | 'leaderboard' | 'player'
  | 'shop' | 'news' | 'map' | 'modes' | 'profile' | 'settings';

const EMPTY_DATA: AppData = { cosmetics: [], newCosmetics: [], shop: null, news: null, playlists: [], banners: [], map: null, endpointStates: {} };
const NAV_GROUPS: Array<{ title: MessageKey; items: Array<{ id: Page; icon: IconName; label: MessageKey }> }> = [
  { title: 'nav.group.game', items: [{ id: 'home', icon: 'home', label: 'nav.home' }, { id: 'boosters', icon: 'booster', label: 'nav.boosters' }, { id: 'battle', icon: 'swords', label: 'nav.battle' }, { id: 'quests', icon: 'quests', label: 'nav.quests' }] },
  { title: 'nav.group.collection', items: [{ id: 'collection', icon: 'collection', label: 'nav.collection' }, { id: 'wishlist', icon: 'wishlist', label: 'nav.wishlist' }, { id: 'catalogue', icon: 'catalogue', label: 'nav.catalogue' }] },
  { title: 'nav.group.community', items: [{ id: 'community', icon: 'community', label: 'nav.community' }, { id: 'leaderboard', icon: 'leaderboard', label: 'nav.leaderboard' }] },
  { title: 'nav.group.fortnite', items: [{ id: 'shop', icon: 'shop', label: 'nav.shop' }, { id: 'new', icon: 'new', label: 'nav.new' }, { id: 'news', icon: 'news', label: 'nav.news' }, { id: 'map', icon: 'map', label: 'nav.map' }, { id: 'modes', icon: 'modes', label: 'nav.modes' }] },
  { title: 'nav.group.space', items: [{ id: 'profile', icon: 'profile', label: 'nav.profile' }, { id: 'settings', icon: 'settings', label: 'nav.settings' }] },
];
// Barre du bas sur mobile : 4 pages principales + bouton « Menu » (toutes les pages).
const MOBILE_TABS: Page[] = ['home', 'boosters', 'quests', 'collection'];
const APP_DATA_REFRESH = 15 * 60 * 1000;
const PLAYER_REFRESH = 90 * 1000;

interface PlayerPayload { player: PlayerState; account: { id: string; email: string }; }
interface OpenPayload { player: PlayerState; packs: PullCard[][]; wishlistHits: string[]; }

function getNestedArrays(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  const result: unknown[] = [];
  for (const child of Object.values(value as Record<string, unknown>)) {
    if (Array.isArray(child)) result.push(...child);
    else if (child && typeof child === 'object') result.push(...getNestedArrays(child));
  }
  return result;
}
function objectLabel(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  const obj = value as Record<string, unknown>;
  return String(obj.displayName || obj.title || obj.name || obj.text || obj.message || '');
}
function objectImage(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  const obj = value as Record<string, unknown>;
  const images = obj.images as Record<string, unknown> | undefined;
  return String(obj.image || obj.imageUrl || obj.tileImage || images?.news || images?.icon || obj.icon || '');
}
function allOwned(state: PlayerState): number { return Object.values(state.collection).reduce((sum, card) => sum + card.count, 0); }

export default function App() {
  const { t, lang, formatNumber, formatDate } = useI18n();
  const settings = useSettings();
  const { data: session } = authClient.useSession();
  const [player, setPlayer] = useState<PlayerState>(createDefaultState);
  const [playerLoading, setPlayerLoading] = useState(true);
  const [playerError, setPlayerError] = useState('');
  const [data, setData] = useState<AppData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [endpointStates, setEndpointStates] = useState<Record<string, EndpointState>>({});
  const [activePage, setActivePage] = useState<Page>('home');
  const [viewedUser, setViewedUser] = useState('');
  const [returnPage, setReturnPage] = useState<Page>('community');
  const [challenge, setChallenge] = useState<{ id: string; name: string } | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryKey | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<TcgRarity | 'all'>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'owned' | 'missing'>('all');
  const [sortBy, setSortBy] = useState('name');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  // La page revient à 1 dès qu'un filtre change : l'état est lié à la combinaison de filtres courante.
  const pageKey = `${query}|${categoryFilter}|${rarityFilter}|${ownershipFilter}|${activePage}|${sortBy}`;
  const [pageState, setPageState] = useState({ key: pageKey, page: 1 });
  const page = pageState.key === pageKey ? pageState.page : 1;
  const setPage = (update: (value: number) => number) => setPageState({ key: pageKey, page: update(page) });
  const [selectedCosmetic, setSelectedCosmetic] = useState<Cosmetic | null>(null);
  const [dialogBoosterId, setDialogBoosterId] = useState<CategoryKey | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [showAllShop, setShowAllShop] = useState(false);
  const seenNotifications = useRef<Set<string> | null>(null);
  const toastTimer = useRef(0);
  const dialogBooster = dialogBoosterId ? findBooster(dialogBoosterId) : undefined;

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  }, []);

  const cosmeticsById = useMemo(() => new Map(data.cosmetics.map((cosmetic) => [cosmetic.id, cosmetic])), [data.cosmetics]);

  // Reçoit un état serveur et annonce les nouvelles notifications non lues (cadeaux, wishlist…).
  const receivePlayer = useCallback((next: PlayerState, quiet = false) => {
    setPlayer(next);
    const seen = seenNotifications.current;
    if (seen && !quiet) {
      const fresh = next.notifications.filter((item) => !item.read && !seen.has(item.id));
      if (fresh[0]) notify(notificationText(t, fresh[0], cosmeticsById.get(fresh[0].cosmeticId ?? '')?.name || fresh[0].cosmeticId || ''));
    }
    seenNotifications.current = new Set(next.notifications.map((item) => item.id));
  }, [notify, t, cosmeticsById]);

  // Les setState se font dans les callbacks .then (jamais de façon synchrone dans un effet).
  const loadPlayer = useCallback(() => apiFetch<PlayerPayload>('/api/player').then(
    (payload) => { receivePlayer(payload.player); setPlayerError(''); },
    (error: unknown) => { setPlayerError(errorMessage(error, t('error.loadAccount'))); },
  ).finally(() => setPlayerLoading(false)), [receivePlayer, t]);
  const syncPlayer = useCallback(() => {
    setPlayerLoading(true);
    setPlayerError('');
    return loadPlayer();
  }, [loadPlayer]);
  const refreshPlayer = useCallback(() => apiFetch<PlayerPayload>('/api/player').then((payload) => receivePlayer(payload.player), () => undefined), [receivePlayer]);

  const loadAppData = useCallback((language: Language, force: boolean, manual: boolean) => fetchAppData(language, (key, state) => setEndpointStates((current) => ({ ...current, [key]: state })), force).then((result) => {
    setData(result);
    setEndpointStates(result.endpointStates);
    setLoading(false);
    setRefreshing(false);
    if (manual) notify(result.cosmetics.length ? t('data.refreshed') : t('data.refreshedEmpty'));
  }), [notify, t]);
  const refresh = useCallback(() => {
    setRefreshing(true);
    return loadAppData(lang, true, true);
  }, [loadAppData, lang]);

  useEffect(() => { void loadAppData(lang, false, false); }, [loadAppData, lang]);
  useEffect(() => { void loadPlayer(); }, [loadPlayer]);
  // Actualisation automatique : données Fortnite toutes les 15 min, état joueur toutes les 90 s (onglet visible).
  useEffect(() => {
    const appTimer = window.setInterval(() => { void loadAppData(lang, true, false); }, APP_DATA_REFRESH);
    const playerTimer = window.setInterval(() => { if (document.visibilityState === 'visible') void refreshPlayer(); }, PLAYER_REFRESH);
    return () => { window.clearInterval(appTimer); window.clearInterval(playerTimer); };
  }, [loadAppData, refreshPlayer, lang]);

  const ownedUnique = Object.keys(player.collection).length;
  const progress = data.cosmetics.length ? Math.min(100, ownedUnique / data.cosmetics.length * 100) : 0;
  const today = player.quests.day;
  const checkedInToday = player.profile.lastDailyReward === today;
  const questsToClaim = claimableCount(player.profile.id, today, player.quests.metrics, player.quests.claimed) + (checkedInToday ? 0 : 1);

  const categoryStats = useMemo(() => {
    const stats = new Map<CategoryKey, { total: number; owned: number }>();
    for (const cosmetic of data.cosmetics) {
      const entry = stats.get(cosmetic.category) ?? { total: 0, owned: 0 };
      entry.total++;
      if (player.collection[cosmetic.id]) entry.owned++;
      stats.set(cosmetic.category, entry);
    }
    return stats;
  }, [data.cosmetics, player.collection]);

  const searchIndex = useMemo(() => new Map(data.cosmetics.map((cosmetic) => [cosmetic.id, searchEntry(cosmetic, [t(`cat.${cosmetic.category}`), t(`rarity.${getTcgRarity(cosmetic)}`)])])), [data.cosmetics, t]);

  const catalogFiltered = useMemo(() => {
    let items: Cosmetic[];
    if (activePage === 'new') items = [...data.newCosmetics];
    else if (activePage === 'wishlist') items = Object.keys(player.wishlist).map((id) => cosmeticsById.get(id)).filter((item): item is Cosmetic => Boolean(item));
    else if (activePage === 'collection') items = Object.keys(player.collection).map((id) => cosmeticsById.get(id)).filter((item): item is Cosmetic => Boolean(item));
    else items = [...data.cosmetics];
    const term = normaliseSearch(query);
    const scores = new Map<string, number>();
    if (term) {
      for (const item of items) {
        const entry = searchIndex.get(item.id) ?? searchEntry(item, [t(`cat.${item.category}`)]);
        const score = searchScore(entry, term);
        if (score > 0) scores.set(item.id, score);
      }
      items = items.filter((item) => scores.has(item.id));
    }
    if (categoryFilter !== 'all') items = items.filter((item) => categoryOf(item) === categoryFilter);
    if (rarityFilter !== 'all') items = items.filter((item) => getTcgRarity(item) === rarityFilter);
    if (activePage === 'catalogue' && ownershipFilter !== 'all') items = items.filter((item) => Boolean(player.collection[item.id]) === (ownershipFilter === 'owned'));
    items.sort((a, b) => {
      // Avec une recherche, les résultats les plus pertinents passent devant (le tri choisi départage).
      const relevance = term ? (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) : 0;
      if (relevance) return relevance;
      if (sortBy === 'rarity') return RARITIES.indexOf(getTcgRarity(b)) - RARITIES.indexOf(getTcgRarity(a)) || a.name.localeCompare(b.name, lang);
      if (sortBy === 'newest') return (b.added || '').localeCompare(a.added || '');
      if (sortBy === 'count') return (player.collection[b.id]?.count ?? 0) - (player.collection[a.id]?.count ?? 0);
      return a.name.localeCompare(b.name, lang);
    });
    return items;
  }, [data.cosmetics, data.newCosmetics, query, categoryFilter, rarityFilter, ownershipFilter, activePage, player.collection, player.wishlist, cosmeticsById, sortBy, lang, searchIndex, t]);

  const pageSize = 48;
  const totalPages = Math.max(1, Math.ceil(catalogFiltered.length / pageSize));
  const pageItems = catalogFiltered.slice((page - 1) * pageSize, page * pageSize);

  function navigate(next: Page) {
    setActivePage(next);
    setMenuOpen(false);
    setQuery('');
    setCategoryFilter('all');
    setRarityFilter('all');
    setOwnershipFilter('all');
    window.scrollTo({ top: 0 });
  }

  function openUser(userId: string) {
    if (userId === player.profile.id && activePage !== 'player') { navigate('profile'); return; }
    if (activePage !== 'player') setReturnPage(activePage);
    setViewedUser(userId);
    setSelectedCosmetic(null);
    navigate('player');
  }

  function challengeUser(id: string, name: string) {
    setChallenge({ id, name });
    navigate('battle');
  }

  // Exécute une action serveur qui renvoie l'état joueur, puis l'applique.
  async function playerAction<T extends { player?: PlayerState }>(path: string, body: unknown, success?: (payload: T) => string): Promise<T | null> {
    try {
      const payload = await apiFetch<T>(path, { method: 'POST', body });
      if (payload.player) receivePlayer(payload.player);
      if (success) notify(success(payload));
      return payload;
    } catch (error) {
      notify(errorMessage(error, t('error.generic')));
      return null;
    }
  }

  async function openBoosters(boosterId: CategoryKey, count: number): Promise<OpenResult | null> {
    try {
      const payload = await apiFetch<OpenPayload>('/api/player/open-booster', { method: 'POST', body: { boosterId, count } });
      // Pas de toast « wishlist » : la popup affiche elle-même les cartes recherchées.
      receivePlayer(payload.player, true);
      return { packs: payload.packs, wishlistHits: payload.wishlistHits };
    } catch (error) {
      notify(errorMessage(error, t('booster.failed')));
      return null;
    }
  }

  async function claimDailyReward() {
    await playerAction<{ player: PlayerState; streak: number; reward: { coins: number; crowns: number } }>('/api/player/daily-reward', {}, (payload) =>
      payload.reward.crowns ? t('streak.rewardCrowns', { day: payload.streak, coins: payload.reward.coins, crowns: payload.reward.crowns }) : t('streak.reward', { day: payload.streak, coins: payload.reward.coins }));
  }

  async function claimIncome() {
    await playerAction<{ player: PlayerState; coins: number }>('/api/player/income', {}, (payload) => t('income.reward', { coins: formatNumber(payload.coins) }));
  }

  async function claimQuest(questId: string) {
    await playerAction<{ player: PlayerState; reward: { coins: number; crowns: number } }>('/api/player/quests/claim', { questId }, (payload) =>
      [payload.reward.coins ? `+${formatNumber(payload.reward.coins)} ${t('currency.coins')}` : '', payload.reward.crowns ? `+${formatNumber(payload.reward.crowns)} ${t('currency.crowns')}` : ''].filter(Boolean).join(' · '));
  }

  async function toggleFavorite(id: string) {
    const existing = player.collection[id];
    if (!existing) return;
    const favorite = !existing.favorite;
    try {
      await apiFetch('/api/player/favorite', { method: 'POST', body: { cosmeticId: id, favorite } });
      setPlayer((current) => ({ ...current, collection: { ...current.collection, [id]: { ...existing, favorite } } }));
    } catch (error) { notify(errorMessage(error, t('error.generic'))); }
  }

  async function toggleWishlist(id: string) {
    const wished = !player.wishlist[id];
    try {
      await apiFetch('/api/player/wishlist', { method: 'POST', body: { cosmeticId: id, wished } });
      notify(wished ? t('wishlist.added') : t('wishlist.removed'));
      void refreshPlayer();
    } catch (error) { notify(errorMessage(error, t('error.generic'))); }
  }

  async function giftCard(cosmeticId: string, friend: UserSummary) {
    const result = await playerAction('/api/social/gift', { friendId: friend.id, cosmeticId }, () => t('gift.sent', { name: friend.username }));
    if (!result) throw new Error('gift failed');
  }

  function renderCosmeticGrid(items: Cosmetic[], showOwnership: boolean) {
    if (!items.length) return <div className="empty-state"><span><Icon name="sparkles" size={32} /></span><h3>{loading ? t('catalog.loading') : t('catalog.empty')}</h3><p>{loading ? t('catalog.loadingText') : activePage === 'wishlist' ? t('wishlist.emptyText') : t('catalog.emptyText')}</p></div>;
    return <div className={viewMode === 'grid' ? 'card-grid' : 'card-list'}>{items.map((cosmetic, index) => {
      const owned = player.collection[cosmetic.id];
      return <CosmeticCard key={cosmetic.id} cosmetic={cosmetic} count={owned?.count} owned={showOwnership ? Boolean(owned) : undefined} wished={Boolean(player.wishlist[cosmetic.id])} favorite={owned?.favorite} index={index} onClick={() => setSelectedCosmetic(cosmetic)} />;
    })}</div>;
  }

  function renderCatalogPage(title: string, eyebrow: string, description: string, showOwnership: boolean) {
    const categories = BOOSTERS.map((booster) => booster.id).filter((key) => categoryStats.has(key));
    return <>
      <PageHeading eyebrow={eyebrow} title={title} description={description} action={<div className="view-toggle"><button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} aria-label={t('catalog.grid')}><Icon name="grid" size={15} /></button><button className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} aria-label={t('catalog.list')}><Icon name="list" size={15} /></button></div>} />
      <div className="filter-bar">
        <label className="search-box"><Icon name="search" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('catalog.search')} /></label>
        <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as CategoryKey | 'all')} aria-label={t('catalog.category')}><option value="all">{t('catalog.allCategories')}</option>{categories.map((category) => <option key={category} value={category}>{t(`cat.${category}`)}</option>)}</select>
        <select value={rarityFilter} onChange={(event) => setRarityFilter(event.target.value as TcgRarity | 'all')} aria-label={t('catalog.rarity')}><option value="all">{t('catalog.allRarities')}</option>{RARITIES.map((rarity) => <option key={rarity} value={rarity}>{t(`rarity.${rarity}`)}</option>)}</select>
        {activePage === 'catalogue' && <select value={ownershipFilter} onChange={(event) => setOwnershipFilter(event.target.value as 'all' | 'owned' | 'missing')} aria-label={t('catalog.ownership')}><option value="all">{t('catalog.ownedAll')}</option><option value="owned">{t('catalog.ownedOnly')}</option><option value="missing">{t('catalog.missingOnly')}</option></select>}
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label={t('catalog.sort')}><option value="name">{t('catalog.sortName')}</option><option value="rarity">{t('catalog.sortRarity')}</option><option value="newest">{t('catalog.sortNewest')}</option>{activePage === 'collection' && <option value="count">{t('catalog.sortCount')}</option>}</select>
      </div>
      <div className="results-line"><span>{t('catalog.results', { count: catalogFiltered.length })}</span><span>{data.cosmetics.length ? t('catalog.ownedProgress', { owned: ownedUnique, total: data.cosmetics.length }) : t('catalog.notLoaded')}</span></div>
      {renderCosmeticGrid(pageItems, showOwnership)}
      {catalogFiltered.length > pageSize && <div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><Icon name="arrowLeft" size={13} />{t('catalog.prev')}</button><span>{t('catalog.page', { page, total: totalPages })}</span><button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>{t('catalog.next')}<Icon name="arrowRight" size={13} /></button></div>}
    </>;
  }

  const shopEntries = getNestedArrays(data.shop && typeof data.shop === 'object' ? data.shop : {}).filter((entry) => entry && typeof entry === 'object').slice(0, 60);
  const newsItems = getNestedArrays(data.news).filter((entry) => entry && typeof entry === 'object').slice(0, 30);
  const playlistItems = getNestedArrays(data.playlists).filter((entry) => entry && typeof entry === 'object').slice(0, 50);
  const bannerItems = getNestedArrays(data.banners).filter((entry) => entry && typeof entry === 'object').slice(0, 80);
  const mapObj = (data.map && typeof data.map === 'object' ? data.map : {}) as Record<string, unknown>;
  const mapImages = (mapObj.images && typeof mapObj.images === 'object' ? mapObj.images : {}) as Record<string, unknown>;
  const mapImage = String(mapImages.pois || mapImages.blank || mapImages.map || mapObj.image || '');

  function renderDailyQuestPreview() {
    const quests = player.quests.daily.map((id) => DAILY_QUESTS.find((quest) => quest.id === id)).filter((quest) => quest !== undefined);
    const claimed = new Set(player.quests.claimed);
    return <div className="mini-quests">{quests.map((quest) => {
      const value = questProgress(quest, player.quests.metrics);
      const done = claimed.has(claimKey(quest, today));
      return <div key={quest.id} className={`mini-quest ${done ? 'done' : isQuestComplete(quest, player.quests.metrics) ? 'ready' : ''}`}>
        <span>{done ? <Icon name="check" size={14} /> : `${value}/${quest.target}`}</span><strong>{t(`quest.${quest.id}` as MessageKey, { target: quest.target })}</strong><Currency kind="coins" value={quest.reward.coins} signed />
      </div>;
    })}</div>;
  }

  function renderHomePage() {
    const recent = data.newCosmetics.slice(0, 6);
    const latestPulls = player.history.slice(0, 4);
    const nextReward = streakReward(player.profile.streak + 1);
    return <>
      <section className="hero-banner">
        <div className="hero-copy"><span className="eyebrow"><i /> {t('home.eyebrow')}</span><h1>{t('home.title1')}<br /><em>{t('home.title2')}</em><br />{t('home.title3')}</h1><p>{t('home.text')}</p><div className="hero-actions"><button className="button button-primary" onClick={() => navigate('boosters')}>{t('home.openBoosters')}<Icon name="external" size={14} /></button><button className="button button-ghost" onClick={() => navigate('catalogue')}>{t('home.explore')}</button></div></div>
        <div className="hero-art"><div className="hero-ring ring-one" /><div className="hero-ring ring-two" /><div className="hero-orbit orbit-a">DROP 001</div><div className="hero-orbit orbit-b">FORTNITE COLLECTION</div><div className="hero-card hero-card-back"><Icon name="sparkle" size={96} /></div><div className="hero-card hero-card-front"><div className="hero-card-glow" /><span>DROPZONE / 001</span><div className="hero-card-symbol"><Icon name="sparkles" size={70} /></div><strong>YOUR NEXT<br />GREAT DROP</strong><small>LIMITED COLLECTION</small></div><div className="hero-spark spark-one"><Icon name="sparkle" size={24} /></div><div className="hero-spark spark-two"><Icon name="sparkle" size={20} /></div></div>
        <div className="hero-bottom"><span><b>01</b> {t('home.step1')}</span><span><b>02</b> {t('home.step2')}</span><span><b>03</b> {t('home.step3')}</span></div>
      </section>
      <div className="stat-grid">
        <StatCard label={t('stats.owned')} value={formatNumber(allOwned(player))} icon="collection" detail={t('stats.ownedDetail', { count: ownedUnique })} />
        <StatCard label={t('stats.progress')} value={`${progress.toFixed(1)} %`} icon="target" detail={t('stats.progressDetail', { count: Math.max(0, data.cosmetics.length - ownedUnique) })} />
        <StatCard label={t('currency.coins')} value={formatNumber(player.profile.coins)} icon="coins" detail={t('stats.coinsDetail')} accent />
        <StatCard label={t('currency.crowns')} value={formatNumber(player.profile.crowns)} icon="crowns" detail={t('stats.crownsDetail')} />
      </div>
      <div className="home-lower-grid">
        <IncomeWidget variant="panel" income={player.income} onClaim={claimIncome} />
        <section className="panel daily-panel"><div className="daily-orb"><Icon name="flame" size={30} /></div><div className="daily-content"><span className="eyebrow">{t('streak.eyebrow')}</span><h3>{t('streak.title', { count: player.profile.streak })}</h3><p>{checkedInToday ? t('streak.comeBack') : t('streak.next', { coins: nextReward.coins })}</p><div className="hero-actions"><button className="button button-primary button-small" disabled={checkedInToday} onClick={() => void claimDailyReward()}>{checkedInToday ? t('streak.done') : t('streak.claim')}</button><button className="text-link" onClick={() => navigate('quests')}>{t('home.allQuests')} →</button></div></div></section>
        <section className="panel progression-panel"><div className="panel-heading"><div><span className="eyebrow">{t('quests.dailyEyebrow')}</span><h3>{t('quests.daily')}</h3></div><span className="panel-icon"><Icon name="quests" size={20} /></span></div>{renderDailyQuestPreview()}<div className="progress-foot"><span>{t('home.questsHint')}</span><button className="text-link" onClick={() => navigate('quests')}>{t('home.seeQuests')} →</button></div></section>
      </div>
      <div className="section-heading"><div><span className="eyebrow">{t('home.newEyebrow')}</span><h2>{t('home.newTitle')}</h2></div><button className="text-link" onClick={() => navigate('new')}>{t('common.seeAll')} <span>→</span></button></div>
      {recent.length ? <div className="card-grid card-grid-six">{recent.map((item, index) => <CosmeticCard key={item.id} cosmetic={item} owned={Boolean(player.collection[item.id])} wished={Boolean(player.wishlist[item.id])} index={index} onClick={() => setSelectedCosmetic(item)} />)}</div> : <EmptyNotice icon="sparkles" title={loading ? t('home.newLoading') : t('home.newUnavailable')} text={t('home.newUnavailableText')} />}
      <div className="section-heading"><div><span className="eyebrow">{t('home.journalEyebrow')}</span><h2>{t('home.journal')}</h2></div><button className="text-link" onClick={() => navigate('profile')}>{t('home.seeProfile')} →</button></div>
      {latestPulls.length ? <div className="history-strip">{latestPulls.map((record) => <div className="history-row" key={record.id}><span className="history-icon"><Icon name={findBooster(record.boosterId)?.icon ?? 'booster'} size={16} /></span><div><strong>{t('booster.name', { category: t(`cat.${(findBooster(record.boosterId)?.id ?? 'other')}`) })}</strong><small>{formatDate(record.openedAt, true)} · {t('booster.cardsCount', { count: record.cards.length })}</small></div><span className="history-count">+{record.cards.length}</span></div>)}</div> : <EmptyNotice icon="booster" title={t('home.firstDrop')} text={t('home.firstDropText')} action={<button className="text-link" onClick={() => navigate('boosters')}>{t('home.openBooster')} →</button>} />}
    </>;
  }

  function renderBoostersPage() {
    return <>
      <PageHeading eyebrow={t('boosters.eyebrow')} title={t('boosters.title')} description={t('boosters.description')} action={<div className="coin-pill"><Currency kind="coins" value={player.profile.coins} /></div>} />
      <div className="booster-grid">{BOOSTERS.map((booster) => {
        const entry = categoryStats.get(booster.id);
        return <button className="booster-card" style={{ '--booster-accent': booster.accent } as CSSProperties} key={booster.id} onClick={() => setDialogBoosterId(booster.id)} aria-haspopup="dialog">
          <span className="booster-tag">{entry ? `${formatNumber(entry.owned)} / ${formatNumber(entry.total)}` : '—'}</span>
          <div className="booster-visual"><div className="booster-backdrop" /><span className="booster-glyph"><Icon name={booster.icon} size={44} /></span><span className="booster-orbit orbit-left" /><span className="booster-orbit orbit-right" /></div>
          <div className="booster-card-info"><small>{t('booster.subtitle')}</small><strong>{t(`cat.${booster.id}`)}</strong><span>{t('booster.cardsCount', { count: booster.cards })}</span><b><Currency kind="coins" value={booster.price} /></b></div>
        </button>;
      })}</div>
      <section className="panel odds-panel"><div><span className="eyebrow">{t('boosters.oddsEyebrow')}</span><h3>{t('boosters.oddsTitle')}</h3><p>{t('boosters.oddsText')}</p></div><div className="odds-bars">{RARITIES.slice().reverse().map((rarity) => { const odds = BOOSTER_ODDS[rarity] || 0; return <div className="odds-row" key={rarity}><span style={{ color: RARITY_META[rarity].color }}>{t(`rarity.${rarity}`)}</span><div className="odds-track"><i style={{ width: `${Math.max(odds, 0.6)}%`, background: RARITY_META[rarity].color }} /></div><strong>{odds.toLocaleString(lang)} %</strong></div>; })}</div></section>
    </>;
  }

  function renderShopPage() {
    const entries = showAllShop ? shopEntries : shopEntries.slice(0, 18);
    return <><PageHeading eyebrow={t('shop.eyebrow')} title={t('shop.title')} description={t('shop.description')} />
      {data.shop ? <><div className="shop-banner"><span className="eyebrow">{t('shop.bannerEyebrow')}</span><h2>{t('shop.banner1')}<br /><em>{t('shop.banner2')}</em></h2><p>{t('shop.bannerText')}</p><span className="shop-date">{t('shop.updated', { date: data.lastRefresh ? formatDate(data.lastRefresh, true) : '—' })}</span></div><div className="shop-grid">{entries.map((entry, index) => { const title = objectLabel(entry) || `#${index + 1}`; const image = objectImage(entry); const obj = entry as Record<string, unknown>; const price = obj.finalPrice ?? obj.price ?? obj.regularPrice; return <div className="shop-item" key={`${title}-${index}`}><div className="shop-item-image">{image ? <img src={image} alt={title} loading="lazy" /> : <Icon name="shop" size={34} />}</div><strong>{title}</strong><small>{String(obj.sectionId || obj.section || t('shop.section'))}</small>{price !== undefined && <b>V {String(price)}</b>}</div>; })}</div>{shopEntries.length > 18 && <button className="button button-ghost centered-button" onClick={() => setShowAllShop(!showAllShop)}>{showAllShop ? t('common.showLess') : t('common.showMore')}</button>}</> : <ApiEmpty endpoint="shop" states={endpointStates} />}
    </>;
  }

  function renderNewsPage() {
    return <><PageHeading eyebrow={t('news.eyebrow')} title={t('news.title')} description={t('news.description')} />{newsItems.length ? <div className="news-grid">{newsItems.map((item, index) => { const title = objectLabel(item) || `#${index + 1}`; const image = objectImage(item); const obj = item as Record<string, unknown>; return <article className="news-card" key={`${title}-${index}`}><div className="news-image">{image ? <img src={image} alt="" loading="lazy" /> : <Icon name="news" size={34} />}</div><div className="news-copy"><span className="eyebrow">{String(obj.tabTitle || obj.mode || 'FORTNITE')}</span><h3>{title}</h3><p>{String(obj.body || obj.description || obj.adspace || '')}</p></div></article>; })}</div> : <ApiEmpty endpoint="news" states={endpointStates} />}</>;
  }

  function renderMapPage() {
    const locations = Array.isArray(mapObj.pois) ? mapObj.pois as Array<Record<string, unknown>> : [];
    return <><PageHeading eyebrow={t('map.eyebrow')} title={t('map.title')} description={t('map.description')} />{mapImage ? <div className="map-frame"><img src={mapImage} alt={t('map.title')} /></div> : <ApiEmpty endpoint="map" states={endpointStates} />}<div className="section-heading"><div><span className="eyebrow">{t('map.poisEyebrow')}</span><h2>{t('map.pois', { count: locations.length })}</h2></div></div>{locations.length ? <div className="poi-grid">{locations.map((poi, index) => <div className="poi-card" key={String(poi.id || poi.name || index)}><Icon name="map" size={15} /><strong>{String(poi.name || poi.id || `#${index + 1}`)}</strong></div>)}</div> : <EmptyNotice icon="map" title={t('map.noPois')} text={t('map.noPoisText')} />}</>;
  }

  function renderModesPage() {
    return <><PageHeading eyebrow={t('modes.eyebrow')} title={t('modes.title')} description={t('modes.description')} />{playlistItems.length ? <div className="mode-grid">{playlistItems.map((item, index) => { const title = objectLabel(item) || `#${index + 1}`; const image = objectImage(item); const obj = item as Record<string, unknown>; return <div className="mode-card" key={`${title}-${index}`}><div className="mode-art">{image ? <img src={image} alt="" loading="lazy" /> : <Icon name="modes" size={22} />}</div><div><strong>{title}</strong><small>{String(obj.description || obj.subName || '')}</small></div></div>; })}</div> : <ApiEmpty endpoint="playlists" states={endpointStates} />}<div className="section-heading"><div><span className="eyebrow">{t('modes.bannersEyebrow')}</span><h2>{t('modes.banners')}</h2></div><span className="muted-count">{t('modes.bannersCount', { count: bannerItems.length })}</span></div>{bannerItems.length ? <div className="banner-grid">{bannerItems.slice(0, 48).map((item, index) => { const image = objectImage(item); const title = objectLabel(item) || `#${index + 1}`; return <div className="banner-tile" key={`${title}-${index}`}>{image ? <img src={image} alt={title} loading="lazy" /> : <Icon name="banner" size={22} />}<small>{title}</small></div>; })}</div> : <EmptyNotice icon="banner" title={t('modes.noBanners')} text={t('api.unavailableDetail')} />}</>;
  }

  function renderProfilePage() {
    // Cartes du catalogue uniquement (une carte retirée du catalogue n'a plus de nom), sans doublon.
    const uniquePulls = new Map<string, PullCard>();
    for (const card of player.history.flatMap((record) => record.cards)) if (cosmeticsById.has(card.cosmeticId) && !uniquePulls.has(card.cosmeticId)) uniquePulls.set(card.cosmeticId, card);
    const topPulls = [...uniquePulls.values()].sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity)).slice(0, 5);
    const achievements = player.quests.claimed.filter((key) => key.startsWith('a_')).length;
    return <><PageHeading eyebrow={t('profile.eyebrow')} title={t('profile.title')} description={t('profile.description')} action={<button className="button button-ghost button-small" onClick={() => openUser(player.profile.id)}>{t('profile.publicView')}</button>} />
      <section className="profile-hero panel"><Avatar name={player.profile.username} src={player.profile.avatar} size="lg" /><div className="profile-main"><span className="eyebrow">{t('profile.since', { date: formatDate(player.profile.createdAt) })}</span><h2 className="profile-title">{player.profile.username}</h2><span className="profile-sub uuid">UUID · {player.profile.id}</span><button className="text-link" onClick={() => navigate('settings')}>{t('profile.edit')}<Icon name="arrowRight" size={13} /></button></div><div className="profile-wallet"><small>{t('profile.wallet')}</small><strong><Currency kind="coins" value={player.profile.coins} /></strong><strong><Currency kind="crowns" value={player.profile.crowns} /></strong></div></section>
      <div className="stat-grid profile-stats"><StatCard label={t('stats.total')} value={formatNumber(allOwned(player))} icon="collection" detail={t('stats.totalDetail')} /><StatCard label={t('stats.unique')} value={formatNumber(ownedUnique)} icon="sparkles" detail={t('stats.uniqueDetail')} /><StatCard label={t('stats.streak')} value={formatNumber(player.profile.streak)} icon="flame" detail={t('stats.bestStreak', { count: player.profile.bestStreak })} /><StatCard label={t('stats.boosters')} value={formatNumber(player.profile.boostersOpened)} icon="booster" detail={t('stats.achievementsCount', { count: achievements })} /></div>
      <div className="profile-columns"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t('profile.topEyebrow')}</span><h3>{t('profile.top')}</h3></div></div>{topPulls.length ? topPulls.map((card, index) => { const cosmetic = cosmeticsById.get(card.cosmeticId); return <button type="button" className="top-pull" key={`${card.cosmeticId}-${index}`} onClick={() => cosmetic && setSelectedCosmetic(cosmetic)}><span className="top-pull-rank">0{index + 1}</span>{cosmetic && <img src={imageOf(cosmetic)} alt="" />}<div><strong>{cosmetic?.name}</strong><small>{t(`rarity.${card.rarity}`)}</small></div><b style={{ color: RARITY_META[card.rarity].color }}><Icon name="sparkle" size={16} /></b></button>; }) : <p className="muted-copy">{t('profile.topEmpty')}</p>}</section><section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t('profile.activityEyebrow')}</span><h3>{t('profile.activity')}</h3></div></div>{player.history.length ? player.history.slice(0, 6).map((record) => <div className="history-row" key={record.id}><span className="history-icon"><Icon name={findBooster(record.boosterId)?.icon ?? 'booster'} size={16} /></span><div><strong>{t('booster.name', { category: t(`cat.${(findBooster(record.boosterId)?.id ?? 'other')}`) })}</strong><small>{formatDate(record.openedAt, true)}</small></div><span className="history-count">{t('booster.cardsCount', { count: record.cards.length })}</span></div>) : <p className="muted-copy">{t('profile.activityEmpty')}</p>}</section></div>
    </>;
  }

  function renderSettingsPage() {
    async function resetAccount() {
      if (!window.confirm(t('settings.resetConfirm'))) return;
      await playerAction('/api/player/reset', {}, () => t('settings.resetDone'));
    }
    const live = Object.values(endpointStates);
    const errors = live.filter((state) => state.error).length;

    return <><PageHeading eyebrow={t('settings.eyebrow')} title={t('settings.title')} description={t('settings.description')} />
      <div className="settings-layout">
        <section className="panel settings-panel"><span className="eyebrow">{t('settings.prefsEyebrow')}</span><h3>{t('settings.prefs')}</h3>
          <div className="setting-row"><div><strong>{t('settings.language')}</strong><small>{t('settings.languageText')}</small></div><Segmented<Language> label={t('settings.language')} value={settings.language} onChange={(language) => updateSettings({ language })} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} /></div>
          <div className="setting-row"><div><strong>{t('settings.theme')}</strong><small>{t('settings.themeText')}</small></div><Segmented<ThemeSetting> label={t('settings.theme')} value={settings.theme} onChange={(theme) => updateSettings({ theme })} options={[{ value: 'auto', label: t('settings.themeAuto') }, { value: 'light', label: t('settings.themeLight') }, { value: 'dark', label: t('settings.themeDark') }]} /></div>
          <SettingToggle label={t('settings.reduceMotion')} description={t('settings.reduceMotionText')} checked={settings.reduceMotion} onChange={(reduceMotion) => updateSettings({ reduceMotion })} />
        </section>
        <AccountSettings player={player} email={session?.user?.email || ''} notify={notify} onProfileSaved={(username, avatar) => { setPlayer((current) => ({ ...current, profile: { ...current.profile, username, avatar } })); void refreshPlayer(); }} />
        <section className="panel settings-panel"><span className="eyebrow">{t('settings.dataEyebrow')}</span><h3>{t('settings.data')}</h3>
          <div className="live-status"><span className={`live-dot ${errors ? 'warn' : ''}`} /><strong>{loading || refreshing ? t('settings.syncing') : errors ? t('settings.liveErrors', { count: errors }) : t('settings.live')}</strong><small>{t('settings.lastRefresh', { date: data.lastRefresh ? formatDate(data.lastRefresh, true) : '—' })}</small></div>
          <p>{t('settings.dataText')}</p>
          <div className="endpoint-list">{Object.entries(endpointStates).map(([name, state]) => <div className="endpoint-row" key={name}><span className={`status-dot ${state.loading ? 'pending' : state.error ? 'error' : 'ok'}`} /><strong>{t(`endpoint.${name}` as MessageKey)}</strong><small>{state.loading ? t('settings.endpointLoading') : state.error || t('settings.endpointOk')}</small></div>)}</div>
          <button className="button button-ghost button-small" disabled={refreshing} onClick={() => void refresh()}><Icon name="refresh" size={13} />{refreshing ? t('settings.refreshing') : t('settings.refresh')}</button>
        </section>
        <section className="panel settings-panel"><span className="eyebrow">{t('settings.backupEyebrow')}</span><h3>{t('settings.backup')}</h3><p>{t('settings.backupText')}</p><div className="settings-actions"><button className="button button-primary" onClick={() => exportState(player)}><Icon name="download" size={14} />{t('settings.export')}</button></div></section>
        <section className="panel settings-panel danger-panel"><span className="eyebrow">{t('settings.resetEyebrow')}</span><h3>{t('settings.reset')}</h3><p>{t('settings.resetText')}</p><button className="button button-danger" onClick={() => void resetAccount()}>{t('settings.resetButton')}</button></section>
      </div>
    </>;
  }

  function renderPage() {
    switch (activePage) {
      case 'home': return renderHomePage();
      case 'boosters': return renderBoostersPage();
      case 'battle': return <BattlePage key={challenge?.id ?? 'bots'} player={player} cosmeticsById={cosmeticsById} challenge={challenge} onClearChallenge={() => setChallenge(null)} onPlayer={receivePlayer} onCosmetic={setSelectedCosmetic} notify={notify} />;
      case 'quests': return <QuestsPage player={player} onClaim={claimQuest} onCheckin={claimDailyReward} />;
      case 'collection': return renderCatalogPage(t('collection.title'), t('collection.eyebrow'), t('collection.description'), false);
      case 'wishlist': return renderCatalogPage(t('wishlist.title'), t('wishlist.eyebrow'), t('wishlist.description'), true);
      case 'catalogue': return renderCatalogPage(t('catalogue.title'), t('catalogue.eyebrow'), t('catalogue.description', { count: data.cosmetics.length }), true);
      case 'new': return renderCatalogPage(t('new.title'), t('new.eyebrow'), t('new.description'), true);
      case 'community': return <CommunityPage myId={player.profile.id} onUser={openUser} notify={notify} onChanged={() => void refreshPlayer()} />;
      case 'leaderboard': return <LeaderboardPage myId={player.profile.id} onUser={openUser} />;
      case 'player': return <PublicProfilePage key={viewedUser} userId={viewedUser} cosmeticsById={cosmeticsById} searchIndex={searchIndex} catalogueSize={data.cosmetics.length} onCosmetic={setSelectedCosmetic} onBack={() => navigate(returnPage)} onChallenge={challengeUser} notify={notify} />;
      case 'shop': return renderShopPage();
      case 'news': return renderNewsPage();
      case 'map': return renderMapPage();
      case 'modes': return renderModesPage();
      case 'profile': return renderProfilePage();
      case 'settings': return renderSettingsPage();
      default: return renderHomePage();
    }
  }

  if (playerLoading) return <div className="sync-screen"><div><strong>{t('app.loading')}</strong><p>{t('app.loadingText')}</p></div></div>;
  if (playerError) return <div className="sync-screen"><div><strong>{t('app.loadError')}</strong><p>{playerError}</p><button className="button button-primary" onClick={() => void syncPlayer()}>{t('common.retry')}</button></div></div>;

  const navItems = NAV_GROUPS.flatMap((group) => group.items);
  const activeLabel = activePage === 'player' ? t('nav.player') : t(navItems.find((item) => item.id === activePage)?.label ?? 'nav.home');
  const wishCount = Object.keys(player.wishlist).length;
  const badgeFor = (id: Page) => id === 'quests' && questsToClaim > 0 ? String(questsToClaim) : id === 'wishlist' && wishCount ? String(wishCount) : '';
  const dialogPool = dialogBooster ? data.cosmetics.filter((cosmetic) => cosmetic.category === dialogBooster.id) : [];
  const signOut = async () => { await authClient.signOut(); window.location.reload(); };

  function renderNav() {
    return <nav aria-label={t('nav.menu')}>{NAV_GROUPS.map((group) => <div className="nav-group" key={group.title}><span className="nav-group-title">{t(group.title)}</span>{group.items.map((item) => {
      const badge = badgeFor(item.id);
      return <button key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)} title={t(item.label)} aria-current={activePage === item.id ? 'page' : undefined}><span className="nav-icon"><Icon name={item.icon} size={18} /></span><span className="nav-label">{t(item.label)}</span>{badge && <i>{badge}</i>}</button>;
    })}</div>)}</nav>;
  }

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand" onClick={() => navigate('home')} role="button" tabIndex={0}><div className="brand-mark"><span>D</span><i /></div><div className="brand-name">DROPZONE<small>FORTNITE TCG</small></div></div>
      <div className="sidebar-scroll">{renderNav()}</div>
      <div className="sidebar-player"><Avatar name={player.profile.username} src={player.profile.avatar} size="sm" /><div><strong>{player.profile.username}</strong><small><Icon name="flame" size={11} /> {formatNumber(player.profile.streak)}</small></div><button title={t('nav.profile')} aria-label={t('nav.profile')} onClick={() => navigate('profile')}><Icon name="external" size={15} /></button></div></aside>

    <nav className="mobile-tabbar" aria-label={t('nav.menu')}>
      {MOBILE_TABS.map((id) => { const item = navItems.find((entry) => entry.id === id); if (!item) return null; const badge = badgeFor(id); return <button key={id} className={`tab-item ${activePage === id && !menuOpen ? 'active' : ''}`} onClick={() => navigate(id)} aria-current={activePage === id ? 'page' : undefined}><span className="tab-icon"><Icon name={item.icon} size={20} />{badge && <i>{badge}</i>}</span><span>{t(item.label)}</span></button>; })}
      <button className={`tab-item ${menuOpen || !MOBILE_TABS.includes(activePage) ? 'active' : ''}`} onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}><span className="tab-icon"><Icon name={menuOpen ? 'close' : 'menu'} size={20} /></span><span>{t('nav.menu')}</span></button>
    </nav>
    {menuOpen && <div className="mobile-menu-layer" onClick={() => setMenuOpen(false)}><div className="mobile-menu" role="dialog" aria-modal="true" aria-label={t('nav.menu')} onClick={(event) => event.stopPropagation()}>
      <div className="mobile-menu-head"><Avatar name={player.profile.username} src={player.profile.avatar} size="md" /><div><strong>{player.profile.username}</strong><small><Currency kind="coins" value={player.profile.coins} /> · <Currency kind="crowns" value={player.profile.crowns} /> · <Icon name="flame" size={11} /> {formatNumber(player.profile.streak)}</small></div><button className="icon-button" onClick={() => setMenuOpen(false)} aria-label={t('common.close')}><Icon name="close" size={16} /></button></div>
      {renderNav()}
      <button className="button button-ghost mobile-signout" onClick={() => void signOut()}><Icon name="logout" size={14} />{t('account.signOut')}</button>
    </div></div>}

    <main className="main-area"><header className="topbar"><div className="breadcrumb"><span>DROPZONE</span><b>/</b>{activeLabel}</div><div className="topbar-actions">
      <IncomeWidget variant="pill" income={player.income} onClaim={claimIncome} />
      <button className="wallet-button" onClick={() => navigate('quests')} title={t('currency.coins')}><Currency kind="coins" value={player.profile.coins} /></button>
      <button className="wallet-button crowns" onClick={() => navigate('quests')} title={t('currency.crowns')}><Currency kind="crowns" value={player.profile.crowns} /></button>
      <NotificationsMenu notifications={player.notifications} cosmeticsById={cosmeticsById} onCosmetic={setSelectedCosmetic} onUser={openUser} onOpen={() => { apiFetch('/api/player/notifications', { method: 'POST', body: {} }).then(() => setPlayer((current) => ({ ...current, notifications: current.notifications.map((item) => ({ ...item, read: true })) })), () => undefined); }} />
      <button className="account-logout" title={t('account.signOut')} aria-label={t('account.signOut')} onClick={() => void signOut()}><Icon name="logout" size={14} /><span>{t('app.quit')}</span></button>
    </div></header>
      <div className="page-content">{renderPage()}</div><footer className="site-footer"><span>DROPZONE <b>·</b> {t('footer.fanProject')}</span><span>{t('footer.legal')}</span></footer></main>

    {dialogBooster && <BoosterDialog key={dialogBooster.id} booster={dialogBooster} pool={dialogPool} coins={player.profile.coins} collection={player.collection} wishlist={player.wishlist} cosmeticsById={cosmeticsById} catalogueReady={data.cosmetics.length > 0}
      onOpen={(count) => openBoosters(dialogBooster.id, count)}
      onCosmetic={setSelectedCosmetic}
      onSeeCollection={() => { setDialogBoosterId(null); navigate('collection'); }}
      onClose={() => setDialogBoosterId(null)} />}
    {selectedCosmetic && <CosmeticModal key={selectedCosmetic.id} cosmetic={selectedCosmetic} owned={player.collection[selectedCosmetic.id]} wished={Boolean(player.wishlist[selectedCosmetic.id])} crowns={player.profile.crowns}
      onClose={() => setSelectedCosmetic(null)}
      onFavorite={() => void toggleFavorite(selectedCosmetic.id)}
      onWishlist={() => void toggleWishlist(selectedCosmetic.id)}
      onRecycle={() => void playerAction<{ player: PlayerState; crowns: number }>('/api/player/recycle', { cosmeticId: selectedCosmetic.id }, (payload) => t('recycle.done', { crowns: payload.crowns }))}
      onCraft={() => void playerAction('/api/player/craft', { cosmeticId: selectedCosmetic.id }, () => t('craft.done', { name: selectedCosmetic.name }))}
      onGift={(friend) => giftCard(selectedCosmetic.id, friend)} />}
    {toast && <div className="toast" role="status"><Icon name="sparkle" size={14} />{toast}</div>}
  </div>;
}
