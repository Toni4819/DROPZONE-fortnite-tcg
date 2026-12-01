import type { CSSProperties } from 'react';
import type { Cosmetic, TcgRarity } from '../types';
import { getTcgRarity, RARITY_META } from '../data/rarity';

export function categoryOf(cosmetic: Cosmetic): string {
  const value = `${cosmetic.type?.value ?? ''} ${cosmetic.type?.displayValue ?? ''} ${cosmetic.type?.backendValue ?? ''}`.toLowerCase();
  if (value.includes('outfit') || value.includes('skin') || value.includes('tenue')) return 'Tenue';
  if (value.includes('pickaxe') || value.includes('outil de collecte')) return 'Pioche';
  if (value.includes('backpack') || value.includes('back bling') || value.includes('accessoire de dos')) return 'Accessoire de dos';
  if (value.includes('glider') || value.includes('planeur')) return 'Planeur';
  if (value.includes('emote') || value.includes('dance') || value.includes('danse')) return 'Emote';
  if (value.includes('wrap') || value.includes('revêtement')) return 'Revêtement';
  if (value.includes('loadingscreen') || value.includes('loading screen')) return 'Écran de chargement';
  if (value.includes('track') || value.includes('jam')) return 'Musique';
  if (value.includes('instrument')) return 'Instrument';
  if (value.includes('car') || value.includes('vehicle')) return 'Véhicule';
  if (value.includes('lego')) return value.includes('kit') ? 'Kit LEGO' : 'LEGO';
  return cosmetic.type?.displayValue || cosmetic.type?.value || 'Cosmétique';
}

export function imageOf(cosmetic: Cosmetic): string {
  const images = cosmetic.images || {};
  return String(images.featured || images.icon || images.large || images.small || images.masterpiece || '');
}

interface Props {
  cosmetic: Cosmetic;
  count?: number;
  rarity?: TcgRarity;
  owned?: boolean;
  onClick?: () => void;
  compact?: boolean;
  index?: number;
}

export default function CosmeticCard({ cosmetic, count, rarity = getTcgRarity(cosmetic), owned, onClick, compact, index = 0 }: Props) {
  const meta = RARITY_META[rarity];
  const image = imageOf(cosmetic);
  return (
    <button className={`cosmetic-card rarity-${rarity.toLowerCase()} ${compact ? 'compact' : ''} ${owned === false ? 'not-owned' : ''}`} onClick={onClick} style={{ '--rarity-color': meta.color, animationDelay: `${Math.min(index, 12) * 35}ms` } as CSSProperties} type="button">
      <div className="card-art">
        {image ? <img src={image} alt={cosmetic.name} loading="lazy" /> : <div className="card-no-image">✦</div>}
        <div className="card-art-shade" />
        <span className="card-rarity">{meta.label}</span>
        {count !== undefined && count > 1 && <span className="card-quantity">×{count}</span>}
        {owned === false && <span className="card-locked">NON POSSÉDÉ</span>}
        <span className="card-star">✧</span>
      </div>
      <div className="card-info">
        <span className="card-category">{categoryOf(cosmetic)}</span>
        <strong title={cosmetic.name}>{cosmetic.name}</strong>
        <span className="card-meta">{cosmetic.series?.value || cosmetic.set?.value || 'FORTNITE'}</span>
      </div>
    </button>
  );
}
