import { useState, type CSSProperties } from 'react';
import type { Cosmetic, TcgRarity } from '../types';
import { getTcgRarity, RARITY_META } from '../data/rarity';
import { categoryOf, imagesOf } from '../data/cosmetics';
import { useI18n } from '../i18n';
import Icon from './Icon';

interface Props {
  cosmetic: Cosmetic;
  count?: number;
  rarity?: TcgRarity;
  owned?: boolean;
  wished?: boolean;
  favorite?: boolean;
  onClick?: () => void;
  compact?: boolean;
  index?: number;
}

export default function CosmeticCard({ cosmetic, count, rarity = getTcgRarity(cosmetic), owned, wished, favorite, onClick, compact, index = 0 }: Props) {
  const { t } = useI18n();
  const meta = RARITY_META[rarity];
  const sources = imagesOf(cosmetic);
  // Si une image échoue, on passe à la suivante (l'index repart à 0 quand la carte change).
  const [fallback, setFallback] = useState({ id: cosmetic.id, index: 0 });
  const imageIndex = fallback.id === cosmetic.id ? fallback.index : 0;
  const image = sources[imageIndex];
  return (
    <button className={`cosmetic-card rarity-${rarity.toLowerCase()} ${compact ? 'compact' : ''} ${owned === false ? 'not-owned' : ''}`} onClick={onClick} style={{ '--rarity-color': meta.color, animationDelay: `${Math.min(index, 12) * 35}ms` } as CSSProperties} type="button">
      <div className="card-art">
        {image ? <img src={image} alt={cosmetic.name} loading="lazy" onError={() => setFallback({ id: cosmetic.id, index: imageIndex + 1 })} /> : <div className="card-no-image"><Icon name="sparkles" size={30} /></div>}
        <div className="card-art-shade" />
        <span className="card-rarity">{t(`rarity.${rarity}`)}</span>
        {count !== undefined && count > 1 && <span className="card-quantity">×{count}</span>}
        {owned === false && <span className="card-locked">{t('card.notOwned')}</span>}
        {wished && <span className="card-wish" title={t('wishlist.title')}><Icon name="heart" size={14} fill /></span>}
        {favorite && <span className="card-fav" title={t('card.favorite')}><Icon name="star" size={13} fill /></span>}
        <span className="card-star"><Icon name="sparkle" size={14} /></span>
      </div>
      <div className="card-info">
        <span className="card-category">{t(`cat.${categoryOf(cosmetic)}`)}</span>
        <strong title={cosmetic.name}>{cosmetic.name}</strong>
        <span className="card-meta">{cosmetic.series?.value || cosmetic.set?.value || 'FORTNITE'}</span>
      </div>
    </button>
  );
}
