/* ==========================================================================
   routes/game.js - the game itself.   Mounted at /api/game

   Words used in this file:
     - Game        = one full play-through of room 1 -> room 3 (kept forever as history)
     - GameSession = one attempt at ONE room (holds that room's story + secret code)
     - Run         = a finished room attempt (the history list)

   Sections:  ROUTES  ->  HELPERS (scoring, story picking, games)  ->  HANDLERS
   Uses: MongoDB models, score unlocking (config.js), e-mail (email.js)
   ========================================================================== */

const crypto = require("crypto");
const router = require("express").Router();
const { body, param } = require("express-validator");
const { Progress, GameSession, Game, Run, LeaderboardEntry, Story } = require("../models");
const {
  ROOM_IDS,
  ROOM_NAMES,
  PAR_TIME,
  TOTAL_PUZZLES,
  TOPICS,
  UNLOCK_MIN_SCORE,
  SCORECARD_MAX_EMAILS_PER_GAME,
} = require("../config");
const { catchErrors, protect, validate, scorecardLimiter } = require("../middleware");
const { getTransporter, fromAddress, buildScorecard } = require("../email");

router.use(protect); // every route below needs a logged-in user

/* ---------------------------------- ROUTES ---------------------------------- */

router.get("/progress", catchErrors(getProgress));

// Rooms and sessions
router.post(
  "/sessions",
  body("roomId").isIn(ROOM_IDS).withMessage("Unknown room."),
  validate,
  catchErrors(startSession)
);
router.put("/sessions/:id/state", param("id").isMongoId(), validate, catchErrors(saveState));
router.post("/sessions/:id/complete", param("id").isMongoId(), validate, catchErrors(completeSession));

// Games: list, start, open, finish, e-mail the scorecard
router.get("/games", catchErrors(listGames));
router.post(
  "/games",
  body("endActive").optional().isBoolean().withMessage("endActive must be true or false."),
  validate,
  catchErrors(createNewGame)
);
router.get("/games/:id", param("id").isMongoId(), validate, catchErrors(getGame));
router.post("/games/:id/finish", param("id").isMongoId(), validate, catchErrors(finishGame));
router.post(
  "/games/:id/scorecard/email",
  scorecardLimiter,
  param("id").isMongoId(),
  body("email")
    .isString().withMessage("Enter a valid email address.")
    .bail()
    .trim()
    .isLength({ max: 254 }).withMessage("Email address is too long.")
    .isEmail().withMessage("Enter a valid email address."),
  validate,
  catchErrors(emailScorecard)
);

// History
router.delete("/history/:id", param("id").isMongoId(), validate, catchErrors(deleteRun));

/* ======================================================================
   HELPERS 1: scoring
   The server (not the browser) calculates the score, so it cannot be faked.
   ====================================================================== */

// Returns a score from 0 to 100 from accuracy, time and hints.
function computePerformanceScore({ accuracy, timeSeconds, parTime, hintsUsed, totalPuzzles }) {
  const accuracyScore = accuracy; // 0-100
  const timeRatio = Math.min(parTime / Math.max(timeSeconds, 1), 1.5);
  const timeScore = Math.min(timeRatio * 100, 100);
  const hintPenalty = Math.min((hintsUsed / Math.max(totalPuzzles, 1)) * 30, 30);
  const raw = accuracyScore * 0.5 + timeScore * 0.3 - hintPenalty + 20 * 0.2;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function levelFromScore(score) {
  if (score >= 75) return "Advanced";
  if (score >= 40) return "Intermediate";
  return "Beginner";
}

/* ======================================================================
   HELPERS 2: dynamic stories
   ====================================================================== */

/* Picks a story the player has NOT seen yet. When every active story has been
   seen, the list starts again (but the most recent story is left out so the same
   story never comes twice in a row). Stories already used in the CURRENT game
   (excludeIds) are avoided too, as long as another story is available. */
async function pickFreshStory(progress, excludeIds = []) {
  const activeStories = await Story.find({ active: true });
  if (!activeStories.length) {
    const err = new Error("No stories available. Run `npm run seed` first.");
    err.status = 503;
    throw err;
  }

  const seen = new Set(progress.seenStories.map((id) => id.toString()));
  let candidates = activeStories.filter((s) => !seen.has(s._id.toString()));

  if (!candidates.length) {
    // The player has seen everything: start a new cycle.
    const last = progress.seenStories[progress.seenStories.length - 1];
    progress.seenStories = last ? [last] : [];
    candidates = activeStories.filter((s) => !last || s._id.toString() !== last.toString());
    if (!candidates.length) candidates = activeStories; // only one story exists
  }

  const usedInThisGame = new Set(excludeIds.map((id) => id.toString()));
  const notUsedYet = candidates.filter((s) => !usedInThisGame.has(s._id.toString()));
  if (notUsedYet.length) candidates = notUsedYet;

  const story = candidates[crypto.randomInt(candidates.length)];
  progress.seenStories.push(story._id);
  return story;
}

// Three random digits (0-9) - the secret code, new for every session.
function generateFragments() {
  return Array.from({ length: 3 }, () => String(crypto.randomInt(10)));
}

/* ======================================================================
   HELPERS 3: progress, games and the shape of the JSON we send
   ====================================================================== */

async function getOrCreateProgress(userId) {
  let progress = await Progress.findOne({ user: userId });
  if (!progress) progress = await Progress.create({ user: userId });
  return progress;
}

function findActiveGame(userId) {
  return Game.findOne({ user: userId, status: "active" }).sort({ createdAt: -1 });
}

/* Creates a game. If two requests arrive at the same time, the unique
   "one active game per user" index rejects the second one and we simply
   return the game that won. */
async function createGame(userId) {
  try {
    return await Game.create({ user: userId });
  } catch (err) {
    if (err.code === 11000) {
      const existing = await findActiveGame(userId);
      if (existing) return existing;
    }
    throw err;
  }
}

// Ends a game early. It stays in the history with whatever was scored.
async function endGame(game) {
  game.status = "ended";
  game.completedAt = new Date();
  await game.save();
  await GameSession.updateMany({ game: game._id, status: "active" }, { status: "abandoned", state: null });
}

// The score needed in the PREVIOUS room to open this room (null for room 1).
function scoreNeededToOpen(roomId) {
  const i = ROOM_IDS.indexOf(roomId);
  return i > 0 ? UNLOCK_MIN_SCORE[ROOM_IDS[i - 1]] : null;
}

function lockedMessage(roomId) {
  const i = ROOM_IDS.indexOf(roomId);
  if (i <= 0) return "That room is still locked.";
  const previousRoom = ROOM_IDS[i - 1];
  return `${ROOM_NAMES[roomId]} is locked. Score at least ${UNLOCK_MIN_SCORE[previousRoom]} in ${ROOM_NAMES[previousRoom]} to unlock it.`;
}

// Game document -> JSON for the browser
function gameToClient(game) {
  const lastRoomId = ROOM_IDS[ROOM_IDS.length - 1];
  const rooms = {};
  ROOM_IDS.forEach((id) => {
    const r = game.rooms[id];
    rooms[id] = {
      name: ROOM_NAMES[id],
      unlocked: !!r.unlocked,
      passed: !!r.passed,
      attempts: r.attempts || 0,
      score: r.score,
      timeSeconds: r.timeSeconds,
      accuracy: r.accuracy,
      hintsUsed: r.hintsUsed || 0,
      incorrectAttempts: r.incorrectAttempts || 0,
      storyTitle: r.storyTitle,
      topic: r.topic,
      completedAt: r.completedAt,
      minScoreToUnlockNext: id === lastRoomId ? null : UNLOCK_MIN_SCORE[id],
    };
  });
  return {
    id: game._id.toString(),
    status: game.status,
    completionStatus: game.completionStatus,
    startedAt: game.startedAt,
    completedAt: game.completedAt,
    totalScore: game.totalScore,
    totalTimeSeconds: game.totalTimeSeconds,
    totalHints: game.totalHints,
    roomsCleared: game.roomsCleared,
    totalRooms: ROOM_IDS.length,
    emailsSent: game.scorecardEmails ? game.scorecardEmails.length : 0,
    rooms,
  };
}

// Story document -> JSON for the browser (only the fields the game needs)
function storyToClient(story) {
  return {
    id: story._id.toString(),
    title: story.title,
    tagline: story.tagline,
    intro: story.intro,
    objective: story.objective,
    calibrateLine: story.calibrateLine,
    lock1Line: story.lock1Line,
    chamberLine: story.chamberLine,
    lock2Line: story.lock2Line,
    revelationLine: story.revelationLine,
    revelationLede: story.revelationLede,
    escapeLine: story.escapeLine,
  };
}

// Run document -> JSON for the browser
function runToClient(r) {
  return {
    id: r._id.toString(),
    roomId: r.roomId,
    roomName: r.roomName,
    storyTitle: r.storyTitle,
    topic: r.topic,
    date: r.createdAt,
    timeSeconds: r.timeSeconds,
    accuracy: r.accuracy,
    hintsUsed: r.hintsUsed,
    correctAnswers: r.correctAnswers,
    incorrectAttempts: r.incorrectAttempts,
    score: r.score,
  };
}

/* ======================================================================
   HANDLERS: progress and room sessions
   ====================================================================== */

// GET /api/game/progress
// Returns lifetime stats, the 20 latest runs, which rooms have a session in progress,
// and the player's current game. Which rooms are unlocked comes from the CURRENT game.
async function getProgress(req, res) {
  const progress = await getOrCreateProgress(req.user._id);
  const game = await findActiveGame(req.user._id);
  const [runs, activeSessions] = await Promise.all([
    Run.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(20),
    game ? GameSession.find({ user: req.user._id, game: game._id, status: "active" }).select("roomId") : [],
  ]);

  const activeRooms = {};
  activeSessions.forEach((s) => (activeRooms[s.roomId] = true));

  const rooms = {};
  ROOM_IDS.forEach((id) => {
    const lifetime = progress.rooms[id];
    const roomInGame = game ? game.rooms[id] : null;
    rooms[id] = {
      completions: lifetime.completions,
      bestTime: lifetime.bestTime,
      unlocked: roomInGame ? !!roomInGame.unlocked : id === ROOM_IDS[0],
      passed: roomInGame ? !!roomInGame.passed : false,
      bestScore: roomInGame ? roomInGame.score : null,
      minScoreToUnlock: scoreNeededToOpen(id),
    };
  });

  res.json({
    stats: progress.stats,
    rooms,
    history: runs.map(runToClient),
    activeRooms,
    game: game ? gameToClient(game) : null,
  });
}

// POST /api/game/sessions  { roomId }
// Resumes the player's unfinished session for that room, or creates a NEW one with a
// story they have not seen yet. A locked room is refused here (never only in the browser).
// Starting room 1 when no game is active automatically starts a new game.
async function startSession(req, res) {
  const { roomId } = req.body;
  const progress = await getOrCreateProgress(req.user._id);

  let game = await findActiveGame(req.user._id);
  if (!game) {
    if (roomId !== ROOM_IDS[0]) return res.status(403).json({ message: lockedMessage(roomId) });
    game = await createGame(req.user._id);
  }
  if (!game.rooms[roomId] || !game.rooms[roomId].unlocked) {
    return res.status(403).json({ message: lockedMessage(roomId) });
  }

  let session = await GameSession.findOne({ user: req.user._id, game: game._id, roomId, status: "active" })
    .sort({ createdAt: -1 })
    .populate("story");
  let resumed = true;

  // An admin deleted the story of this session: close it and start a new one.
  if (session && !session.story) {
    session.status = "abandoned";
    session.state = null;
    await session.save();
    session = null;
  }

  if (!session) {
    resumed = false;
    const sessionsOfThisGame = await GameSession.find({ game: game._id }).select("story");
    const story = await pickFreshStory(progress, sessionsOfThisGame.map((s) => s.story));
    await progress.save(); // remember that this story has been seen
    try {
      session = await GameSession.create({
        user: req.user._id,
        game: game._id,
        roomId,
        story: story._id,
        fragments: generateFragments(),
      });
      session.story = story;
    } catch (err) {
      if (err.code !== 11000) throw err;
      // Another request created the session first -> use that one.
      session = await GameSession.findOne({ user: req.user._id, game: game._id, roomId, status: "active" }).populate("story");
      resumed = true;
      if (!session) throw err;
    }
  }

  res.status(resumed ? 200 : 201).json({
    sessionId: session._id.toString(),
    gameId: game._id.toString(),
    roomId,
    resumed,
    startedAt: session.startedAt.getTime(),
    fragments: session.fragments,
    state: session.state,
    story: storyToClient(session.story),
  });
}

// PUT /api/game/sessions/:id/state  { state } - autosave of the game in progress
async function saveState(req, res) {
  const { state } = req.body;
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    return res.status(400).json({ message: "Invalid state." });
  }
  if (JSON.stringify(state).length > 100 * 1024) {
    return res.status(413).json({ message: "State too large." });
  }
  const session = await GameSession.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, status: "active" },
    { state },
    { new: true }
  );
  if (!session) return res.status(404).json({ message: "Active session not found." });
  res.json({ ok: true });
}

// POST /api/game/sessions/:id/complete  { puzzles, topic }
// The SERVER measures the time, calculates accuracy and score, saves the result in the game
// and unlocks the next room ONLY if the score reaches the minimum for this room.
async function completeSession(req, res) {
  const session = await GameSession.findOne({
    _id: req.params.id,
    user: req.user._id,
    status: "active",
  }).populate("story");
  if (!session) return res.status(404).json({ message: "Active session not found." });

  const game = session.game ? await Game.findOne({ _id: session.game, user: req.user._id }) : null;
  if (!game || game.status !== "active") {
    return res.status(409).json({ message: "This game is no longer active. Start a new game from Room 1." });
  }

  // ---- 1. check what the browser sent (never trust it blindly) ----
  const { puzzles, topic } = req.body;
  if (!Array.isArray(puzzles) || puzzles.length !== TOTAL_PUZZLES) {
    return res.status(400).json({ message: "Invalid puzzle results." });
  }
  const cleanPuzzles = puzzles.map((p) => ({
    attempts: Math.min(Math.max(parseInt(p.attempts, 10) || 0, 0), 500),
    incorrectAttempts: Math.min(Math.max(parseInt(p.incorrectAttempts, 10) || 0, 0), 500),
    hintUsed: !!p.hintUsed,
    solved: !!p.solved,
  }));
  if (!cleanPuzzles.every((p) => p.solved)) {
    return res.status(400).json({ message: "The room is not finished yet." });
  }

  // ---- 2. claim the session: a double click or two tabs can only complete it once ----
  const claimed = await GameSession.updateOne(
    { _id: session._id, status: "active" },
    { status: "completed", completedAt: new Date(), state: null }
  );
  if (claimed.modifiedCount !== 1) {
    return res.status(409).json({ message: "This room was already completed." });
  }

  // ---- 3. calculate the result ----
  const roomId = session.roomId;
  const timeSeconds = Math.max(1, Math.round((Date.now() - session.startedAt.getTime()) / 1000));
  const correctAnswers = cleanPuzzles.filter((p) => p.solved).length;
  const totalAttempts = cleanPuzzles.reduce((sum, p) => sum + p.attempts, 0);
  const incorrectAttempts = cleanPuzzles.reduce((sum, p) => sum + p.incorrectAttempts, 0);
  const hintsUsed = cleanPuzzles.filter((p) => p.hintUsed).length;
  const accuracy = totalAttempts > 0 ? Math.round((correctAnswers / totalAttempts) * 100) : 100;
  const safeTopic = TOPICS.includes(topic) ? topic : null;

  const score = computePerformanceScore({
    accuracy,
    timeSeconds,
    parTime: PAR_TIME[roomId] || 900,
    hintsUsed,
    totalPuzzles: TOTAL_PUZZLES,
  });

  // ---- 4. update the player's lifetime stats ----
  const progress = await getOrCreateProgress(req.user._id);
  const room = progress.rooms[roomId];
  room.completions += 1;
  if (room.bestTime === null || timeSeconds < room.bestTime) room.bestTime = timeSeconds;

  const stats = progress.stats;
  stats.roomsCompleted += 1;
  stats.hintsUsed += hintsUsed;
  stats.bestTime = stats.bestTime === null ? timeSeconds : Math.min(stats.bestTime, timeSeconds);
  const n = stats.roomsCompleted;
  stats.totalAccuracy = Math.round((stats.totalAccuracy * (n - 1) + accuracy) / n); // running averages
  stats.performanceScore = Math.round((stats.performanceScore * (n - 1) + score) / n);
  stats.performanceLevel = levelFromScore(stats.performanceScore);
  progress.markModified("rooms");
  await progress.save();

  // ---- 5. save the result in the game and unlock the next room if the score is high enough ----
  const roomResult = game.rooms[roomId];
  roomResult.attempts += 1;
  if (roomResult.score === null || score > roomResult.score) {
    // the best attempt of this game is the one that counts
    roomResult.score = score;
    roomResult.timeSeconds = timeSeconds;
    roomResult.accuracy = accuracy;
    roomResult.hintsUsed = hintsUsed;
    roomResult.incorrectAttempts = incorrectAttempts;
    roomResult.storyTitle = session.story ? session.story.title : null;
    roomResult.topic = safeTopic;
    roomResult.completedAt = new Date();
  }
  const requiredScore = UNLOCK_MIN_SCORE[roomId];
  roomResult.passed = roomResult.score >= requiredScore;

  const nextId = ROOM_IDS[ROOM_IDS.indexOf(roomId) + 1];
  let unlockedRoom = null;
  if (nextId && roomResult.passed && !game.rooms[nextId].unlocked) {
    game.rooms[nextId].unlocked = true;
    game.rooms[nextId].unlockedAt = new Date();
    unlockedRoom = nextId;
  }
  if (!nextId) {
    // the last room is finished -> the whole game is complete
    game.status = "completed";
    game.completedAt = new Date();
  }
  game.recalculate();
  game.markModified("rooms");
  await game.save();

  // ---- 6. history (Run) and leaderboard (best score per player and room) ----
  await Run.create({
    user: req.user._id,
    session: session._id,
    game: game._id,
    roomId,
    roomName: ROOM_NAMES[roomId],
    storyTitle: session.story ? session.story.title : null,
    topic: safeTopic,
    timeSeconds,
    accuracy,
    hintsUsed,
    correctAnswers,
    incorrectAttempts,
    score,
  });

  const entry = {
    roomName: ROOM_NAMES[roomId],
    topic: safeTopic,
    time: timeSeconds,
    accuracy,
    hints: hintsUsed,
    score,
    difficulty: stats.performanceLevel,
  };
  const existingEntry = await LeaderboardEntry.findOne({ user: req.user._id, room: roomId });
  if (!existingEntry) {
    await LeaderboardEntry.create({ user: req.user._id, room: roomId, ...entry });
  } else if (score > existingEntry.score) {
    Object.assign(existingEntry, entry);
    await existingEntry.save();
  }

  // ---- 7. answer ----
  res.json({
    timeSeconds,
    accuracy,
    hintsUsed,
    correctAnswers,
    incorrectAttempts,
    score,
    level: stats.performanceLevel,
    unlockedRoom,
    // information for the results screen
    passed: roomResult.passed,
    requiredScore: nextId ? requiredScore : null,
    nextRoom: nextId || null,
    bestRoomScore: roomResult.score,
    gameId: game._id.toString(),
    gameCompleted: game.status === "completed",
  });
}

// DELETE /api/game/history/:id - removes one history row (only the player's own)
async function deleteRun(req, res) {
  const run = await Run.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!run) return res.status(404).json({ message: "History entry not found." });
  res.json({ ok: true });
}

/* ======================================================================
   HANDLERS: games (history, new game, finish, scorecard e-mail)
   ====================================================================== */

// GET /api/game/games - the player's games, newest first
async function listGames(req, res) {
  const games = await Game.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ games: games.map(gameToClient) });
}

// GET /api/game/games/:id - one game (only the player's own)
async function getGame(req, res) {
  const game = await Game.findOne({ _id: req.params.id, user: req.user._id });
  if (!game) return res.status(404).json({ message: "Game not found." });
  res.json({ game: gameToClient(game) });
}

// POST /api/game/games  { endActive? }
// Starts a new game (room 1 open, the others locked). If a game is still in progress this is
// refused (409) unless the browser confirms with endActive:true, which ends the old game first.
async function createNewGame(req, res) {
  const active = await findActiveGame(req.user._id);
  if (active) {
    if (!req.body.endActive) {
      return res.status(409).json({
        message: "You already have a game in progress.",
        activeGameId: active._id.toString(),
      });
    }
    await endGame(active);
  }
  const game = await createGame(req.user._id);
  res.status(201).json({ game: gameToClient(game) });
}

// POST /api/game/games/:id/finish - ends the game early and keeps its results
async function finishGame(req, res) {
  const game = await Game.findOne({ _id: req.params.id, user: req.user._id });
  if (!game) return res.status(404).json({ message: "Game not found." });
  if (game.status === "active") await endGame(game);
  res.json({ game: gameToClient(game) });
}

// POST /api/game/games/:id/scorecard/email
// The mail is built ONLY from what MongoDB holds for this player's own game, and it is always
// sent to the e-mail address of the logged-in account (the address typed in the form is only
// validated), so the feature cannot be used to send mail to strangers.
async function emailScorecard(req, res) {
  const game = await Game.findOne({ _id: req.params.id, user: req.user._id });
  if (!game) return res.status(404).json({ message: "Game not found." });
  if (game.status === "active") {
    return res.status(409).json({ message: "Finish the game before sending its scorecard." });
  }
  if (game.scorecardEmails.length >= SCORECARD_MAX_EMAILS_PER_GAME) {
    return res.status(429).json({ message: "This scorecard has been e-mailed the maximum number of times." });
  }

  const to = req.user.email;
  const { subject, html, text } = buildScorecard(game, req.user);
  const transporter = getTransporter(); // throws a 503 error if SMTP is not configured in .env

  try {
    await transporter.sendMail({ from: fromAddress(), to, subject, html, text });
  } catch (mailError) {
    console.error("Scorecard e-mail failed:", mailError.code || "", mailError.message);
    return res.status(502).json({ message: "The email could not be sent. Please try again later." });
  }

  // Remember the e-mail (this also feeds the "max e-mails per game" limit above).
  await Game.updateOne({ _id: game._id }, { $push: { scorecardEmails: { to, sentAt: new Date() } } });
  res.json({ ok: true, message: `Scorecard sent to ${to}.` });
}

module.exports = router;
