/* ==========================================================================
   game.js — Rooms selection + the interactive escape-room engine.
   Combines what used to be rooms.js (the room-catalog page) with the
   room engine, since both are "gameplay" concerns and each guards
   itself so this one file works safely on both rooms.html and room.html.
   Room 1 pairs a FIXED, MindVault-authored story with DYNAMIC knowledge
   questions pulled live from an API (topic chosen by the player, difficulty
   adapted from their performance), plus a deterministic final combination
   puzzle built from clues discovered along the way. See the room-engine
   section below for the full flow.
   CE-2 update: progress, unlocks, the per-session story and the secret code
   fragments now come from the backend (MongoDB). The game flow, puzzles and
   UI below are unchanged.
   ========================================================================== */

/* ==================== rooms.html: room catalog ==================== */

/* "playable" is no longer hard-coded: a room is playable when the server says
   it is unlocked for this player (room 1 always; the next after each escape). */
const ROOM_META = {
  room1: {
    name: "The Abandoned Laboratory",
    story: "You wake up in a sealed lab. Choose a knowledge domain and answer your way through security to escape.",
    difficulty: "Easy",
    time: "10–15 min",
  },
  room2: {
    name: "The Forgotten Mansion",
    story: "A mansion frozen in time. Somewhere inside, a will was hidden — and so was a secret.",
    difficulty: "Medium",
    time: "15–20 min",
  },
  room3: {
    name: "The Hacker's Vault",
    story: "A rogue AI has locked down a vault of stolen data. Breach it before the trace completes.",
    difficulty: "Hard",
    time: "20–25 min",
  },
};

document.addEventListener("DOMContentLoaded", async () => {
  const grid = document.getElementById("rooms-grid");
  if (!grid) return; // not on rooms.html

  const user = await requireAuth();
  if (!user) return;

  let data;
  try {
    data = await getUserData(); // GET /api/game/progress
  } catch (err) {
    showToast(err.message, "error", 4000);
    return;
  }

  const playableCount = Object.keys(ROOM_META).filter((id) => data.rooms[id] && data.rooms[id].unlocked).length;
  const subtitleEl = document.querySelector(".page-head p");
  if (subtitleEl) {
    subtitleEl.textContent = `${playableCount} of ${Object.keys(ROOM_META).length} vaults are unlocked in your current game. Reach the required score in a room to unlock the next.`;
  }

  grid.innerHTML = Object.keys(ROOM_META)
    .map((id) => {
      const meta = ROOM_META[id];
      const roomData = data.rooms[id];
      const completed = roomData.completions > 0;
      const active = !!(data.activeRooms && data.activeRooms[id]);
      const playable = !!roomData.unlocked;

      let statusLabel = "Not Started";
      if (!playable) {
        const prev = ROOM_META[Object.keys(ROOM_META)[Object.keys(ROOM_META).indexOf(id) - 1]];
        statusLabel = roomData.minScoreToUnlock && prev
          ? `Locked · score ${roomData.minScoreToUnlock}+ in ${prev.name}`
          : "Locked";
      }
      else if (active) statusLabel = "In Progress";
      else if (completed) statusLabel = `Completed ×${roomData.completions}`;

      let ctaLabel = "Locked";
      let ctaDisabled = true;
      if (playable) {
        ctaDisabled = false;
        ctaLabel = active ? "Continue Room" : completed ? "Play Again" : "Start Room";
      }

      return `
      <article class="room-card ${!playable ? "room-card--locked" : ""}">
        <div class="room-card__difficulty room-card__difficulty--${meta.difficulty.toLowerCase()}">${meta.difficulty}</div>
        <h3 class="room-card__title">${meta.name}</h3>
        <p class="room-card__story">${meta.story}</p>
        <div class="room-card__meta">
          <span>⏱ ${meta.time}</span>
          <span>${statusLabel}</span>
        </div>
        ${
          ctaDisabled
            ? `<button class="btn btn--ghost" disabled>${ctaLabel}</button>`
            : `<a class="btn btn--primary" href="room.html?room=${id}">${ctaLabel}</a>`
        }
      </article>`;
    })
    .join("");

  document.querySelectorAll(".room-card").forEach((card) => {
    card.addEventListener("mouseenter", () => card.classList.add("room-card--glow"));
    card.addEventListener("mouseleave", () => card.classList.remove("room-card--glow"));
  });
});

/* ==================== room.html: the interactive room engine ====================
   Room 1 combines a FIXED, MindVault-authored story with DYNAMIC knowledge
   questions pulled from api.js's fetchTopicQuestions(). The story never
   changes; only the question content changes based on the topic the
   player picks. The final escape puzzle is generated deterministically
   from clue fragments discovered along the way — it never depends on
   the API being available.
   ========================================================================== */

/* (Par time + scoring now live on the server, see utils/scoring.js.)
   The final-code fragments are generated by the server for each session and
   arrive with the session (see startRoomSession below); the final code is
   still just their concatenation. */

const TOPICS = [
  { id: "science", label: "Science", icon: "🔬" },
  { id: "history", label: "History", icon: "🏛️" },
  { id: "technology", label: "Technology", icon: "💻" },
  { id: "geography", label: "Geography", icon: "🌍" },
  { id: "sports", label: "Sports", icon: "🏅" },
  { id: "entertainment", label: "Entertainment", icon: "🎬" },
  { id: "animals", label: "Animals", icon: "🐾" },
  { id: "general", label: "General Knowledge", icon: "🧠" },
];

/* The intro lines and story text now come from the session's story (fresh
   every session). Only the room's fixed name lives here. */
const ROOM_SCENES = {
  room1: { name: "The Abandoned Laboratory" },
  room2: { name: "The Forgotten Mansion" },
  room3: { name: "The Hacker's Vault" },
};

/* Fills {topic} / {n} / {difficulty} placeholders in story text. */
function fillStory(text, vars = {}) {
  return String(text).replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined ? vars[key] : m));
}

let timerInterval = null;
let questionStartTime = null;

function normalize(str) {
  return str.trim().toLowerCase().replace(/\s+/g, " ");
}

function isCorrectAnswer(rawValue, expected) {
  // Strict string comparison: the code can now start with 0 (e.g. "072"),
  // so numeric comparison would wrongly accept "72".
  return normalize(rawValue) === normalize(String(expected));
}

const calculateAccuracy = function (correct, totalAttempts = 0) {
  return totalAttempts > 0 ? Math.round((correct / totalAttempts) * 100) : 100;
};

function getRoomIdFromQuery() {
  const params = new URLSearchParams(window.location.search);
  return params.get("room") || "room1";
}

/* Heuristic that decides the NEXT batch's difficulty from the batch just
   played — this is what actually changes the API request, not just a
   label on screen. Considers accuracy, hints, and response time. */
function nextDifficulty(entries) {
  if (!entries.length) return "easy";
  const solvedFirstTry = entries.filter((e) => e.solved && e.attempts === 1).length;
  const hints = entries.filter((e) => e.hintUsed).length;
  const incorrectTotal = entries.reduce((sum, e) => sum + e.incorrectAttempts, 0);
  const avgResponse = entries.reduce((sum, e) => sum + (e.responseSeconds || 0), 0) / entries.length;

  if (solvedFirstTry === entries.length && hints === 0 && avgResponse > 0 && avgResponse <= 15) return "hard";
  if (incorrectTotal >= entries.length || hints >= 2 || avgResponse > 35) return "easy";
  return "medium";
}

/* gameState shape: puzzles[0-2] = Act 2 batch, puzzles[3-5] = Act 3
   batch, puzzles[6] = the final combination puzzle. Fetched question
   batches are cached in state so a refresh never re-fetches the API. */
function freshRunState(session) {
  return {
    sessionId: session.sessionId, // id of the MongoDB game session
    startTime: session.startedAt, // server-side start time (ms)
    selectedTopic: null,
    currentStage: "topic-select", // topic-select | act2 | act3 | revelation | final | done
    currentDifficulty: "easy",
    actBatches: {},
    currentQuestionIndex: 0,
    clues: [],
    storyLog: [session.story.objective],
    puzzles: Array.from({ length: 7 }, () => ({
      attempts: 0,
      incorrectAttempts: 0,
      hintUsed: false,
      solved: false,
      responseSeconds: 0,
    })),
  };
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!document.getElementById("intro-screen")) return; // not on room.html

  const user = await requireAuth();
  if (!user) return;

  const roomId = getRoomIdFromQuery();
  const scene = ROOM_SCENES[roomId];

  if (!scene) {
    window.location.href = "rooms.html";
    return;
  }

  /* Ask the server for this room's session. A new session = a story the
     player hasn't seen yet + fresh secret code fragments. An unfinished
     session is resumed with the SAME story and fragments. */
  let session;
  try {
    session = await startRoomSession(roomId); // POST /api/game/sessions
  } catch (err) {
    showToast(err.message, "error", 4000);
    setTimeout(() => (window.location.href = "rooms.html"), 1500);
    return;
  }
  const story = session.story;
  const FRAGMENTS = session.fragments;

  document.getElementById("room-title").textContent = story.title;
  document.getElementById("room-title-2").textContent = story.title;

  // Prefer the tab's local copy (newest), else the autosave stored in MongoDB.
  let state = null;
  if (session.resumed) {
    const local = getActiveRun(user.email, roomId);
    if (local && local.sessionId === session.sessionId) state = local;
    else if (session.state && session.state.sessionId === session.sessionId) state = session.state;
  }
  if (!state || !state.puzzles || state.puzzles.length !== 7) {
    state = freshRunState(session);
  }
  saveActiveRun(user.email, roomId, state);

  const els = {
    introScreen: document.getElementById("intro-screen"),
    introLine: document.getElementById("intro-line"),
    introNext: document.getElementById("btn-intro-next"),
    introSkip: document.getElementById("btn-intro-skip"),
    gameArea: document.getElementById("game-area"),
    timer: document.getElementById("timer-display"),
    hudTopic: document.getElementById("hud-topic"),
    hudDifficulty: document.getElementById("hud-difficulty"),
    attemptsTotal: document.getElementById("attempts-total"),
    hintsTotal: document.getElementById("hints-total"),
    progressTotal: document.getElementById("progress-total"),
    sceneContent: document.getElementById("scene-content"),
    storyLog: document.getElementById("story-log"),
    clueList: document.getElementById("clue-list"),
    overlay: document.getElementById("completion-overlay"),
  };

  /* ---------------- intro cinematic ---------------- */

  let introIndex = 0;
  function renderIntroLine() {
    els.introLine.textContent = story.intro[introIndex];
    els.introSkip.hidden = introIndex === 0;
    els.introNext.textContent = introIndex === story.intro.length - 1 ? "Choose Your Domain" : "Continue";
  }
  els.introNext.addEventListener("click", () => {
    introIndex += 1;
    if (introIndex >= story.intro.length) {
      beginExploration();
    } else {
      renderIntroLine();
    }
  });
  els.introSkip.addEventListener("click", beginExploration);

  function beginExploration() {
    els.introScreen.hidden = true;
    els.gameArea.hidden = false;
    startTimer();
    renderStoryLog();
    renderClues();
    updateHud();
    renderCurrentStage();
  }

  /* ---------------- HUD ---------------- */

  function updateHud() {
    const totalAttempts = state.puzzles.reduce((sum, p) => sum + p.attempts, 0);
    const hintsUsed = state.puzzles.filter((p) => p.hintUsed).length;
    const solvedCount = state.puzzles.filter((p) => p.solved).length;
    els.attemptsTotal.textContent = totalAttempts;
    els.hintsTotal.textContent = hintsUsed;
    els.progressTotal.textContent = `${solvedCount}/${state.puzzles.length}`;
    els.hudTopic.textContent = state.selectedTopic
      ? TOPICS.find((t) => t.id === state.selectedTopic).label
      : "—";
    els.hudDifficulty.textContent = state.currentDifficulty
      ? state.currentDifficulty[0].toUpperCase() + state.currentDifficulty.slice(1)
      : "—";
  }

  function tickTimer() {
    const elapsed = Math.floor((Date.now() - state.startTime) / 1000);
    els.timer.textContent = formatTime(elapsed);
  }
  function startTimer() {
    tickTimer();
    timerInterval = setInterval(tickTimer, 1000);
  }

  /* ---------------- story log + clues ---------------- */

  function pushStory(line) {
    state.storyLog.push(line);
    saveActiveRun(user.email, roomId, state);
    renderStoryLog();
  }

  function renderStoryLog() {
    els.storyLog.innerHTML = state.storyLog.map((line) => `<p class="story-line">${line}</p>`).join("");
    els.storyLog.scrollTop = els.storyLog.scrollHeight;
  }

  function pushClue(clue) {
    state.clues.push(clue);
    saveActiveRun(user.email, roomId, state);
    renderClues();
  }

  function renderClues() {
    if (!state.clues.length) {
      els.clueList.innerHTML = `<li class="clue-empty">Nothing discovered yet.</li>`;
      return;
    }
    els.clueList.innerHTML = state.clues
      .map((c, i) => `<li class="clue-item">Fragment ${String.fromCharCode(65 + i)} — ${c}</li>`)
      .join("");
  }

  /* ---------------- stage dispatcher (pure render, no side effects) ---------------- */

  function renderCurrentStage() {
    if (state.currentStage === "topic-select") return renderTopicSelect();
    if (state.currentStage === "act2") return renderActQuestion("act2", 0);
    if (state.currentStage === "act3") return renderActQuestion("act3", 3);
    if (state.currentStage === "revelation") return renderRevelation();
    if (state.currentStage === "final") return renderFinalPuzzle();
  }

  /* ---------------- Act 1: topic selection ---------------- */

  function renderTopicSelect() {
    els.sceneContent.innerHTML = `
      <p class="scene-lede">The system requires a knowledge profile. Choose the domain you trust.</p>
      <div class="topic-grid" id="topic-grid">
        ${TOPICS.map((t) => `
          <button type="button" class="topic-tile" data-topic="${t.id}">
            <span class="topic-tile__icon">${t.icon}</span>
            <span class="topic-tile__label">${t.label}</span>
          </button>`).join("")}
      </div>
    `;
    document.querySelectorAll(".topic-tile").forEach((btn) => {
      btn.addEventListener("click", () => selectTopic(btn.dataset.topic));
    });
  }

  function selectTopic(topicId) {
    const topic = TOPICS.find((t) => t.id === topicId);
    state.selectedTopic = topicId;
    state.currentStage = "act2";
    state.currentDifficulty = "easy";
    saveActiveRun(user.email, roomId, state);
    updateHud();
    pushStory(fillStory(story.calibrateLine, { topic: topic.label.toLowerCase() }));
    beginActBatch("act2", 0, "easy");
  }

  /* ---------------- Act 2 / Act 3: knowledge challenges ---------------- */

  async function beginActBatch(actKey, offset, difficulty) {
    state.currentDifficulty = difficulty;
    saveActiveRun(user.email, roomId, state);
    updateHud();

    els.sceneContent.innerHTML = `<p class="scene-lede scene-loading">Requesting security challenge data…</p>`;

    const { questions, source } = await fetchTopicQuestions(state.selectedTopic, difficulty, 3);
    state.actBatches[actKey] = questions;
    state.currentQuestionIndex = 0;
    saveActiveRun(user.email, roomId, state);

    if (source === "fallback") {
      showToast("Live question service unavailable — using local challenge data.", "info");
    }

    renderActQuestion(actKey, offset);
  }

  function renderActQuestion(actKey, offset) {
    const batch = state.actBatches[actKey];
    if (!batch) {
      // resumed mid-fetch or state got out of sync — just re-fetch
      beginActBatch(actKey, offset, state.currentDifficulty);
      return;
    }
    const qIndex = state.currentQuestionIndex;
    const question = batch[qIndex];
    const puzzleIndex = offset + qIndex;
    const pState = state.puzzles[puzzleIndex];
    questionStartTime = Date.now();

    const actLabel = actKey === "act2" ? "Lock 01" : "Lock 02";

    els.sceneContent.innerHTML = `
      <div class="terminal-card">
        <div class="terminal-card__head">
          <span class="terminal-tag">${actLabel} · Question ${qIndex + 1}/3</span>
          <span class="terminal-tag terminal-tag--difficulty">${question.difficulty}</span>
        </div>
        <div class="puzzle-prompt">${question.question}</div>
        <div class="option-grid" id="option-grid">
          ${question.options.map((opt) => `<button type="button" class="option-btn" data-option="${encodeURIComponent(opt)}">${opt}</button>`).join("")}
        </div>
        <div class="puzzle-feedback" id="puzzle-feedback"></div>
        <div class="puzzle-footer">
          <span class="attempts-counter" id="attempts-counter">Attempts: ${pState.attempts}</span>
          <button type="button" class="btn btn--ghost btn--sm" id="btn-hint">Use Hint</button>
        </div>
        <div class="hint-box" id="hint-box" hidden></div>
      </div>
    `;

    document.getElementById("option-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".option-btn");
      if (!btn || btn.disabled) return;
      handleAnswer(actKey, offset, decodeURIComponent(btn.dataset.option), btn);
    });

    document.getElementById("btn-hint").addEventListener("click", () => {
      if (pState.hintUsed) return;
      pState.hintUsed = true;
      saveActiveRun(user.email, roomId, state);
      updateHud();

      // eliminate one untried incorrect option as the hint
      const wrongButtons = [...document.querySelectorAll(".option-btn")].filter(
        (b) => !b.disabled && decodeURIComponent(b.dataset.option) !== question.correctAnswer
      );
      if (wrongButtons.length) {
        const toEliminate = wrongButtons[Math.floor(Math.random() * wrongButtons.length)];
        toEliminate.disabled = true;
        toEliminate.classList.add("option-btn--eliminated");
      }
      const hintBox = document.getElementById("hint-box");
      hintBox.hidden = false;
      hintBox.textContent = "Hint: one option has been eliminated. Weigh what's left carefully.";
      showToast("Hint used — one option eliminated.", "info");
    });
  }

  function handleAnswer(actKey, offset, selected, btn) {
    const batch = state.actBatches[actKey];
    const qIndex = state.currentQuestionIndex;
    const question = batch[qIndex];
    const puzzleIndex = offset + qIndex;
    const pState = state.puzzles[puzzleIndex];

    pState.attempts += 1;
    const feedback = document.getElementById("puzzle-feedback");

    if (selected === question.correctAnswer) {
      pState.solved = true;
      pState.responseSeconds = Math.round((Date.now() - questionStartTime) / 1000);
      feedback.textContent = "Correct.";
      feedback.className = "puzzle-feedback puzzle-feedback--success";
      document.querySelectorAll(".option-btn").forEach((b) => (b.disabled = true));
      btn.classList.add("option-btn--correct");
      saveActiveRun(user.email, roomId, state);
      updateHud();

      setTimeout(() => advanceAfterQuestion(actKey, offset), 800);
    } else {
      pState.incorrectAttempts += 1;
      btn.disabled = true;
      btn.classList.add("option-btn--eliminated");
      feedback.textContent = "Incorrect. Try another option.";
      feedback.className = "puzzle-feedback puzzle-feedback--error";
      const counter = document.getElementById("attempts-counter");
      if (counter) counter.textContent = `Attempts: ${pState.attempts}`;
      saveActiveRun(user.email, roomId, state);
      updateHud();
    }
  }

  function advanceAfterQuestion(actKey, offset) {
    if (state.currentQuestionIndex < 2) {
      state.currentQuestionIndex += 1;
      saveActiveRun(user.email, roomId, state);
      renderActQuestion(actKey, offset);
      return;
    }

    // batch of 3 complete — evaluate performance and progress the story
    const entries = state.puzzles.slice(offset, offset + 3);

    if (actKey === "act2") {
      pushClue(FRAGMENTS[0]);
      pushStory(fillStory(story.lock1Line, { n: FRAGMENTS[0] }));
      const diff = nextDifficulty(entries);
      state.currentStage = "act3";
      saveActiveRun(user.email, roomId, state);
      pushStory(fillStory(story.chamberLine, { difficulty: diff }));
      beginActBatch("act3", 3, diff);
    } else {
      pushClue(FRAGMENTS[1]);
      state.currentStage = "revelation";
      saveActiveRun(user.email, roomId, state);
      pushStory(fillStory(story.lock2Line, { n: FRAGMENTS[1] }));
      renderRevelation();
    }
  }

  /* ---------------- Act 4: revelation ---------------- */

  function renderRevelation() {
    // (length check, not includes(): random fragments can repeat a digit)
    if (state.clues.length < 3) {
      pushClue(FRAGMENTS[2]);
      pushStory(fillStory(story.revelationLine, { n: FRAGMENTS[2] }));
    }
    els.sceneContent.innerHTML = `
      <div class="terminal-card terminal-card--story">
        <p class="scene-lede">${story.revelationLede}</p>
        <button type="button" class="btn btn--primary" id="btn-go-final">Approach the Exit</button>
      </div>
    `;
    document.getElementById("btn-go-final").addEventListener("click", () => {
      state.currentStage = "final";
      saveActiveRun(user.email, roomId, state);
      renderFinalPuzzle();
    });
  }

  /* ---------------- Act 5/6: final escape puzzle ---------------- */

  let keypadBuffer = "";

  function renderFinalPuzzle() {
    const pState = state.puzzles[6];
    const finalCode = FRAGMENTS.join("");
    keypadBuffer = "";

    els.sceneContent.innerHTML = `
      <div class="terminal-card">
        <div class="terminal-card__head">
          <span class="terminal-tag">Security Keypad</span>
        </div>
        <div class="puzzle-prompt">The exit keypad blinks red. Combine the fragments discovered inside this room, in the order they were found, into one ${finalCode.length}-digit code.</div>
        <div class="keypad-display" id="keypad-display">${"•".repeat(finalCode.length)}</div>
        <div class="keypad-grid" id="keypad-grid">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" class="keypad-btn" data-digit="${n}">${n}</button>`).join("")}
          <button type="button" class="keypad-btn keypad-btn--action" data-action="clear">Clear</button>
          <button type="button" class="keypad-btn" data-digit="0">0</button>
          <button type="button" class="keypad-btn keypad-btn--action" data-action="enter">Enter</button>
        </div>
        <div class="puzzle-feedback" id="puzzle-feedback"></div>
        <div class="puzzle-footer">
          <span class="attempts-counter" id="attempts-counter">Attempts: ${pState.attempts}</span>
          <button type="button" class="btn btn--ghost btn--sm" id="btn-hint">Use Hint</button>
        </div>
        <div class="hint-box" id="hint-box" ${pState.hintUsed ? "" : "hidden"}>${pState.hintUsed ? "Hint: the fragments appear in your Discovered Clues list, in the order you found them." : ""}</div>
      </div>
    `;

    const display = document.getElementById("keypad-display");
    document.getElementById("keypad-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".keypad-btn");
      if (!btn) return;
      if (btn.dataset.action === "clear") {
        keypadBuffer = "";
      } else if (btn.dataset.action === "enter") {
        submitFinalCode(finalCode);
        return;
      } else if (keypadBuffer.length < finalCode.length) {
        keypadBuffer += btn.dataset.digit;
      }
      display.textContent = keypadBuffer.padEnd(finalCode.length, "•");
    });

    document.getElementById("btn-hint").addEventListener("click", () => {
      pState.hintUsed = true;
      saveActiveRun(user.email, roomId, state);
      updateHud();
      const hintBox = document.getElementById("hint-box");
      hintBox.hidden = false;
      hintBox.textContent = "Hint: the fragments appear in your Discovered Clues list, in the order you found them.";
      showToast("Hint revealed — it's logged in your stats.", "info");
    });
  }

  function submitFinalCode(finalCode) {
    const pState = state.puzzles[6];
    if (!keypadBuffer) return;

    pState.attempts += 1;
    const feedback = document.getElementById("puzzle-feedback");

    if (isCorrectAnswer(keypadBuffer, finalCode)) {
      pState.solved = true;
      feedback.textContent = "ACCESS GRANTED.";
      feedback.className = "puzzle-feedback puzzle-feedback--success";
      saveActiveRun(user.email, roomId, state);
      updateHud();
      pushStory(story.escapeLine);
      setTimeout(finishRoom, 900);
    } else {
      pState.incorrectAttempts += 1;
      feedback.textContent = "Incorrect. Try again.";
      feedback.className = "puzzle-feedback puzzle-feedback--error";
      const counter = document.getElementById("attempts-counter");
      if (counter) counter.textContent = `Attempts: ${pState.attempts}`;
      saveActiveRun(user.email, roomId, state);
      updateHud();
      keypadBuffer = "";
      document.getElementById("keypad-display").textContent = "•".repeat(finalCode.length);
    }
  }

  /* ---------------- completion ---------------- */

  async function finishRoom() {
    clearInterval(timerInterval);

    /* The server measures the time, computes accuracy + score, saves the run
       to MongoDB, updates the leaderboard and unlocks the next room. */
    let result;
    try {
      result = await completeRoomRun(state.sessionId, {
        puzzles: state.puzzles,
        topic: state.selectedTopic,
      });
    } catch (err) {
      showToast(err.message, "error", 4000);
      if (!err.status) setTimeout(finishRoom, 3000); // network problem only: try again
      return;
    }

    clearActiveRun(user.email, roomId);

    const { timeSeconds: elapsed, accuracy, hintsUsed, incorrectAttempts, score, level } = result;

    els.gameArea.hidden = true;
    els.overlay.hidden = false;
    const topicLabel = TOPICS.find((t) => t.id === state.selectedTopic)?.label || "—";
    document.getElementById("result-topic").textContent = topicLabel;
    document.getElementById("result-time").textContent = formatTime(elapsed);
    document.getElementById("result-accuracy").textContent = accuracy + "%";
    document.getElementById("result-hints").textContent = hintsUsed;
    document.getElementById("result-incorrect").textContent = incorrectAttempts;
    document.getElementById("result-difficulty").textContent =
      state.currentDifficulty[0].toUpperCase() + state.currentDifficulty.slice(1);
    document.getElementById("result-score").textContent = score;
    const levelEl = document.getElementById("result-level");
    levelEl.textContent = level;
    levelEl.className = "level-pill level-pill--" + level.toLowerCase();
    showToast(`Room escaped in ${formatTime(elapsed)}. New level: ${level}.`, "success", 3600);
    if (result.unlockedRoom && ROOM_META[result.unlockedRoom]) {
      showToast(`New vault unlocked: ${ROOM_META[result.unlockedRoom].name}`, "success", 4200);
    }
    showUnlockOutcome(result);
  }

  /* Score-based unlocking: tell the player whether the next vault opened,
     and what to do if the score was too low. (The decision is made by the server.) */
  function showUnlockOutcome(result) {
    const note = document.getElementById("unlock-note");
    const retryBtn = document.getElementById("btn-retry-room");
    const nextBtn = document.getElementById("btn-next-room");
    const cardBtn = document.getElementById("btn-scorecard");

    cardBtn.href = "result.html?game=" + encodeURIComponent(result.gameId);
    cardBtn.hidden = false;
    note.hidden = false;

    if (result.gameCompleted) {
      note.className = "unlock-note unlock-note--ok";
      note.textContent = "Game complete! Every vault is escaped. Open your scorecard to see the full result and e-mail it.";
    } else if (result.passed && result.nextRoom) {
      const nextName = ROOM_META[result.nextRoom].name;
      note.className = "unlock-note unlock-note--ok";
      note.textContent = `Score ${result.score} reached the required ${result.requiredScore}. ${nextName} is unlocked.`;
      nextBtn.href = "room.html?room=" + result.nextRoom;
      nextBtn.textContent = "Enter " + nextName;
      nextBtn.hidden = false;
    } else {
      const nextName = ROOM_META[result.nextRoom] ? ROOM_META[result.nextRoom].name : "the next vault";
      note.className = "unlock-note unlock-note--warn";
      note.textContent = `Score ${result.score} — you need at least ${result.requiredScore} to unlock ${nextName}. Your best in this room so far: ${result.bestRoomScore}. Retry with fewer hints and mistakes, and faster.`;
      retryBtn.href = "room.html?room=" + roomId;
      retryBtn.hidden = false;
    }
  }

  /* ---------------- resume mid-run ---------------- */

  const hasProgress = state.currentStage !== "topic-select" || state.puzzles.some((p) => p.attempts > 0);
  if (hasProgress) {
    beginExploration();
  } else {
    renderIntroLine();
  }
});
