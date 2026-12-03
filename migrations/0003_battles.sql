-- Combats (additive) : historique des combats contre les bots ou l'équipe d'un autre joueur.
-- Les statistiques des cartes sont recopiées (team_json / opponent_team_json) pour que la
-- rediffusion reste fidèle même si la formule évolue.
CREATE TABLE IF NOT EXISTS `battles` (
  `id` TEXT NOT NULL PRIMARY KEY,
  `user_id` TEXT NOT NULL REFERENCES `user` (`id`) ON DELETE CASCADE,
  `opponent_kind` TEXT NOT NULL CHECK (`opponent_kind` IN ('easy', 'normal', 'hard', 'player')),
  `opponent_id` TEXT REFERENCES `user` (`id`) ON DELETE SET NULL,
  `opponent_name` TEXT,
  `result` TEXT NOT NULL CHECK (`result` IN ('win', 'loss', 'draw')),
  `team_json` TEXT NOT NULL,
  `opponent_team_json` TEXT NOT NULL,
  `log_json` TEXT NOT NULL,
  `reward_coins` INTEGER NOT NULL DEFAULT 0 CHECK (`reward_coins` >= 0),
  `reward_crowns` INTEGER NOT NULL DEFAULT 0 CHECK (`reward_crowns` >= 0),
  `created_at` TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS `battles_user_date_idx` ON `battles` (`user_id`, `created_at` DESC);
CREATE INDEX IF NOT EXISTS `battles_opponent_idx` ON `battles` (`opponent_id`);
