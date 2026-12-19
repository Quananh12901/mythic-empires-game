CREATE TABLE IF NOT EXISTS pvp_players (
  user TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 1000,
  formation TEXT,
  raid INTEGER NOT NULL DEFAULT 0,
  raid_lock_until INTEGER NOT NULL DEFAULT 0,
  shield_until INTEGER NOT NULL DEFAULT 0,
  hero_level INTEGER NOT NULL DEFAULT 1,
  castle_level INTEGER NOT NULL DEFAULT 1,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS pvp_players_rating ON pvp_players (rating);
CREATE TABLE IF NOT EXISTS pvp_matches (
  id TEXT PRIMARY KEY,
  attacker TEXT NOT NULL,
  attacker_name TEXT NOT NULL,
  defender TEXT NOT NULL,
  defender_name TEXT NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  gain INTEGER NOT NULL,
  loss INTEGER NOT NULL,
  reward TEXT NOT NULL,
  loot TEXT NOT NULL,
  atk_settled INTEGER NOT NULL DEFAULT 0,
  def_settled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS pvp_matches_attacker ON pvp_matches (attacker, created_at);
CREATE INDEX IF NOT EXISTS pvp_matches_defender ON pvp_matches (defender, created_at);
