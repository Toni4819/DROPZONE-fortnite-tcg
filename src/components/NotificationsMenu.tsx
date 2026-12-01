import { useState } from 'react';
import type { Cosmetic, PlayerNotification } from '../types';
import { notificationText } from '../data/notifications';
import { useI18n } from '../i18n';

interface Props {
  notifications: PlayerNotification[];
  cosmeticsById: Map<string, Cosmetic>;
  onOpen: () => void;
  onCosmetic: (cosmetic: Cosmetic) => void;
  onUser: (userId: string) => void;
}

const ICONS: Record<PlayerNotification['kind'], string> = {
  wishlist_hit: '♥', gift_received: '🎁', friend_request: '＋', friend_accepted: '✓', referral_reward: '♛',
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
    <button type="button" className="notif-button" onClick={toggle} aria-label={t('notif.title')} aria-expanded={open}>🔔{unread > 0 && <i>{unread > 9 ? '9+' : unread}</i>}</button>
    {open && <>
      <div className="notif-overlay" onClick={() => setOpen(false)} />
      <div className="notif-panel" role="menu">
        <div className="notif-head"><strong>{t('notif.title')}</strong><button type="button" onClick={() => setOpen(false)} aria-label={t('common.close')}>×</button></div>
        {notifications.length ? notifications.map((item) => {
          const cosmetic = item.cosmeticId ? cosmeticsById.get(item.cosmeticId) : undefined;
          const clickable = Boolean(cosmetic || (item.actorId && item.kind !== 'wishlist_hit'));
          return <button type="button" key={item.id} className={`notif-item ${item.read ? '' : 'unread'}`} disabled={!clickable} onClick={() => {
            setOpen(false);
            if (cosmetic) onCosmetic(cosmetic);
            else if (item.actorId) onUser(item.actorId);
          }}>
            <span className="notif-icon">{ICONS[item.kind] ?? '•'}</span>
            <span><strong>{notificationText(t, item, cosmetic?.name || item.cosmeticId || '')}</strong><small>{formatDate(item.createdAt, true)}</small></span>
          </button>;
        }) : <p className="muted-copy">{t('notif.empty')}</p>}
      </div>
    </>}
  </div>;
}
