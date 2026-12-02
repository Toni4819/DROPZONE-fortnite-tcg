import { useState, type CSSProperties } from 'react';
import type { Cosmetic, OwnedCard, UserSummary } from '../types';
import { categoryOf, imagesOf } from '../data/cosmetics';
import { CRAFT_COST, RECYCLE_VALUE } from '../data/economy';
import { getTcgRarity, RARITY_META } from '../data/rarity';
import { youtubeEmbed } from '../data/media';
import { apiFetch, errorMessage } from '../data/server';
import { useI18n } from '../i18n';
import Icon from './Icon';
import { Avatar, Currency } from './ui';

interface Props {
  cosmetic: Cosmetic;
  owned?: OwnedCard;
  wished: boolean;
  crowns: number;
  onClose: () => void;
  onFavorite: () => void;
  onWishlist: () => void;
  onRecycle: () => void;
  onCraft: () => void;
  onGift: (friend: UserSummary) => Promise<void>;
}

export default function CosmeticModal({ cosmetic, owned, wished, crowns, onClose, onFavorite, onWishlist, onRecycle, onCraft, onGift }: Props) {
  const { t, formatNumber } = useI18n();
  const sources = imagesOf(cosmetic);
  const [imageIndex, setImageIndex] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [friends, setFriends] = useState<UserSummary[] | null>(null);
  const [friendsError, setFriendsError] = useState('');
  const [busy, setBusy] = useState(false);
  const rarity = getTcgRarity(cosmetic);
  const image = sources[imageIndex];
  const duplicates = owned ? owned.count - 1 : 0;
  const craftCost = CRAFT_COST[rarity];
  const isMusic = cosmetic.category === 'music';

  function openGift() {
    setGiftOpen(true);
    if (friends) return;
    apiFetch<{ friends: UserSummary[] }>('/api/social/friends').then(
      (payload) => setFriends(payload.friends),
      (error: unknown) => setFriendsError(errorMessage(error, t('error.generic'))),
    );
  }

  async function sendGift(friend: UserSummary) {
    setBusy(true);
    try { await onGift(friend); setGiftOpen(false); } finally { setBusy(false); }
  }

  return <div className="modal-backdrop" onClick={onClose}>
    <div className="cosmetic-modal" role="dialog" aria-modal="true" aria-label={cosmetic.name} onClick={(event) => event.stopPropagation()}>
      <button className="modal-close" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={16} /></button>
      <div className="modal-art" style={{ '--rarity-color': RARITY_META[rarity].color } as CSSProperties}>
        {showVideo && cosmetic.showcaseVideo
          ? <iframe className="modal-video" src={youtubeEmbed(cosmetic.showcaseVideo)} title={cosmetic.name} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          : image ? <img src={image} alt={cosmetic.name} onError={() => setImageIndex(imageIndex + 1)} /> : <span><Icon name="sparkles" size={40} /></span>}
        <span className="modal-rarity">{t(`rarity.${rarity}`)} · {t('modal.tcgRarity')}</span>
      </div>
      <div className="modal-info">
        <span className="eyebrow">{t(`cat.${categoryOf(cosmetic)}`).toUpperCase()} · {cosmetic.id}</span>
        <h2>{cosmetic.name}</h2>
        <p>{cosmetic.description || t('modal.noDescription')}</p>
        <div className="detail-list">
          <div><span>{t('modal.fnRarity')}</span><strong>{cosmetic.rarity?.displayValue || cosmetic.rarity?.value || t('modal.unknown')}</strong></div>
          <div><span>{t('modal.series')}</span><strong>{cosmetic.series?.value || t('modal.noSeries')}</strong></div>
          <div><span>{t('modal.set')}</span><strong>{cosmetic.set?.value || t('modal.unknown')}</strong></div>
          <div><span>{t('modal.introduction')}</span><strong>{cosmetic.introduction?.text || [cosmetic.introduction?.chapter, cosmetic.introduction?.season].filter(Boolean).join(' · ') || t('modal.unknown')}</strong></div>
          <div><span>{t('modal.status')}</span><strong>{owned ? t('modal.ownedCount', { count: owned.count }) : t('modal.notOwned')}</strong></div>
        </div>
        {cosmetic.variants?.length ? <div className="variant-list"><strong>{t('modal.styles')}</strong>{cosmetic.variants.map((variant, index) => <span key={index}>{variant.channel || variant.type || 'Style'} · {variant.options?.length || 0}</span>)}</div> : null}

        <div className="modal-actions">
          {cosmetic.showcaseVideo && <button className="button button-ghost button-small" onClick={() => setShowVideo(!showVideo)}><Icon name={showVideo ? 'stop' : 'play'} size={13} />{showVideo ? t('modal.hideVideo') : isMusic ? t('modal.listen') : t('modal.watch')}</button>}
          {owned
            ? <button className="button button-ghost button-small" onClick={onFavorite}><Icon name={owned.favorite ? 'starOff' : 'star'} size={13} />{owned.favorite ? t('modal.unfavorite') : t('modal.favorite')}</button>
            : <button className="button button-ghost button-small" onClick={onWishlist}><Icon name={wished ? 'heartOff' : 'heart'} size={13} />{wished ? t('modal.unwish') : t('modal.wish')}</button>}
        </div>

        <div className="modal-economy">
          {owned
            ? <>
              <div><strong>{t('modal.recycleTitle')}</strong><small>{duplicates > 0 ? t('modal.recycleText', { count: duplicates }) : t('modal.recycleNone')}</small></div>
              <button className="button button-ghost button-small" disabled={duplicates < 1} onClick={onRecycle}><Icon name="recycle" size={13} />{t('modal.recycle')} <Currency kind="crowns" value={duplicates * RECYCLE_VALUE[rarity]} signed /></button>
            </>
            : <>
              <div><strong>{t('modal.craftTitle')}</strong><small>{t('modal.craftText', { balance: formatNumber(crowns) })}</small></div>
              <button className="button button-primary button-small" disabled={crowns < craftCost} onClick={onCraft}><Icon name="hammer" size={13} />{t('modal.craft')} <Currency kind="crowns" value={craftCost} /></button>
            </>}
        </div>

        {owned && <div className="modal-economy">
          <div><strong>{t('modal.giftTitle')}</strong><small>{duplicates > 0 ? t('modal.giftText') : t('modal.giftNone')}</small></div>
          <button className="button button-ghost button-small" disabled={duplicates < 1} onClick={() => giftOpen ? setGiftOpen(false) : openGift()}><Icon name="gift" size={13} />{t('modal.gift')}</button>
        </div>}
        {giftOpen && <div className="gift-picker">
          {friendsError ? <p className="muted-copy">{friendsError}</p>
            : !friends ? <p className="muted-copy">{t('common.loading')}</p>
              : !friends.length ? <p className="muted-copy">{t('modal.giftNoFriends')}</p>
                : friends.map((friend) => <button key={friend.id} className="user-row" disabled={busy} onClick={() => void sendGift(friend)}><Avatar name={friend.username} src={friend.avatar} size="sm" /><strong>{friend.username}</strong><span>{t('modal.giftSend')}</span></button>)}
        </div>}
      </div>
    </div>
  </div>;
}
