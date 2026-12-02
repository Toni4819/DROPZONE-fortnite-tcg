import { useState } from 'react';
import type { Cosmetic, IconName, PlayerNotification } from '../types';
import { notificationText } from '../data/notifications';
import { useI18n } from '../i18n';
import Icon from './Icon';

interface Props {
  notifications: PlayerNotification[];
  cosmeticsById: Map<string, Cosmetic>;
  onOpen: () => void;
  onCosmetic: (cosmetic: Cosmetic) => void;
  onUser: (userId: string) => void;
}

const ICONS: Record<PlayerNotification['kind'], IconName> = {
  wishlist_hit: 'heart', gift_received: 'gift', friend_request: 'userPlus', friend_accepted: 'userCheck', referral_reward: 'crowns',
};

export default function NotificationsMenu({ notifications, cosmeticsById, onOpen, onCosmetic, onUser }: Props) {
  const { t, formatDate } = useI18n();
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((item) => !item.read).length;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread) onOpen();
  }

  return <div className="notif-wrap">
    <button type="button" className="notif-button" onClick={toggle} aria-label={t('notif.title')} aria-expanded={open}><Icon name="bell" size={16} />{unread > 0 && <i>{unread > 9 ? '9+' : unread}</i>}</button>
    {open && <>
      <div className="notif-overlay" onClick={() => setOpen(false)} />
      <div className="notif-panel" role="menu">
        <div className="notif-head"><strong>{t('notif.title')}</strong><button type="button" onClick={() => setOpen(false)} aria-label={t('common.close')}><Icon name="close" size={16} /></button></div>
        {notifications.length ? notifications.map((item) => {
          const cosmetic = item.cosmeticId ? cosmeticsById.get(item.cosmeticId) : undefined;
          const clickable = Boolean(cosmetic || (item.actorId && item.kind !== 'wishlist_hit'));
          return <button type="button" key={item.id} className={`notif-item ${item.read ? '' : 'unread'}`} disabled={!clickable} onClick={() => {
            setOpen(false);
            if (cosmetic) onCosmetic(cosmetic);
            else if (item.actorId) onUser(item.actorId);
          }}>
            <span className="notif-icon"><Icon name={ICONS[item.kind] ?? 'bell'} size={13} /></span>
            <span><strong>{notificationText(t, item, cosmetic?.name || item.cosmeticId || '')}</strong><small>{formatDate(item.createdAt, true)}</small></span>
          </button>;
        }) : <p className="muted-copy">{t('notif.empty')}</p>}
      </div>
    </>}
  </div>;
}
