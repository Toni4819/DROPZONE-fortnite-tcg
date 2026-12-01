import type { PlayerNotification } from '../types';
import type { Translate } from '../i18n';

export function notificationText(t: Translate, item: PlayerNotification, cosmeticName: string): string {
  const name = item.actorName || t('notif.someone');
  switch (item.kind) {
    case 'wishlist_hit': return t('notif.wishlist', { card: cosmeticName });
    case 'gift_received': return t('notif.gift', { name, card: cosmeticName });
    case 'friend_request': return t('notif.friendRequest', { name });
    case 'friend_accepted': return t('notif.friendAccepted', { name });
    case 'referral_reward': return t('notif.referral', { name, amount: item.amount ?? 0 });
    default: return '';
  }
}
