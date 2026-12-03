// Messages d'erreur renvoyés au client, dans la langue demandée (en-tête Accept-Language).

const fr = {
  auth_required: 'Connexion requise.',
  invalid_request: 'Requête invalide.',
  server_error: 'Une erreur est survenue. Réessaie dans un instant.',
  load_failed: 'Impossible de charger ton profil.',
  catalogue_unavailable: 'Le catalogue est momentanément indisponible. Réessaie dans un instant.',
  booster_unknown: 'Ce booster n’existe pas.',
  insufficient_coins: 'Pas assez d’Éclats.',
  insufficient_crowns: 'Pas assez de Couronnes.',
  daily_already_claimed: 'Ta récompense du jour a déjà été récupérée.',
  income_not_ready: 'Ton ravitaillement n’est pas encore prêt.',
  card_not_owned: 'Cette carte ne figure pas dans ta collection.',
  card_unknown: 'Cette carte n’existe pas.',
  card_already_owned: 'Tu possèdes déjà cette carte.',
  no_duplicates: 'Tu n’as pas de doublon de cette carte.',
  invalid_username: 'Le pseudo doit contenir 3 à 16 caractères : lettres, chiffres ou _.',
  username_taken: 'Ce pseudo est déjà pris.',
  invalid_avatar: 'L’avatar doit être une URL HTTPS valide (500 caractères max).',
  wishlist_full: 'Ta wishlist est pleine (100 cartes max).',
  quest_unknown: 'Cette quête n’existe pas.',
  quest_not_available: 'Cette quête n’est pas disponible aujourd’hui.',
  quest_incomplete: 'Cette quête n’est pas encore terminée.',
  quest_already_claimed: 'Récompense déjà récupérée.',
  referral_invalid: 'Code de parrainage invalide.',
  user_not_found: 'Joueur introuvable.',
  friend_self: 'Tu ne peux pas t’ajouter toi-même.',
  friend_already: 'Vous êtes déjà amis.',
  friend_limit: 'Limite d’amis atteinte.',
  friend_request_missing: 'Aucune demande d’ami à accepter.',
  not_friends: 'Vous devez être amis pour échanger des cadeaux.',
  gift_limit: 'Limite de cadeaux atteinte pour aujourd’hui.',
  gift_duplicates_only: 'Seuls les doublons peuvent être offerts.',
  battle_team_invalid: 'Choisis 3 cartes différentes pour ton équipe.',
  battle_opponent_invalid: 'Adversaire invalide.',
  battle_self: 'Tu ne peux pas te défier toi-même.',
  battle_opponent_no_team: 'Ce joueur n’a pas encore 3 cartes pour combattre.',
};

export type MessageKey = keyof typeof fr;

const en: Record<MessageKey, string> = {
  auth_required: 'Sign-in required.',
  invalid_request: 'Invalid request.',
  server_error: 'Something went wrong. Please try again in a moment.',
  load_failed: 'Unable to load your profile.',
  catalogue_unavailable: 'The catalogue is temporarily unavailable. Please try again shortly.',
  booster_unknown: 'This booster does not exist.',
  insufficient_coins: 'Not enough Shards.',
  insufficient_crowns: 'Not enough Crowns.',
  daily_already_claimed: 'You have already claimed today’s reward.',
  income_not_ready: 'Your supply drop is not ready yet.',
  card_not_owned: 'This card is not in your collection.',
  card_unknown: 'This card does not exist.',
  card_already_owned: 'You already own this card.',
  no_duplicates: 'You have no duplicate of this card.',
  invalid_username: 'Usernames must be 3–16 characters: letters, digits or _.',
  username_taken: 'This username is already taken.',
  invalid_avatar: 'The avatar must be a valid HTTPS URL (500 characters max).',
  wishlist_full: 'Your wishlist is full (100 cards max).',
  quest_unknown: 'This quest does not exist.',
  quest_not_available: 'This quest is not available today.',
  quest_incomplete: 'This quest is not complete yet.',
  quest_already_claimed: 'Reward already claimed.',
  referral_invalid: 'Invalid referral code.',
  user_not_found: 'Player not found.',
  friend_self: 'You cannot add yourself.',
  friend_already: 'You are already friends.',
  friend_limit: 'Friend limit reached.',
  friend_request_missing: 'No friend request to accept.',
  not_friends: 'You must be friends to exchange gifts.',
  gift_limit: 'Daily gift limit reached.',
  gift_duplicates_only: 'Only duplicates can be gifted.',
  battle_team_invalid: 'Pick 3 different cards for your team.',
  battle_opponent_invalid: 'Invalid opponent.',
  battle_self: 'You cannot challenge yourself.',
  battle_opponent_no_team: 'This player does not have 3 cards to fight with yet.',
};

export type Lang = 'fr' | 'en';

export function requestLanguage(request: Request): Lang {
  return (request.headers.get('Accept-Language') || '').toLowerCase().startsWith('en') ? 'en' : 'fr';
}

export function message(lang: Lang, key: MessageKey): string {
  return (lang === 'en' ? en : fr)[key];
}
