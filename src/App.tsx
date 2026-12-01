import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import CosmeticCard from './components/CosmeticCard';
import { categoryOf, imageOf } from './data/cosmetics';
import { fetchAppData } from './data/api';
import { BOOSTERS, type BoosterDefinition } from './data/boosters';
import { BOOSTER_ODDS, getTcgRarity, RARITIES, RARITY_META } from './data/rarity';
import { exportState, loadState, saveState } from './data/storage';
import { authClient } from './data/auth-client';
import type { AppData, Cosmetic, EndpointState, OwnedCard, PlayerState, TcgRarity } from './types';

const EMPTY_DATA: AppData = { cosmetics: [], newCosmetics: [], shop: null, news: null, playlists: [], banners: [], map: null, endpointStates: {} };
const NAV_GROUPS = [
  { title: 'LE JEU', items: [{ id: 'home', icon: '⌂', label: 'Accueil' }, { id: 'boosters', icon: '▣', label: 'Boosters', badge: 'À OUVRIR' }] },
  { title: 'COLLECTION', items: [{ id: 'collection', icon: '▤', label: 'Ma collection' }, { id: 'catalogue', icon: '▦', label: 'Catalogue' }] },
  { title: 'FORTNITE', items: [{ id: 'shop', icon: '◈', label: 'Boutique' }, { id: 'new', icon: '✦', label: 'Nouveautés' }, { id: 'news', icon: '◉', label: 'Actualités' }, { id: 'map', icon: '⌖', label: 'Carte de l’île' }, { id: 'modes', icon: '◫', label: 'Modes de jeu' }] },
  { title: 'TON ESPACE', items: [{ id: 'profile', icon: '◉', label: 'Profil' }, { id: 'settings', icon: '⚙', label: 'Paramètres' }] },
];

async function fetchPlayerState(): Promise<PlayerState> {
  const response = await fetch('/api/player', { credentials: 'include', headers: { Accept: 'application/json' } });
  const payload = await response.json() as { player?: PlayerState; error?: string };
  if (!response.ok || !payload.player) throw new Error(payload.error || `Erreur serveur ${response.status}`);
  return { ...payload.player, settings: loadState().settings };
}
function formatNumber(value: number): string { return new Intl.NumberFormat('fr-FR').format(value); }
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
  return String(obj.image || obj.imageUrl || obj.tileImage || images?.[ 'news' ] || images?.[ 'icon' ] || obj.icon || '');
}
function allOwned(state: PlayerState): number { return Object.values(state.collection).reduce((sum, card) => sum + card.count, 0); }
function dateKey(): string { return new Date().toISOString().slice(0, 10); }

export default function App() {
  const [player, setPlayer] = useState<PlayerState>(() => loadState());
  const [playerLoading, setPlayerLoading] = useState(true);
  const [playerError, setPlayerError] = useState('');
  const { data: session } = authClient.useSession();
  const [data, setData] = useState<AppData>(EMPTY_DATA);
  const [activePage, setActivePage] = useState('home');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Toutes');
  const [rarityFilter, setRarityFilter] = useState('Toutes');
  const [sortBy, setSortBy] = useState('name');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  // La page revient à 1 dès qu'un filtre change : l'état est lié à la combinaison de filtres courante.
  const pageKey = `${query}|${categoryFilter}|${rarityFilter}|${activePage}|${sortBy}`;
  const [pageState, setPageState] = useState({ key: pageKey, page: 1 });
  const page = pageState.key === pageKey ? pageState.page : 1;
  const setPage = (update: (value: number) => number) => setPageState({ key: pageKey, page: update(page) });
  const [selectedCosmetic, setSelectedCosmetic] = useState<Cosmetic | null>(null);
  const [selectedBooster, setSelectedBooster] = useState<BoosterDefinition>(BOOSTERS[0]);
  const [lastPull, setLastPull] = useState<Array<{ cosmetic: Cosmetic; rarity: TcgRarity }> | null>(null);
  const [isOpening, setIsOpening] = useState(false);
  const [toast, setToast] = useState('');
  const [endpointStates, setEndpointStates] = useState<Record<string, EndpointState>>({});
  const [showAllShop, setShowAllShop] = useState(false);

  const persist = useCallback((next: PlayerState) => { setPlayer(next); saveState(next); }, []);
  // Les setState se font dans les callbacks .then (jamais de façon synchrone dans un effet) ;
  // au montage, playerLoading et loading valent déjà true.
  const loadPlayer = useCallback(() => fetchPlayerState().then(
    (next) => { setPlayer(next); saveState(next); },
    (error: unknown) => { setPlayerError(error instanceof Error ? error.message : 'Impossible de charger ton compte.'); },
  ).finally(() => setPlayerLoading(false)), []);
  const syncPlayer = useCallback(() => {
    setPlayerLoading(true);
    setPlayerError('');
    return loadPlayer();
  }, [loadPlayer]);
  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3000); }, []);

  const loadAppData = useCallback((manual: boolean) => fetchAppData((key, state) => setEndpointStates((current) => ({ ...current, [key]: state })), manual).then((result) => {
    setData(result);
    setEndpointStates(result.endpointStates);
    setLoading(false);
    setRefreshing(false);
    if (manual) notify(result.cosmetics.length ? 'Données Fortnite actualisées.' : 'Actualisation terminée, mais le catalogue est indisponible.');
  }), [notify]);
  const refresh = useCallback((manual = false) => {
    if (manual) setRefreshing(true);
    return loadAppData(manual);
  }, [loadAppData]);

  useEffect(() => { void loadAppData(false); }, [loadAppData]);
  useEffect(() => { void loadPlayer(); }, [loadPlayer]);
  useEffect(() => { saveState(player); }, [player]);

  const cosmeticsById = useMemo(() => new Map(data.cosmetics.map((cosmetic) => [cosmetic.id, cosmetic])), [data.cosmetics]);
  const ownedUnique = Object.keys(player.collection).length;
  const progress = data.cosmetics.length ? Math.min(100, ownedUnique / data.cosmetics.length * 100) : 0;

  const catalogFiltered = useMemo(() => {
    let items = [...data.cosmetics];
    const term = query.trim().toLocaleLowerCase('fr');
    if (term) items = items.filter((item) => `${item.name} ${item.id} ${item.series?.value || ''} ${item.set?.value || ''}`.toLocaleLowerCase('fr').includes(term));
    if (categoryFilter !== 'Toutes') items = items.filter((item) => categoryOf(item) === categoryFilter);
    if (rarityFilter !== 'Toutes') items = items.filter((item) => RARITY_META[getTcgRarity(item)].label === rarityFilter);
    if (activePage === 'collection') items = items.filter((item) => Boolean(player.collection[item.id]));
    if (activePage === 'new') {
      const ids = new Set(data.newCosmetics.map((item) => item.id));
      items = items.filter((item) => ids.has(item.id));
    }
    items.sort((a, b) => {
      if (sortBy === 'rarity') return RARITIES.indexOf(getTcgRarity(b)) - RARITIES.indexOf(getTcgRarity(a));
      if (sortBy === 'newest') { const ai = data.newCosmetics.findIndex((item) => item.id === a.id); const bi = data.newCosmetics.findIndex((item) => item.id === b.id); return (ai < 0 ? 999999 : ai) - (bi < 0 ? 999999 : bi); }
      return a.name.localeCompare(b.name, 'fr');
    });
    return items;
  }, [data.cosmetics, data.newCosmetics, query, categoryFilter, rarityFilter, activePage, player.collection, sortBy]);

  const pageSize = 48;
  const totalPages = Math.max(1, Math.ceil(catalogFiltered.length / pageSize));
  const pageItems = catalogFiltered.slice((page - 1) * pageSize, page * pageSize);

  const updatePlayer = (updater: (current: PlayerState) => PlayerState) => persist(updater(player));

  async function openBooster(booster: BoosterDefinition) {
    if (isOpening) return;
    if (player.profile.coins < booster.price) { notify('Pas assez de coins. Réclame ta récompense quotidienne !'); return; }
    if (!data.cosmetics.length) { notify('Le catalogue doit être chargé avant d’ouvrir un booster.'); return; }
    setSelectedBooster(booster);
    setLastPull(null);
    setIsOpening(true);
    try {
      const response = await fetch('/api/player/open-booster', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ boosterId: booster.id }),
      });
      const payload = await response.json() as { player?: PlayerState; results?: Array<{ cosmetic: Cosmetic; rarity: TcgRarity }>; error?: string };
      if (!response.ok || !payload.player || !payload.results) throw new Error(payload.error || 'Impossible d’ouvrir ce booster.');
      await new Promise((resolve) => window.setTimeout(resolve, player.settings.reduceMotion ? 50 : 1150));
      const next = { ...payload.player, settings: player.settings };
      persist(next);
      setLastPull(payload.results);
      const top = payload.results.reduce((best, item) => RARITIES.indexOf(item.rarity) > RARITIES.indexOf(best) ? item.rarity : best, 'Common' as TcgRarity);
      notify(`${payload.results.length} cartes obtenues · meilleure rareté : ${RARITY_META[top].label}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Échec de l’ouverture du booster.');
    } finally {
      setIsOpening(false);
    }
  }

  async function claimDailyReward() {
    try {
      const response = await fetch('/api/player/daily-reward', { method: 'POST', credentials: 'include' });
      const payload = await response.json() as { player?: PlayerState; error?: string };
      if (!response.ok || !payload.player) throw new Error(payload.error || 'Récompense indisponible.');
      persist({ ...payload.player, settings: player.settings });
      notify('Récompense quotidienne : +150 coins !');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Impossible de récupérer ta récompense.');
    }
  }

  async function toggleFavorite(id: string) {
    const existing = player.collection[id];
    if (!existing) return;
    const favorite = !existing.favorite;
    try {
      const response = await fetch('/api/player/favorite', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cosmeticId: id, favorite }) });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Impossible de modifier ce favori.');
      persist({ ...player, collection: { ...player.collection, [id]: { ...existing, favorite } } });
    } catch (error) { notify(error instanceof Error ? error.message : 'Erreur de sauvegarde du favori.'); }
  }

  async function saveProfile() {
    try {
      const response = await fetch('/api/player/profile', { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: player.profile.name, avatar: player.profile.avatar }) });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Profil non enregistré.');
    } catch (error) { notify(error instanceof Error ? error.message : 'Impossible d’enregistrer le profil.'); }
  }

  function renderCosmeticGrid(items: Cosmetic[], ownedMode = false) {
    if (!items.length) return <div className="empty-state"><span>✦</span><h3>{loading ? 'Chargement du catalogue…' : 'Aucun cosmétique trouvé'}</h3><p>{loading ? 'Les données Fortnite arrivent.' : 'Essaie de modifier tes filtres ou actualise les données.'}</p></div>;
    return <div className={viewMode === 'grid' ? 'card-grid' : 'card-list'}>{items.map((cosmetic, index) => <div className="collection-card-wrap" key={cosmetic.id}>
      <CosmeticCard cosmetic={cosmetic} count={ownedMode ? player.collection[cosmetic.id]?.count : undefined} owned={ownedMode ? true : undefined} index={index} onClick={() => setSelectedCosmetic(cosmetic)} />
      {ownedMode && player.collection[cosmetic.id]?.favorite && <span className="favorite-pin">★</span>}
    </div>)}</div>;
  }

  function renderCatalogPage(title: string, eyebrow: string, description: string, items = pageItems, ownedMode = false) {
    const categories = ['Toutes', ...Array.from(new Set(data.cosmetics.map(categoryOf))).sort((a, b) => a.localeCompare(b, 'fr'))];
    return <>
      <PageHeading eyebrow={eyebrow} title={title} description={description} action={<div className="view-toggle"><button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')}>▦</button><button className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')}>☷</button></div>} />
      <div className="filter-bar">
        <label className="search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un cosmétique…" /></label>
        <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>{categories.map((category) => <option key={category}>{category}</option>)}</select>
        <select value={rarityFilter} onChange={(event) => setRarityFilter(event.target.value)}><option>Toutes</option>{RARITIES.map((rarity) => <option key={rarity}>{RARITY_META[rarity].label}</option>)}</select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="name">Nom A → Z</option><option value="rarity">Rareté</option><option value="newest">Nouveautés</option></select>
      </div>
      <div className="results-line"><span>{formatNumber(catalogFiltered.length)} résultat{catalogFiltered.length > 1 ? 's' : ''}</span><span>{data.cosmetics.length ? `${formatNumber(ownedUnique)} / ${formatNumber(data.cosmetics.length)} uniques possédés` : 'Catalogue non chargé'}</span></div>
      {renderCosmeticGrid(items, ownedMode)}
      {catalogFiltered.length > pageSize && <div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>← Précédent</button><span>Page {page} / {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>Suivant →</button></div>}
    </>;
  }

  const shopObject = (data.shop && typeof data.shop === 'object' ? data.shop : {}) as Record<string, unknown>;
  const shopEntries = getNestedArrays(shopObject).filter((entry) => entry && typeof entry === 'object').slice(0, 60);
  const newsItems = getNestedArrays(data.news).filter((entry) => entry && typeof entry === 'object').slice(0, 30);
  const playlistItems = getNestedArrays(data.playlists).filter((entry) => entry && typeof entry === 'object').slice(0, 50);
  const bannerItems = getNestedArrays(data.banners).filter((entry) => entry && typeof entry === 'object').slice(0, 80);
  const mapObj = (data.map && typeof data.map === 'object' ? data.map : {}) as Record<string, unknown>;
  const mapImages = (mapObj.images && typeof mapObj.images === 'object' ? mapObj.images : {}) as Record<string, unknown>;
  const mapImage = String(mapImages.pois || mapImages.blank || mapImages.map || mapObj.image || '');

  function HomePage() {
    const recent = [...data.newCosmetics].slice(0, 6);
    const latestPulls = player.history.slice(0, 4);
    return <>
      <section className="hero-banner">
        <div className="hero-copy"><span className="eyebrow"><i /> TON UNIVERS FORTNITE, TA COLLECTION</span><h1>COLLECTE.<br /><em>COMPLÈTE.</em><br />DOMINE.</h1><p>Chaque drop peut cacher une pépite. Ouvre des boosters, découvre des cosmétiques et construis une collection qui te ressemble.</p><div className="hero-actions"><button className="button button-primary" onClick={() => setActivePage('boosters')}>Ouvrir des boosters <span>↗</span></button><button className="button button-ghost" onClick={() => setActivePage('catalogue')}>Explorer le catalogue</button></div></div>
        <div className="hero-art"><div className="hero-ring ring-one" /><div className="hero-ring ring-two" /><div className="hero-orbit orbit-a">DROP 001</div><div className="hero-orbit orbit-b">FORTNITE COLLECTION</div><div className="hero-card hero-card-back">✦</div><div className="hero-card hero-card-front"><div className="hero-card-glow" /><span>DROPZONE / 001</span><div className="hero-card-symbol">✧</div><strong>YOUR NEXT<br />GREAT DROP</strong><small>LIMITED COLLECTION</small></div><div className="hero-spark spark-one">✦</div><div className="hero-spark spark-two">✧</div></div>
        <div className="hero-bottom"><span><b>01</b> COLLECTIONNE SANS LIMITE</span><span><b>02</b> DÉCOUVRE TON PROCHAIN FAVORI</span><span><b>03</b> COMPLÈTE LE SET</span></div>
      </section>
      <div className="stat-grid">
        <StatCard label="Cartes possédées" value={formatNumber(allOwned(player))} icon="▤" detail={`${formatNumber(ownedUnique)} références uniques`} />
        <StatCard label="Progression" value={`${progress.toFixed(1).replace('.', ',')}%`} icon="◉" detail={`${formatNumber(data.cosmetics.length - ownedUnique > 0 ? data.cosmetics.length - ownedUnique : 0)} à découvrir`} />
        <StatCard label="Boosters ouverts" value={formatNumber(player.profile.boostersOpened)} icon="▣" detail="Depuis le début" />
        <StatCard label="Ton portefeuille" value={formatNumber(player.profile.coins)} icon="◈" detail="Coins disponibles" accent />
      </div>
      <div className="section-heading"><div><span className="eyebrow">ÇA VIENT DE TOMBER</span><h2>Les nouveautés</h2></div><button className="text-link" onClick={() => setActivePage('new')}>Tout voir <span>→</span></button></div>
      {recent.length ? <div className="card-grid card-grid-six">{recent.map((item, index) => <CosmeticCard key={item.id} cosmetic={item} owned={Boolean(player.collection[item.id])} index={index} onClick={() => setSelectedCosmetic(item)} />)}</div> : <div className="notice-panel"><span>✦</span><div><strong>{loading ? 'Récupération des nouveautés…' : 'Les nouveautés ne sont pas disponibles'}</strong><p>Le contenu sera affiché dès que l’API Fortnite répondra.</p></div></div>}
      <div className="home-lower-grid"><section className="panel progression-panel"><div className="panel-heading"><div><span className="eyebrow">TON PARCOURS</span><h3>Collection globale</h3></div><span className="panel-icon">↗</span></div><div className="progress-big"><strong>{progress.toFixed(1).replace('.', ',')}<small>%</small></strong><span>{formatNumber(ownedUnique)} / {formatNumber(data.cosmetics.length)} objets uniques</span></div><div className="progress-track"><i style={{ width: `${progress}%` }} /></div><div className="progress-foot"><span>Continue à ouvrir des boosters</span><button className="text-link" onClick={() => setActivePage('collection')}>Voir ma collection →</button></div></section>
      <section className="panel daily-panel"><div className="daily-orb">✦</div><div className="daily-content"><span className="eyebrow">RÉCOMPENSE GRATUITE</span><h3>Le drop du jour</h3><p>Récupère tes coins quotidiens pour ouvrir de nouveaux boosters.</p><button className="button button-primary button-small" disabled={player.profile.lastDailyReward === dateKey()} onClick={claimDailyReward}>{player.profile.lastDailyReward === dateKey() ? 'Déjà récupérée' : 'Récupérer +150 ◈'}</button></div></section></div>
      <div className="section-heading"><div><span className="eyebrow">TES DERNIERS TIRAGES</span><h2>Journal des drops</h2></div><button className="text-link" onClick={() => setActivePage('profile')}>Voir le profil →</button></div>
      {latestPulls.length ? <div className="history-strip">{latestPulls.map((record) => <div className="history-row" key={record.id}><span className="history-icon">▣</span><div><strong>{BOOSTERS.find((booster) => booster.id === record.boosterId)?.name || 'Booster'}</strong><small>{new Date(record.openedAt).toLocaleString('fr-FR')} · {record.cards.length} cartes</small></div><span className="history-count">+{record.cards.length}</span></div>)}</div> : <div className="notice-panel"><span>▣</span><div><strong>Ton premier drop t’attend</strong><p>Les cartes obtenues apparaîtront ici.</p></div><button className="text-link" onClick={() => setActivePage('boosters')}>Ouvrir un booster →</button></div>}
    </>;
  }

  function BoostersPage() {
    return <>
      <PageHeading eyebrow="LE MOMENT DE VÉRITÉ" title="Les boosters" description="Choisis ton drop. Chaque ouverture est une nouvelle chance d’ajouter une carte exceptionnelle à ta collection." action={<div className="coin-pill">◈ {formatNumber(player.profile.coins)} <small>COINS</small></div>} />
      <div className="booster-grid">{BOOSTERS.map((booster) => <button className={`booster-card ${selectedBooster.id === booster.id ? 'selected' : ''}`} style={{ '--booster-accent': booster.accent } as CSSProperties} key={booster.id} onClick={() => setSelectedBooster(booster)}><span className="booster-tag">{booster.tag}</span><div className="booster-visual"><div className="booster-backdrop" /><span className="booster-glyph">{booster.icon}</span><span className="booster-orbit orbit-left" /><span className="booster-orbit orbit-right" /></div><div className="booster-card-info"><small>{booster.subtitle}</small><strong>{booster.name}</strong><span>{booster.cards} cartes garanties</span><b>◈ {formatNumber(booster.price)}</b></div></button>)}</div>
      <section className="booster-detail panel"><div className="booster-detail-art" style={{ '--booster-accent': selectedBooster.accent } as CSSProperties}><span>{selectedBooster.icon}</span><small>{selectedBooster.name}</small></div><div className="booster-detail-copy"><span className="eyebrow">DROP SÉLECTIONNÉ</span><h2>{selectedBooster.name}</h2><p>{selectedBooster.description}</p><div className="booster-facts"><div><strong>{selectedBooster.cards}</strong><small>CARTES / DROP</small></div><div><strong>◈ {formatNumber(selectedBooster.price)}</strong><small>PRIX</small></div><div><strong>{selectedBooster.categories ? 'CIBLÉ' : 'GLOBAL'}</strong><small>CATÉGORIE</small></div></div><button className="button button-primary" disabled={isOpening || !data.cosmetics.length} onClick={() => openBooster(selectedBooster)}>{isOpening ? 'Ouverture en cours…' : `Ouvrir le booster · ${formatNumber(selectedBooster.price)} ◈`}</button></div></section>
      <section className="panel odds-panel"><div><span className="eyebrow">LES PROBABILITÉS</span><h3>Répartition des raretés</h3><p>Probabilités configurées pour le booster sélectionné. La rareté TCG reste indépendante de la rareté officielle Fortnite.</p></div><div className="odds-bars">{RARITIES.slice().reverse().map((rarity) => { const odds = BOOSTER_ODDS[selectedBooster.oddsKey]?.[rarity] || 0; return <div className="odds-row" key={rarity}><span style={{ color: RARITY_META[rarity].color }}>{RARITY_META[rarity].label}</span><div className="odds-track"><i style={{ width: `${Math.max(odds, 0.6)}%`, background: RARITY_META[rarity].color }} /></div><strong>{odds.toLocaleString('fr-FR')}%</strong></div>; })}</div></section>
    </>;
  }

  function ShopPage() {
    const entries = showAllShop ? shopEntries : shopEntries.slice(0, 18);
    return <><PageHeading eyebrow="LA ROTATION DU JOUR" title="Boutique Fortnite" description="Retrouve les objets de la boutique actuelle. Consultation uniquement : aucun achat Fortnite n’est effectué ici." action={<button className="button button-ghost button-small" onClick={() => void refresh(true)}>{refreshing ? 'Actualisation…' : '↻ Actualiser'}</button>} />
      {data.shop ? <><div className="shop-banner"><span className="eyebrow">ITEM SHOP · DONNÉES EN DIRECT</span><h2>La boutique<br /><em>du moment.</em></h2><p>Les sections et les objets sont récupérés depuis Fortnite-API.</p><span className="shop-date">MISE À JOUR : {data.lastRefresh ? new Date(data.lastRefresh).toLocaleString('fr-FR') : '—'}</span></div><div className="shop-grid">{entries.map((entry, index) => { const title = objectLabel(entry) || `Objet ${index + 1}`; const image = objectImage(entry); const obj = entry as Record<string, unknown>; const price = obj.finalPrice ?? obj.price ?? obj.regularPrice; return <div className="shop-item" key={`${title}-${index}`}><div className="shop-item-image">{image ? <img src={image} alt={title} loading="lazy" /> : <span>✦</span>}</div><strong>{title}</strong><small>{String(obj.sectionId || obj.section || 'BOUTIQUE')}</small>{price !== undefined && <b>◈ {String(price)}</b>}</div>; })}</div>{shopEntries.length > 18 && <button className="button button-ghost centered-button" onClick={() => setShowAllShop(!showAllShop)}>{showAllShop ? 'Réduire' : 'Afficher plus'}</button>}</> : <ApiEmpty endpoint="shop" states={endpointStates} />}
    </>;
  }

  function NewsPage() {
    return <><PageHeading eyebrow="TRANSMISSIONS DE L’ÎLE" title="Actualités" description="Les dernières actualités Fortnite, directement depuis l’API." action={<button className="button button-ghost button-small" onClick={() => void refresh(true)}>↻ Actualiser</button>} />{newsItems.length ? <div className="news-grid">{newsItems.map((item, index) => { const title = objectLabel(item) || `Actualité ${index + 1}`; const image = objectImage(item); const obj = item as Record<string, unknown>; return <article className="news-card" key={`${title}-${index}`}><div className="news-image">{image ? <img src={image} alt="" loading="lazy" /> : <span>◉</span>}</div><div className="news-copy"><span className="eyebrow">{String(obj.tabTitle || obj.mode || 'FORTNITE')}</span><h3>{title}</h3><p>{String(obj.body || obj.description || obj.adspace || 'Actualité publiée par Fortnite.')}</p></div></article>; })}</div> : <ApiEmpty endpoint="news" states={endpointStates} />}</>;
  }

  function MapPage() {
    const locations = Array.isArray(mapObj.pois) ? mapObj.pois as Array<Record<string, unknown>> : [];
    return <><PageHeading eyebrow="EXPLORE L’ÎLE" title="Carte Fortnite" description="La carte actuelle et les points d’intérêt transmis par Fortnite-API." action={<button className="button button-ghost button-small" onClick={() => void refresh(true)}>↻ Actualiser</button>} />{mapImage ? <div className="map-frame"><img src={mapImage} alt="Carte actuelle de Fortnite" /></div> : <ApiEmpty endpoint="map" states={endpointStates} />}<div className="section-heading"><div><span className="eyebrow">POINTS D’INTÉRÊT</span><h2>{locations.length || '—'} lieux disponibles</h2></div></div>{locations.length ? <div className="poi-grid">{locations.map((poi, index) => <div className="poi-card" key={String(poi.id || poi.name || index)}><span>⌖</span><strong>{String(poi.name || poi.id || `Lieu ${index + 1}`)}</strong></div>)}</div> : <div className="notice-panel"><span>⌖</span><div><strong>Les lieux ne sont pas disponibles</strong><p>Le endpoint peut ne pas fournir la liste des points d’intérêt dans cette réponse.</p></div></div>}</>;
  }

  function ModesPage() {
    return <><PageHeading eyebrow="CHOISIS TON MODE" title="Modes de jeu" description="Les playlists actuellement exposées par Fortnite-API." />{playlistItems.length ? <div className="mode-grid">{playlistItems.map((item, index) => { const title = objectLabel(item) || `Mode ${index + 1}`; const image = objectImage(item); const obj = item as Record<string, unknown>; return <div className="mode-card" key={`${title}-${index}`}><div className="mode-art">{image ? <img src={image} alt="" loading="lazy" /> : <span>◫</span>}</div><div><strong>{title}</strong><small>{String(obj.description || obj.subName || 'Mode Fortnite')}</small></div></div>; })}</div> : <ApiEmpty endpoint="playlists" states={endpointStates} />}<div className="section-heading"><div><span className="eyebrow">RESSOURCES DU JEU</span><h2>Bannières de profil</h2></div><span className="muted-count">{bannerItems.length} disponibles</span></div>{bannerItems.length ? <div className="banner-grid">{bannerItems.slice(0, 48).map((item, index) => { const image = objectImage(item); const title = objectLabel(item) || `Bannière ${index + 1}`; return <div className="banner-tile" key={`${title}-${index}`}>{image ? <img src={image} alt={title} loading="lazy" /> : <span>✦</span>}<small>{title}</small></div>; })}</div> : <div className="notice-panel"><span>✦</span><div><strong>Bannières indisponibles</strong><p>Le endpoint n’a pas retourné de liste exploitable.</p></div></div>}</>;
  }

  function ProfilePage() {
    const topPulls = player.history.flatMap((record) => record.cards).sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity)).slice(0, 5);
    return <><PageHeading eyebrow="TON IDENTITÉ DE COLLECTIONNEUR" title="Mon profil" description="Tes statistiques, ton historique et les cartes dont tu peux être fier." />
      <section className="profile-hero panel"><div className="profile-avatar">{player.profile.avatar ? <img src={player.profile.avatar} alt="Avatar" /> : (player.profile.name.trim()[0] || 'J').toUpperCase()}</div><div className="profile-main"><span className="eyebrow">COLLECTIONNEUR DEPUIS {new Date(player.profile.createdAt).toLocaleDateString('fr-FR')}</span><input className="profile-name-input" value={player.profile.name} maxLength={24} onChange={(event) => updatePlayer((current) => ({ ...current, profile: { ...current.profile, name: event.target.value } }))} onBlur={() => void saveProfile()} /><span className="profile-sub">Membre DROPZONE · Niveau collectionneur</span><input className="avatar-url-input" aria-label="URL de l’avatar" value={player.profile.avatar} placeholder="URL d’avatar (facultatif)" onChange={(event) => updatePlayer((current) => ({ ...current, profile: { ...current.profile, avatar: event.target.value } }))} onBlur={() => void saveProfile()} /></div><div className="profile-wallet"><small>PORTEFEUILLE</small><strong>◈ {formatNumber(player.profile.coins)}</strong></div></section>
      <div className="stat-grid profile-stats"><StatCard label="Cartes au total" value={formatNumber(allOwned(player))} icon="▤" detail="Doublons inclus" /><StatCard label="Cartes uniques" value={formatNumber(ownedUnique)} icon="✦" detail="Références distinctes" /><StatCard label="Doublons" value={formatNumber(allOwned(player) - ownedUnique)} icon="⧉" detail="Cartes en double" /><StatCard label="Boosters ouverts" value={formatNumber(player.profile.boostersOpened)} icon="▣" detail="Tous types confondus" /></div>
      <div className="profile-columns"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">TES PLUS BELLES TROUVAILLES</span><h3>Cartes remarquables</h3></div></div>{topPulls.length ? topPulls.map((card, index) => { const cosmetic = cosmeticsById.get(card.cosmeticId); return <div className="top-pull" key={`${card.cosmeticId}-${index}`}><span className="top-pull-rank">0{index + 1}</span>{cosmetic && <img src={imageOf(cosmetic)} alt="" />}<div><strong>{cosmetic?.name || card.cosmeticId}</strong><small>{RARITY_META[card.rarity].label}</small></div><b style={{ color: RARITY_META[card.rarity].color }}>✦</b></div>; }) : <p className="muted-copy">Tes tirages apparaîtront ici.</p>}</section><section className="panel"><div className="panel-heading"><div><span className="eyebrow">ACTIVITÉ</span><h3>Derniers boosters</h3></div></div>{player.history.length ? player.history.slice(0, 6).map((record) => <div className="history-row" key={record.id}><span className="history-icon">▣</span><div><strong>{BOOSTERS.find((booster) => booster.id === record.boosterId)?.name || 'Booster'}</strong><small>{new Date(record.openedAt).toLocaleString('fr-FR')}</small></div><span className="history-count">{record.cards.length} cartes</span></div>) : <p className="muted-copy">Aucun booster ouvert pour le moment.</p>}</section></div>
    </>;
  }

  function SettingsPage() {
    async function resetAccount() {
      if (!window.confirm('Supprimer définitivement ta collection et ton historique d’ouvertures ? Ton solde de coins et ton compte seront conservés.')) return;
      try {
        const response = await fetch('/api/player/reset', { method: 'POST', credentials: 'include' });
        const payload = await response.json() as { player?: PlayerState; error?: string };
        if (!response.ok || !payload.player) throw new Error(payload.error || 'Réinitialisation impossible.');
        persist({ ...payload.player, settings: player.settings });
        setLastPull(null);
        notify('Ta collection et ton historique ont été réinitialisés.');
      } catch (error) { notify(error instanceof Error ? error.message : 'Erreur de réinitialisation.'); }
    }

    return <><PageHeading eyebrow="CONFIGURATION" title="Paramètres" description="Gère ton compte, tes préférences et tes sauvegardes." />
      <div className="settings-layout"><section className="panel settings-panel"><span className="eyebrow">PRÉFÉRENCES</span><h3>Expérience de jeu</h3><SettingToggle label="Effets sonores" description="Préférence conservée pour les prochaines versions." checked={player.settings.sound} onChange={(checked) => updatePlayer((current) => ({ ...current, settings: { ...current.settings, sound: checked } }))} /><SettingToggle label="Réduire les animations" description="Réduit les animations d’ouverture des boosters." checked={player.settings.reduceMotion} onChange={(checked) => updatePlayer((current) => ({ ...current, settings: { ...current.settings, reduceMotion: checked } }))} /></section>
      <section className="panel settings-panel"><span className="eyebrow">COMPTE</span><h3>Connexion sécurisée</h3><p>Connecté avec <strong>{session?.user?.email || 'ton adresse e-mail'}</strong>. Tes coins, cartes et ouvertures sont synchronisés avec Cloudflare D1.</p><div className="storage-note">Ton mot de passe est géré par Better Auth et n’est jamais stocké dans le navigateur.</div><div className="settings-actions"><button className="button button-ghost" onClick={async () => { await authClient.signOut(); window.location.reload(); }}>Se déconnecter</button></div></section>
      <section className="panel settings-panel"><span className="eyebrow">SAUVEGARDE</span><h3>Exporter tes données</h3><p>Télécharge une copie JSON de ta collection, de ton portefeuille et de ton historique. La sauvegarde en ligne reste stockée sur ton compte.</p><div className="settings-actions"><button className="button button-primary" onClick={() => exportState(player)}>↓ Exporter mes données</button></div><div className="storage-note">Version des données : {player.schemaVersion} · Sauvegarde principale : Cloudflare D1.</div></section>
      <section className="panel settings-panel danger-panel"><span className="eyebrow">ZONE DE RÉINITIALISATION</span><h3>Réinitialiser mon espace</h3><p>Supprime les cartes et l’historique de tes ouvertures. Ton compte et ton solde de coins sont conservés.</p><button className="button button-danger" onClick={() => void resetAccount()}>Réinitialiser mes données</button></section>
      <section className="panel settings-panel"><span className="eyebrow">SOURCES & TRANSPARENCE</span><h3>État des connexions</h3><div className="endpoint-list">{Object.entries(endpointStates).map(([name, state]) => <div className="endpoint-row" key={name}><span className={`status-dot ${state.loading ? 'pending' : state.error ? 'error' : 'ok'}`} /><strong>{name}</strong><small>{state.loading ? 'Chargement' : state.error || 'Connecté'}</small></div>)}</div><button className="button button-ghost button-small" onClick={() => void refresh(true)}>↻ Actualiser les endpoints</button></section></div>
    </>;
  }

  function renderPage() {
    switch (activePage) {
      case 'home': return <HomePage />;
      case 'boosters': return <BoostersPage />;
      case 'collection': return renderCatalogPage('Ma collection', 'TES CARTES, TON HISTOIRE', 'Tous les cosmétiques que tu as obtenus. Les doublons sont indiqués sur chaque carte.', pageItems, true);
      case 'catalogue': return renderCatalogPage('Le catalogue', 'LE COMPENDIUM FORTNITE', 'Explore les cosmétiques remontés par Fortnite-API. Les objets non possédés restent visibles.');
      case 'new': return renderCatalogPage('Nouveautés', 'FRAÎCHEMENT AJOUTÉ', 'Les derniers cosmétiques signalés par Fortnite-API.', pageItems);
      case 'shop': return <ShopPage />;
      case 'news': return <NewsPage />;
      case 'map': return <MapPage />;
      case 'modes': return <ModesPage />;
      case 'profile': return <ProfilePage />;
      case 'settings': return <SettingsPage />;
      default: return <HomePage />;
    }
  }

  if (playerLoading) return <div className="sync-screen"><div><strong>CHARGEMENT DE TON ESPACE…</strong><p>Récupération de ta collection et de ton portefeuille.</p></div></div>;
  if (playerError) return <div className="sync-screen"><div><strong>IMPOSSIBLE DE CHARGER TON COMPTE</strong><p>{playerError}</p><button className="button button-primary" onClick={() => void syncPlayer()}>Réessayer</button></div></div>;

  const activeLabel = NAV_GROUPS.flatMap((group) => group.items).find((item) => item.id === activePage)?.label || 'Accueil';

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand" onClick={() => setActivePage('home')} role="button" tabIndex={0}><div className="brand-mark"><span>D</span><i /></div><div className="brand-name">DROPZONE<small>FORTNITE TCG</small></div></div>
      <div className="sidebar-label">MENU PRINCIPAL</div><nav>{NAV_GROUPS.map((group) => <div className="nav-group" key={group.title}><span className="nav-group-title">{group.title}</span>{group.items.map((item) => <button key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => { setActivePage(item.id); setQuery(''); setCategoryFilter('Toutes'); setRarityFilter('Toutes'); }}><span className="nav-icon">{item.icon}</span><span>{item.label}</span>{item.badge && <i>{item.badge}</i>}</button>)}</div>)}</nav>
      <div className="sidebar-spacer" /><div className="sidebar-player"><div className="player-avatar">{player.profile.name.trim()[0]?.toUpperCase() || 'J'}</div><div><strong>{player.profile.name}</strong><small>Collectionneur</small></div><button title="Mon profil" onClick={() => setActivePage('profile')}>↗</button></div><div className="sidebar-footer"><span className="live-dot" /> DONNÉES FORTNITE API</div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb"><span>DROPZONE</span><b>/</b>{activeLabel}</div><div className="topbar-actions"><div className="topbar-live"><span className="live-dot" /> {loading ? 'SYNCHRONISATION' : 'LIVE DATA'}</div><span className="account-email">{session?.user?.email || ''}</span><button className="account-logout" title="Se déconnecter" onClick={async () => { await authClient.signOut(); window.location.reload(); }}>Quitter</button><button className="refresh-button" title="Actualiser les données" onClick={() => void refresh(true)}>{refreshing ? '…' : '↻'}</button><button className="wallet-button" onClick={claimDailyReward}><span>◈</span>{formatNumber(player.profile.coins)}<small>COINS</small></button></div></header>
      <div className="page-content">{renderPage()}</div><footer className="site-footer"><span>DROPZONE <b>·</b> FAN PROJECT NON OFFICIEL</span><span>Fortnite et ses éléments appartiennent à leurs ayants droit. Non affilié à Epic Games.</span></footer></main>

    {lastPull && <div className="modal-backdrop pull-backdrop" role="presentation"><div className="pull-modal"><div className="pull-modal-top"><span className="eyebrow">DROP TERMINÉ · {selectedBooster.name.toUpperCase()}</span><button className="modal-close" onClick={() => setLastPull(null)}>×</button></div><h2>Voici ton <em>butin.</em></h2><p>{lastPull.length} nouvelles cartes ont rejoint ta collection.</p><div className="pull-grid">{lastPull.map(({ cosmetic, rarity }, index) => <div className="pull-card" key={`${cosmetic.id}-${index}`} style={{ animationDelay: `${index * 130}ms` }}><CosmeticCard cosmetic={cosmetic} rarity={rarity} onClick={() => setSelectedCosmetic(cosmetic)} /><span className="pull-rarity" style={{ color: RARITY_META[rarity].color }}>{RARITY_META[rarity].label}</span></div>)}</div><button className="button button-primary" onClick={() => { setLastPull(null); setActivePage('collection'); }}>Voir ma collection →</button></div></div>}
    {isOpening && <div className="opening-overlay"><div className="opening-pack" style={{ '--booster-accent': selectedBooster.accent } as CSSProperties}><span>{selectedBooster.icon}</span></div><strong>LE DROP ARRIVE…</strong><small>Préparation de tes cartes</small></div>}
    {selectedCosmetic && <CosmeticModal cosmetic={selectedCosmetic} owned={player.collection[selectedCosmetic.id]} onClose={() => setSelectedCosmetic(null)} onFavorite={() => toggleFavorite(selectedCosmetic.id)} />}
    {toast && <div className="toast"><span>✦</span>{toast}</div>}
  </div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
function StatCard({ label, value, icon, detail, accent }: { label: string; value: string; icon: string; detail: string; accent?: boolean }) {
  return <div className={`stat-card ${accent ? 'stat-accent' : ''}`}><div className="stat-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{detail}</small></div>;
}
function SettingToggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="setting-row"><div><strong>{label}</strong><small>{description}</small></div><button className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)} aria-pressed={checked}><i /></button></div>;
}
function ApiEmpty({ endpoint, states }: { endpoint: string; states: Record<string, EndpointState> }) {
  const state = states[endpoint];
  return <div className="empty-state api-empty"><span>◌</span><h3>{state?.loading ? 'Chargement des données…' : 'Données indisponibles'}</h3><p>{state?.error || 'Aucune donnée exploitable n’a été renvoyée par Fortnite-API pour le moment.'}</p></div>;
}
function CosmeticModal({ cosmetic, owned, onClose, onFavorite }: { cosmetic: Cosmetic; owned?: OwnedCard; onClose: () => void; onFavorite: () => void }) {
  const image = imageOf(cosmetic);
  const rarity = getTcgRarity(cosmetic);
  return <div className="modal-backdrop" onClick={onClose}><div className="cosmetic-modal" onClick={(event) => event.stopPropagation()}><button className="modal-close" onClick={onClose}>×</button><div className="modal-art" style={{ '--rarity-color': RARITY_META[rarity].color } as CSSProperties}>{image ? <img src={image} alt={cosmetic.name} /> : <span>✦</span>}<span className="modal-rarity">{RARITY_META[rarity].label} · RARETÉ TCG</span></div><div className="modal-info"><span className="eyebrow">{categoryOf(cosmetic).toUpperCase()} · {cosmetic.id}</span><h2>{cosmetic.name}</h2><p>{cosmetic.description || 'Aucune description disponible pour cet objet.'}</p><div className="detail-list"><div><span>Rareté Fortnite</span><strong>{cosmetic.rarity?.displayValue || cosmetic.rarity?.value || 'Non renseignée'}</strong></div><div><span>Série</span><strong>{cosmetic.series?.value || 'Aucune série'}</strong></div><div><span>Set</span><strong>{cosmetic.set?.value || 'Non renseigné'}</strong></div><div><span>Introduction</span><strong>{cosmetic.introduction?.text || [cosmetic.introduction?.chapter, cosmetic.introduction?.season].filter(Boolean).join(' · ') || 'Non renseignée'}</strong></div><div><span>État</span><strong>{owned ? `Possédé · ×${owned.count}` : 'Non possédé'}</strong></div></div>{cosmetic.variants?.length ? <div className="variant-list"><strong>Styles disponibles</strong>{cosmetic.variants.map((variant, index) => <span key={index}>{variant.channel || variant.type || 'Style'} · {variant.options?.length || 0} option(s)</span>)}</div> : null}<button className="button button-ghost" onClick={onFavorite} disabled={!owned}>{owned?.favorite ? '★ Retirer des favoris' : '☆ Ajouter aux favoris'}</button></div></div></div>;
}
