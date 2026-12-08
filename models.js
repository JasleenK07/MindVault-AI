/* ==========================================================================
   models.js - everything about MongoDB (through Mongoose):
     1. connectDB()  - opens the database connection
     2. the schemas  - User, Progress, Story, GameSession, Game, Run, LeaderboardEntry
   ========================================================================== */

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { ROLES, ROOM_IDS } = require("./config");

/* ---------------------------------------------------------------------------
   1. DATABASE CONNECTION  (the URL comes from MONGO_URI in .env)
   --------------------------------------------------------------------------- */
async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI is missing. Copy .env.example to .env and set it.");
  }
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

/* ---------------------------------------------------------------------------
   2a. USER  - account + login data
   --------------------------------------------------------------------------- */
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address"],
    },
    password: { type: String, required: true, minlength: 6, select: false }, // hash, hidden by default
    role: { type: String, enum: Object.values(ROLES), default: ROLES.USER },
    avatarUrl: { type: String, default: null },
  },
  { timestamps: true }
);

// Hash the password with bcrypt automatically whenever it is set or changed.
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function (plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

// The shape sent to the browser (never includes the password).
userSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    avatarUrl: this.avatarUrl,
    createdAt: this.createdAt,
  };
};

const User = mongoose.model("User", userSchema);

/* ---------------------------------------------------------------------------
   2b. PROGRESS - one document per user: lifetime stats and which stories
       the player has already seen (so stories do not repeat)
   --------------------------------------------------------------------------- */
const progressRoomSchema = new mongoose.Schema(
  {
    completions: { type: Number, default: 0 },
    bestTime: { type: Number, default: null },
    unlocked: { type: Boolean, default: false },
  },
  { _id: false }
);

const progressSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    stats: {
      roomsCompleted: { type: Number, default: 0 },
      bestTime: { type: Number, default: null },
      totalAccuracy: { type: Number, default: 0 },
      hintsUsed: { type: Number, default: 0 },
      performanceScore: { type: Number, default: 0 },
      performanceLevel: { type: String, default: "Beginner" },
    },
    rooms: {
      room1: { type: progressRoomSchema, default: () => ({ unlocked: true }) },
      room2: { type: progressRoomSchema, default: () => ({}) },
      room3: { type: progressRoomSchema, default: () => ({}) },
    },
    seenStories: [{ type: mongoose.Schema.Types.ObjectId, ref: "Story" }],
  },
  { timestamps: true }
);

const Progress = mongoose.model("Progress", progressSchema);

/* ---------------------------------------------------------------------------
   2c. STORY - one escape-room narrative. The text fields may contain
       placeholders: {topic}, {n} (code digit) and {difficulty}.
   --------------------------------------------------------------------------- */
const storySchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    tagline: { type: String, default: "", maxlength: 200 },
    intro: {
      type: [String],
      validate: [(v) => v.length >= 1 && v.length <= 6, "intro needs 1-6 lines"],
    },
    objective: { type: String, required: true },
    calibrateLine: { type: String, required: true },
    lock1Line: { type: String, required: true },
    chamberLine: { type: String, required: true },
    lock2Line: { type: String, required: true },
    revelationLine: { type: String, required: true },
    revelationLede: { type: String, required: true },
    escapeLine: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Story = mongoose.model("Story", storySchema);

/* ---------------------------------------------------------------------------
   2d. GAME SESSION - one attempt at one room. The story and the secret code
       digits are fixed when it is created, so a refresh never changes them.
   --------------------------------------------------------------------------- */
const gameSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    game: { type: mongoose.Schema.Types.ObjectId, ref: "Game", default: null, index: true }, // the whole game this attempt belongs to
    roomId: { type: String, required: true },
    story: { type: mongoose.Schema.Types.ObjectId, ref: "Story", required: true },
    fragments: { type: [String], required: true }, // e.g. ["4","7","2"]
    status: { type: String, enum: ["active", "completed", "abandoned"], default: "active" },
    state: { type: mongoose.Schema.Types.Mixed, default: null }, // browser progress snapshot (autosave)
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

gameSessionSchema.index({ user: 1, roomId: 1, status: 1 });
// Only one unfinished attempt per room per game (older sessions without a `game` are skipped).
gameSessionSchema.index(
  { user: 1, game: 1, roomId: 1 },
  { name: "one_active_session_per_room_per_game", unique: true, partialFilterExpression: { status: "active", game: { $exists: true } } }
);

const GameSession = mongoose.model("GameSession", gameSessionSchema);

/* ---------------------------------------------------------------------------
   2e. GAME - one complete play-through (room 1 -> room 3) by one player.
       It stores the best result per room, which rooms are unlocked, the totals,
       and the scorecard e-mails that were sent. Old games are kept forever.
   --------------------------------------------------------------------------- */
const roomResultSchema = new mongoose.Schema(
  {
    unlocked: { type: Boolean, default: false },
    unlockedAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 }, // finished attempts at this room
    passed: { type: Boolean, default: false }, // best score reached the unlock threshold
    // ---- stats of the BEST attempt (the one that counts for this game) ----
    score: { type: Number, default: null },
    timeSeconds: { type: Number, default: null },
    accuracy: { type: Number, default: null },
    hintsUsed: { type: Number, default: 0 },
    incorrectAttempts: { type: Number, default: 0 },
    storyTitle: { type: String, default: null },
    topic: { type: String, default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const gameSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["active", "completed", "ended"], default: "active" },
    rooms: {
      room1: { type: roomResultSchema, default: () => ({ unlocked: true, unlockedAt: new Date() }) },
      room2: { type: roomResultSchema, default: () => ({}) },
      room3: { type: roomResultSchema, default: () => ({}) },
    },
    // totals (recomputed from `rooms` by recalculate() below)
    totalScore: { type: Number, default: 0 },
    totalTimeSeconds: { type: Number, default: 0 },
    totalHints: { type: Number, default: 0 },
    roomsCleared: { type: Number, default: 0 },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    // every scorecard e-mail that was sent (also used to limit abuse)
    scorecardEmails: [
      {
        _id: false,
        to: { type: String, required: true },
        sentAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

gameSchema.index({ user: 1, createdAt: -1 });
// At most ONE active game per user, even if two requests arrive at the same time.
gameSchema.index(
  { user: 1 },
  { name: "one_active_game_per_user", unique: true, partialFilterExpression: { status: "active" } }
);

// Recompute the totals from the best result of each room.
gameSchema.methods.recalculate = function () {
  let score = 0, time = 0, hints = 0, cleared = 0;
  for (const id of ROOM_IDS) {
    const r = this.rooms[id];
    if (r.score !== null && r.score !== undefined) score += r.score;
    if (r.timeSeconds) time += r.timeSeconds;
    hints += r.hintsUsed || 0;
    if (r.passed) cleared += 1;
  }
  this.totalScore = score;
  this.totalTimeSeconds = time;
  this.totalHints = hints;
  this.roomsCleared = cleared;
};

// "in_progress" | "completed" | "incomplete"
gameSchema.virtual("completionStatus").get(function () {
  if (this.status === "active") return "in_progress";
  return this.status === "completed" ? "completed" : "incomplete";
});

const Game = mongoose.model("Game", gameSchema);

/* ---------------------------------------------------------------------------
   2f. RUN - one finished room attempt (the "history" list on the dashboard)
   --------------------------------------------------------------------------- */
const runSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: "GameSession" },
    game: { type: mongoose.Schema.Types.ObjectId, ref: "Game", default: null },
    roomId: { type: String, required: true },
    roomName: { type: String, required: true },
    storyTitle: { type: String, default: null },
    topic: { type: String, default: null },
    timeSeconds: { type: Number, required: true },
    accuracy: { type: Number, required: true },
    hintsUsed: { type: Number, default: 0 },
    correctAnswers: { type: Number, default: 0 },
    incorrectAttempts: { type: Number, default: 0 },
    score: { type: Number, required: true },
  },
  { timestamps: true }
);

const Run = mongoose.model("Run", runSchema);

/* ---------------------------------------------------------------------------
   2g. LEADERBOARD ENTRY - the best run per (user, room), so replaying a room
       never adds duplicate rows
   --------------------------------------------------------------------------- */
const leaderboardSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    room: { type: String, required: true },
    roomName: { type: String, required: true },
    topic: { type: String, default: null },
    time: { type: Number, required: true },
    accuracy: { type: Number, required: true },
    hints: { type: Number, default: 0 },
    score: { type: Number, required: true },
    difficulty: { type: String, default: "Beginner" },
  },
  { timestamps: true }
);

leaderboardSchema.index({ user: 1, room: 1 }, { unique: true });

const LeaderboardEntry = mongoose.model("LeaderboardEntry", leaderboardSchema);

module.exports = { connectDB, User, Progress, Story, GameSession, Game, Run, LeaderboardEntry };
