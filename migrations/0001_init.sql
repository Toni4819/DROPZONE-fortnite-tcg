-- DROPZONE + Better Auth (SQLite / Cloudflare D1)
-- Apply once to the D1 database before deploying the Pages Functions.

-- Better Auth core tables: email/password accounts and sessions.
CREATE TABLE IF NOT EXISTS `user` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `name` TEXT NOT NULL,
  `email` TEXT NOT NULL,
  `emailVerified` INTEGER NOT NULL DEFAULT 0,
  `image` TEXT,
  `createdAt` INTEGER NOT NULL,
  `updatedAt` INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS `user_email_unique` ON `user` (`email`);

CREATE TABLE IF NOT EXISTS `session` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `expiresAt` INTEGER NOT NULL,
  `token` TEXT NOT NULL,
  `createdAt` INTEGER NOT NULL,
  `updatedAt` INTEGER NOT NULL,
  `ipAddress` TEXT,
  `userAgent` TEXT,
  `userId` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS `session_token_unique` ON `session` (`token`);
CREATE INDEX IF NOT EXISTS `session_userId_idx` ON `session` (`userId`);

CREATE TABLE IF NOT EXISTS `account` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `accountId` TEXT NOT NULL,
  `providerId` TEXT NOT NULL,
  `userId` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `accessToken` TEXT,
  `refreshToken` TEXT,
  `idToken` TEXT,
  `accessTokenExpiresAt` INTEGER,
  `refreshTokenExpiresAt` INTEGER,
  `scope` TEXT,
  `password` TEXT,
  `createdAt` INTEGER NOT NULL,
  `updatedAt` INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS `account_userId_idx` ON `account` (`userId`);
CREATE UNIQUE INDEX IF NOT EXISTS `account_providerId_accountId_unique` ON `account` (`providerId`, `accountId`);

CREATE TABLE IF NOT EXISTS `verification` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `identifier` TEXT NOT NULL,
  `value` TEXT NOT NULL,
  `expiresAt` INTEGER NOT NULL,
  `createdAt` INTEGER,
  `updatedAt` INTEGER
);
CREATE INDEX IF NOT EXISTS `verification_identifier_idx` ON `verification` (`identifier`);

-- DROPZONE player data.
CREATE TABLE IF NOT EXISTS `player_profiles` (
  `user_id` TEXT NOT NULL PRIMARY KEY REFERENCES `user` (`id`) ON DELETE CASCADE,
  `display_name` TEXT NOT NULL,
  `avatar` TEXT NOT NULL DEFAULT '',
  `coins` INTEGER NOT NULL DEFAULT 1200 CHECK (`coins` >= 0),
  `boosters_opened` INTEGER NOT NULL DEFAULT 0 CHECK (`boosters_opened` >= 0),
  `last_daily_reward` TEXT,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS `player_inventory` (
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `cosmetic_id` TEXT NOT NULL,
  `count` INTEGER NOT NULL DEFAULT 1 CHECK (`count` >= 1),
  `first_obtained` TEXT NOT NULL,
  `last_obtained` TEXT NOT NULL,
  `favorite` INTEGER NOT NULL DEFAULT 0 CHECK (`favorite` IN (0, 1)),
  PRIMARY KEY (`user_id`, `cosmetic_id`)
);
CREATE INDEX IF NOT EXISTS `player_inventory_user_idx` ON `player_inventory` (`user_id`);

CREATE TABLE IF NOT EXISTS `booster_history` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `booster_id` TEXT NOT NULL,
  `opened_at` TEXT NOT NULL,
  `cards_json` TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS `booster_history_user_date_idx` ON `booster_history` (`user_id`, `opened_at` DESC);

CREATE TABLE IF NOT EXISTS `wallet_transactions` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `amount` INTEGER NOT NULL,
  `reason` TEXT NOT NULL,
  `created_at` TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS `wallet_transactions_user_date_idx` ON `wallet_transactions` (`user_id`, `created_at` DESC);
