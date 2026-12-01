-- 0002 : deux monnaies, séries, quêtes, wishlist, notifications, amis, cadeaux, parrainage.
--
-- ⚠️ Migration DESTRUCTIVE pour les tables joueur : écrite alors que les bases Preview et
-- Production étaient vides, avec l'accord explicite du propriétaire (2026-12-01).
-- Les tables Better Auth (user, session, account, verification) ne sont pas touchées.
-- Les identifiants des nouveaux comptes sont des UUID (option Better Auth `generateId: "uuid"`).

DROP TABLE IF EXISTS `wallet_transactions`;
DROP TABLE IF EXISTS `booster_history`;
DROP TABLE IF EXISTS `player_inventory`;
DROP TABLE IF EXISTS `player_profiles`;

CREATE TABLE `player_profiles` (
  `user_id` TEXT NOT NULL PRIMARY KEY REFERENCES `user` (`id`) ON DELETE CASCADE,
  -- Pseudo unique, insensible à la casse, modifiable (le compte reste identifié par son UUID).
  `username` TEXT NOT NULL COLLATE NOCASE UNIQUE,
  `avatar` TEXT NOT NULL DEFAULT '',
  `coins` INTEGER NOT NULL DEFAULT 1200 CHECK (`coins` >= 0),
  `crowns` INTEGER NOT NULL DEFAULT 0 CHECK (`crowns` >= 0),
  `boosters_opened` INTEGER NOT NULL DEFAULT 0 CHECK (`boosters_opened` >= 0),
  `last_daily_reward` TEXT,
  `streak` INTEGER NOT NULL DEFAULT 0 CHECK (`streak` >= 0),
  `best_streak` INTEGER NOT NULL DEFAULT 0 CHECK (`best_streak` >= 0),
  `referral_code` TEXT NOT NULL UNIQUE,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL
);

CREATE TABLE `player_inventory` (
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `cosmetic_id` TEXT NOT NULL,
  `count` INTEGER NOT NULL DEFAULT 1 CHECK (`count` >= 1),
  `first_obtained` TEXT NOT NULL,
  `last_obtained` TEXT NOT NULL,
  `favorite` INTEGER NOT NULL DEFAULT 0 CHECK (`favorite` IN (0, 1)),
  PRIMARY KEY (`user_id`, `cosmetic_id`)
);
CREATE INDEX `player_inventory_user_first_idx` ON `player_inventory` (`user_id`, `first_obtained`);

CREATE TABLE `booster_history` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `booster_id` TEXT NOT NULL,
  `opened_at` TEXT NOT NULL,
  `cards_json` TEXT NOT NULL
);
CREATE INDEX `booster_history_user_date_idx` ON `booster_history` (`user_id`, `opened_at` DESC);

CREATE TABLE `wallet_transactions` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `currency` TEXT NOT NULL CHECK (`currency` IN ('coins', 'crowns')),
  `amount` INTEGER NOT NULL,
  -- daily_reward, booster:<id>, quest:<id>, referral, recycle:<cosmetic>, craft:<cosmetic>
  `reason` TEXT NOT NULL,
  `created_at` TEXT NOT NULL
);
CREATE INDEX `wallet_transactions_user_date_idx` ON `wallet_transactions` (`user_id`, `created_at` DESC);

CREATE TABLE `wishlist` (
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `cosmetic_id` TEXT NOT NULL,
  `added_at` TEXT NOT NULL,
  PRIMARY KEY (`user_id`, `cosmetic_id`)
);

CREATE TABLE `notifications` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  -- wishlist_hit, gift_received, friend_request, friend_accepted, referral_reward
  `kind` TEXT NOT NULL,
  `actor_id` TEXT REFERENCES `user` (`id`) ON DELETE SET NULL,
  `cosmetic_id` TEXT,
  `amount` INTEGER,
  `created_at` TEXT NOT NULL,
  `read_at` TEXT
);
CREATE INDEX `notifications_user_date_idx` ON `notifications` (`user_id`, `created_at` DESC);

-- Une ligne par quête réclamée. period = date UTC (quêtes du jour) ou 'once'.
CREATE TABLE `quest_claims` (
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `quest_id` TEXT NOT NULL,
  `period` TEXT NOT NULL,
  `claimed_at` TEXT NOT NULL,
  PRIMARY KEY (`user_id`, `quest_id`, `period`)
);

-- Un filleul n'a qu'un parrain, et la récompense n'est versée qu'une fois (reward_id).
CREATE TABLE `referrals` (
  `referee_id` TEXT NOT NULL PRIMARY KEY REFERENCES `user` (`id`) ON DELETE CASCADE,
  `referrer_id` TEXT REFERENCES `user` (`id`) ON DELETE SET NULL,
  `created_at` TEXT NOT NULL,
  `rewarded_at` TEXT,
  `reward_id` TEXT UNIQUE
);
CREATE INDEX `referrals_referrer_idx` ON `referrals` (`referrer_id`);

CREATE TABLE `friend_requests` (
  `from_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `to_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`from_id`, `to_id`)
);
CREATE INDEX `friend_requests_to_idx` ON `friend_requests` (`to_id`);

-- Amitié stockée dans les deux sens.
CREATE TABLE `friendships` (
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `friend_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `since` TEXT NOT NULL,
  PRIMARY KEY (`user_id`, `friend_id`)
);

CREATE TABLE `gifts` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `from_user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `to_user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `cosmetic_id` TEXT NOT NULL,
  `created_at` TEXT NOT NULL
);
CREATE INDEX `gifts_from_date_idx` ON `gifts` (`from_user_id`, `created_at`);
