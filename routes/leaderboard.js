/* ==========================================================================
   routes/leaderboard.js - ranking of all players.   Mounted at /api/leaderboard
   ========================================================================== */

const router = require("express").Router();
const { LeaderboardEntry } = require("../models");
const { ROOM_IDS } = require("../config");
const { catchErrors, protect } = require("../middleware");

/* ---------------------------------- ROUTES ---------------------------------- */

router.get("/", protect, catchErrors(getLeaderboard));

/* --------------------------------- HANDLERS --------------------------------- */

// GET /api/leaderboard?sortBy=score|time|accuracy|rooms&roomId=all|room1|room2|room3
async function getLeaderboard(req, res) {
  // Only accept known values; anything else falls back to the default.
  const sortBy = ["score", "time", "accuracy", "rooms"].includes(req.query.sortBy) ? req.query.sortBy : "score";
  const roomId = ROOM_IDS.includes(req.query.roomId) ? req.query.roomId : "all";
  const me = req.user._id.toString();

  const filter = sortBy === "rooms" || roomId === "all" ? {} : { room: roomId };
  const entries = await LeaderboardEntry.find(filter).populate("user", "name");
  const validEntries = entries.filter((e) => e.user); // skip players that were deleted

  const youHaveRuns = (await LeaderboardEntry.countDocuments({ user: req.user._id })) > 0;
  let rows;

  if (sortBy === "rooms") {
    // One row per player: how many different rooms they cleared + their best score.
    const byUser = {};
    for (const e of validEntries) {
      const id = e.user._id.toString();
      if (!byUser[id]) byUser[id] = { userId: id, playerName: e.user.name, bestScore: 0, rooms: new Set() };
      byUser[id].rooms.add(e.room);
      byUser[id].bestScore = Math.max(byUser[id].bestScore, e.score);
    }
    rows = Object.values(byUser)
      .map((u) => ({
        userId: u.userId,
        playerName: u.playerName,
        roomsCompleted: u.rooms.size,
        score: u.bestScore,
      }))
      .sort((a, b) => b.roomsCompleted - a.roomsCompleted || b.score - a.score);
  } else {
    // One row per (player, room) result.
    rows = validEntries
      .map((e) => ({
        userId: e.user._id.toString(),
        playerName: e.user.name,
        room: e.room,
        roomName: e.roomName,
        topic: e.topic,
        time: e.time,
        accuracy: e.accuracy,
        hints: e.hints,
        score: e.score,
        difficulty: e.difficulty,
      }))
      .sort((a, b) => {
        if (sortBy === "time") return a.time - b.time; // fastest first
        if (sortBy === "accuracy") return b.accuracy - a.accuracy;
        return b.score - a.score;
      });
  }

  rows = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const mine = rows.find((r) => r.userId === me);

  res.json({
    rows: rows.slice(0, 100),
    yourRank: mine ? mine.rank : null,
    youHaveRuns,
  });
}

module.exports = router;
