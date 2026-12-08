/* ==========================================================================
   config.js - game settings shared by the whole backend.
   Secrets (JWT secret, database URL, SMTP password) are NOT here: they are
   read from the .env file through process.env where they are needed.
   ========================================================================== */

const ROOM_IDS = ["room1", "room2", "room3"];

const ROOM_NAMES = {
  room1: "The Abandoned Laboratory",
  room2: "The Forgotten Mansion",
  room3: "The Hacker's Vault",
};

const PAR_TIME = { room1: 900, room2: 1200, room3: 1500 }; // seconds, used only for scoring
const TOTAL_PUZZLES = 7; // 3 + 3 knowledge questions + 1 final keypad
const ROLES = { USER: "user", ADMIN: "admin" };
const TOPICS = ["science", "history", "technology", "geography", "sports", "entertainment", "animals", "general"];

/* Score-based unlocking: UNLOCK_MIN_SCORE[room] is the score (0-100) a player
   must reach IN THAT ROOM to unlock the NEXT room. Room 3 is the last room,
   so it has no threshold. The values can be changed from .env. */
function readScore(envName, fallback) {
  const raw = process.env[envName];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), 0), 100); // keep it between 0 and 100
}

const UNLOCK_MIN_SCORE = {
  room1: readScore("ROOM1_MIN_SCORE_TO_UNLOCK_ROOM2", 40),
  room2: readScore("ROOM2_MIN_SCORE_TO_UNLOCK_ROOM3", 50),
  room3: 0,
};

const SCORECARD_MAX_EMAILS_PER_GAME = 10;

module.exports = {
  ROOM_IDS,
  ROOM_NAMES,
  PAR_TIME,
  TOTAL_PUZZLES,
  ROLES,
  TOPICS,
  UNLOCK_MIN_SCORE,
  SCORECARD_MAX_EMAILS_PER_GAME,
};
