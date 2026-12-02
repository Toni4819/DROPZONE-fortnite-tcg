import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Cosmetic, OwnedCard, PullCard, TcgRarity } from '../types';
import { maxOpenable, OPEN_QUANTITIES, type BoosterDefinition } from '../data/boosters';
import { getTcgRarity, RARITIES, RARITY_META } from '../data/rarity';
import { useI18n } from '../i18n';
import CosmeticCard from './CosmeticCard';
import Icon from './Icon';
import { Currency } from './ui';

export interface OpenResult { packs: PullCard[][]; wishlistHits: string[]; }

interface Props {
  booster: BoosterDefinition;
  /** Cartes de la catégorie (catalogue chargé côté client, pour l'affichage uniquement). */
  pool: Cosmetic[];
  coins: number;
  collection: Record<string, OwnedCard>;
  wishlist: Record<string, string>;
  cosmeticsById: Map<string, Cosmetic>;
  catalogueReady: boolean;
  /** Appelle le serveur (tirage, débit) ; renvoie null en cas d'échec (message déjà affiché). */
  onOpen: (count: number) => Promise<OpenResult | null>;
  onCosmetic: (cosmetic: Cosmetic) => void;
  onSeeCollection: () => void;
  onClose: () => void;
}

type View = 'menu' | 'content' | 'open';
type Quantity = number | 'all';
interface Opening { packs: PullCard[][]; wishlistHits: string[]; ownedBefore: Set<string>; revealed: number; }

const CONTENT_STEP = 24;

function bestRarity(cards: PullCard[]): TcgRarity {
  return cards.reduce<TcgRarity>((best, card) => RARITIES.indexOf(card.rarity) > RARITIES.indexOf(best) ? card.rarity : best, 'Common');
}

export default function BoosterDialog({ booster, pool, coins, collection, wishlist, cosmeticsById, catalogueReady, onOpen, onCosmetic, onSeeCollection, onClose }: Props) {
  const { t, formatNumber } = useI18n();
  const [view, setView] = useState<View>('menu');
  const [quantity, setQuantity] = useState<Quantity>(1);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [contentLimit, setContentLimit] = useState(CONTENT_STEP);

  const max = maxOpenable(coins, booster.price);
  const count = quantity === 'all' ? max : quantity;
  const canOpen = catalogueReady && count >= 1 && count <= max;
  const owned = pool.filter((cosmetic) => collection[cosmetic.id]).length;
  const accent = { '--booster-accent': booster.accent } as CSSProperties;
  const category = t(`cat.${booster.id}`);

  const sortedPool = useMemo(() => [...pool].sort((a, b) => RARITIES.indexOf(getTcgRarity(b)) - RARITIES.indexOf(getTcgRarity(a)) || a.name.localeCompare(b.name)), [pool]);
  const rarityCounts = useMemo(() => RARITIES.map((rarity) => {
    const cards = pool.filter((cosmetic) => getTcgRarity(cosmetic) === rarity);
    return { rarity, total: cards.length, owned: cards.filter((cosmetic) => collection[cosmetic.id]).length };
  }).filter((entry) => entry.total > 0).reverse(), [pool, collection]);

  // Échap ferme la popup (sauf pendant l'appel serveur).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loading, onClose]);

  async function startOpening() {
    if (!canOpen || loading) return;
    const ownedBefore = new Set(Object.keys(collection));
    setLoading(true);
    const result = await onOpen(count);
    setLoading(false);
    if (result) setOpening({ ...result, ownedBefore, revealed: 1 });
  }

  function onPackClick() {
    if (!opening) { void startOpening(); return; }
    if (opening.revealed < opening.packs.length) setOpening({ ...opening, revealed: opening.revealed + 1 });
  }

  function renderPackArt(label: string, hint: string, disabled: boolean) {
    return <button type="button" className={`pack-art ${loading ? 'shaking' : ''}`} style={accent} disabled={disabled} onClick={onPackClick} aria-label={hint}>
      <span className="pack-shine" />
      <span className="pack-label">{label}</span>
      <Icon name={booster.icon} size={64} />
      <strong>{category}</strong>
      <small>{hint}</small>
    </button>;
  }

  function renderPack(cards: PullCard[], packIndex: number, firstNew: Set<string>) {
    return <section className="reveal-pack" key={packIndex}>
      {opening && opening.packs.length > 1 && <span className="eyebrow">{t('boosterDialog.pack', { index: packIndex + 1 })}</span>}
      <div className="reveal-grid">{cards.map(({ cosmeticId, rarity }, index) => {
        const cosmetic = cosmeticsById.get(cosmeticId) ?? { id: cosmeticId, name: cosmeticId, category: booster.id };
        const hit = opening?.wishlistHits.includes(cosmeticId);
        const isNew = firstNew.has(`${packIndex}:${index}`);
        return <div className={`reveal-card rarity-glow-${rarity.toLowerCase()} ${hit ? 'wish-hit' : ''}`} key={`${cosmeticId}-${index}`} style={{ animationDelay: `${index * 110}ms`, '--rarity-color': RARITY_META[rarity].color } as CSSProperties}>
          <CosmeticCard cosmetic={cosmetic} rarity={rarity} onClick={() => onCosmetic(cosmetic)} />
          {(hit || isNew) && <span className="reveal-tag">
            {hit ? <b className="wish"><Icon name="heart" size={11} fill /> {t('pull.wishlistHit')}</b> : <b className="new">{t('boosterDialog.new')}</b>}
          </span>}
        </div>;
      })}</div>
    </section>;
  }

  function renderOpening() {
    if (!opening) {
      const options: Quantity[] = [...OPEN_QUANTITIES, 'all'];
      return <>
        <span className="eyebrow">{t('boosterDialog.quantity')}</span>
        <div className="quantity-picker" role="radiogroup" aria-label={t('boosterDialog.quantity')}>{options.map((option) => {
          const value = option === 'all' ? max : option;
          const disabled = value < 1 || value > max;
          return <button key={String(option)} type="button" role="radio" aria-checked={quantity === option} className={quantity === option ? 'active' : ''} disabled={disabled} onClick={() => setQuantity(option)}>
            {option === 'all' ? <>{t('boosterDialog.all')}<small>x{formatNumber(max)}</small></> : `x${option}`}
          </button>;
        })}</div>
        <div className="open-cost"><span>{t('boosterDialog.summary', { boosters: count, cards: count * booster.cards })}</span><strong><Currency kind="coins" value={count * booster.price} /></strong></div>
        {max < 1 ? <p className="dialog-warning">{t('booster.notEnough')}</p> : !catalogueReady ? <p className="dialog-warning">{t('booster.needCatalogue')}</p> : null}
        {renderPackArt(t('booster.subtitle'), loading ? t('boosters.opening') : t('boosterDialog.tapToOpen'), !canOpen || loading)}
      </>;
    }

    const { packs, revealed } = opening;
    const shown = packs.slice(0, revealed);
    const remaining = packs.length - revealed;
    // « Nouveau » : première apparition d'une carte qui n'était pas dans la collection avant l'ouverture.
    const seen = new Set<string>();
    const firstNew = new Set<string>();
    packs.forEach((cards, packIndex) => cards.forEach((card, index) => {
      if (!opening.ownedBefore.has(card.cosmeticId) && !seen.has(card.cosmeticId)) firstNew.add(`${packIndex}:${index}`);
      seen.add(card.cosmeticId);
    }));
    const all = packs.flat();

    return <>
      {remaining > 0
        ? <div className="reveal-head">
          {renderPackArt(t('boosterDialog.remaining', { count: remaining }), t('boosterDialog.tapNext'), false)}
          <button type="button" className="button button-ghost" onClick={() => setOpening({ ...opening, revealed: packs.length })}><Icon name="eye" size={14} />{t('boosterDialog.revealAll')}</button>
        </div>
        : <div className="reveal-summary">
          <span className="eyebrow">{t('pull.done', { booster: category.toUpperCase() })}</span>
          <h3>{t('boosterDialog.done', { count: all.length })}</h3>
          <p><span style={{ color: RARITY_META[bestRarity(all)].color }}>{t(`rarity.${bestRarity(all)}`)}</span> · {t('boosterDialog.newCount', { count: firstNew.size })}</p>
          <div className="dialog-actions">
            <button type="button" className="button button-primary" onClick={() => setOpening(null)}><Icon name="refresh" size={14} />{t('pull.again')}</button>
            <button type="button" className="button button-ghost" onClick={onSeeCollection}>{t('pull.seeCollection')}<Icon name="arrowRight" size={14} /></button>
          </div>
        </div>}
      {/* Dernier booster ouvert en premier : pas besoin de défiler après chaque ouverture. */}
      <div className="reveal-list">{shown.map((cards, index) => ({ cards, index })).reverse().map(({ cards, index }) => renderPack(cards, index, firstNew))}</div>
    </>;
  }

  function renderContent() {
    return <>
      <p className="dialog-text">{t('boosterDialog.contentText', { count: formatNumber(pool.length), owned: formatNumber(owned) })}</p>
      <div className="rarity-chips">{rarityCounts.map(({ rarity, total, owned: have }) => <span key={rarity} style={{ '--rarity-color': RARITY_META[rarity].color } as CSSProperties}><b>{t(`rarity.${rarity}`)}</b>{formatNumber(have)} / {formatNumber(total)}</span>)}</div>
      <div className="card-grid dialog-grid">{sortedPool.slice(0, contentLimit).map((cosmetic, index) => <CosmeticCard key={cosmetic.id} cosmetic={cosmetic} owned={Boolean(collection[cosmetic.id])} count={collection[cosmetic.id]?.count} wished={Boolean(wishlist[cosmetic.id])} index={index} onClick={() => onCosmetic(cosmetic)} />)}</div>
      {sortedPool.length > contentLimit && <button type="button" className="button button-ghost centered-button" onClick={() => setContentLimit(contentLimit + CONTENT_STEP * 2)}>{t('common.showMore')}</button>}
    </>;
  }

  const backTo = view !== 'menu' && !loading && !(opening && opening.revealed < opening.packs.length);

  return <div className="modal-backdrop booster-backdrop-layer" onClick={() => { if (!loading) onClose(); }}>
    <div className={`booster-dialog view-${view}`} role="dialog" aria-modal="true" aria-label={t('booster.name', { category })} onClick={(event) => event.stopPropagation()} style={accent}>
      <div className="dialog-top">
        {backTo ? <button type="button" className="icon-button" onClick={() => { setView('menu'); setOpening(null); }} aria-label={t('common.back')}><Icon name="arrowLeft" size={16} /></button> : <span />}
        <div className="dialog-title"><Icon name={booster.icon} size={18} /><strong>{t('booster.name', { category })}</strong></div>
        <button type="button" className="icon-button" onClick={onClose} disabled={loading} aria-label={t('common.close')}><Icon name="close" size={16} /></button>
      </div>

      {view === 'menu' && <div className="dialog-menu">
        <div className="dialog-pack-preview"><span className="pack-shine" /><Icon name={booster.icon} size={58} /><small>{category}</small></div>
        <p className="dialog-text">{t('booster.description', { category: category.toLowerCase(), count: formatNumber(pool.length) })}</p>
        <div className="booster-facts"><div><strong>{booster.cards}</strong><small>{t('boosters.factCards')}</small></div><div><strong><Currency kind="coins" value={booster.price} /></strong><small>{t('boosters.factPrice')}</small></div><div><strong>{formatNumber(owned)} / {formatNumber(pool.length)}</strong><small>{t('boosters.factOwned')}</small></div></div>
        <div className="dialog-actions">
          <button type="button" className="button button-ghost" onClick={() => setView('content')}><Icon name="eye" size={14} />{t('boosterDialog.content')}</button>
          <button type="button" className="button button-primary" onClick={() => setView('open')}><Icon name="booster" size={14} />{t('boosterDialog.open')}</button>
        </div>
      </div>}
      {view === 'content' && <div className="dialog-body">{renderContent()}<div className="dialog-actions sticky-actions"><button type="button" className="button button-primary" onClick={() => setView('open')}><Icon name="booster" size={14} />{t('boosterDialog.open')}</button></div></div>}
      {view === 'open' && <div className="dialog-body dialog-open">{renderOpening()}</div>}
    </div>
  </div>;
}
