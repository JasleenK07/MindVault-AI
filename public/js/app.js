/* ==========================================================================
   app.js — shared foundation for every page.
   CE-2 update: the data layer now talks to the Node/Express/MongoDB backend
   through fetch(). The function names the pages already call are kept
   (registerUser, validateLogin, getCurrentUser, requireAuth, getUserData,
   saveActiveRun ...), but anything that touches the server is now async,
   so callers `await` it. Sections:
     1. API helper + JWT session (token kept in localStorage)
     2. Auth calls (register / login / current user)
     3. Game data (progress, active session autosave, completion)
     4. Leaderboard
     5. Helpers (levels, formatting, escaping)
     6. Toast notifications (unchanged)
     7. Shared navbar wiring
   ========================================================================== */

/* ==================== 1. API helper + JWT session ==================== */

/* The backend serves this frontend itself, so "/api" just works. If you open
   the pages with VS Code Live Server (port 5500), point at the backend. */
const API_BASE = (function () {
  if (window.MV_API_BASE) return window.MV_API_BASE;
  const { protocol, port } = window.location;
  const liveServerPorts = ["5500", "5501", "5502"];
  if (protocol === "file:" || liveServerPorts.includes(port)) return "http://localhost:5000/api";
  return "/api";
})();

/* localStorage keys:
     mv_token -> the JWT issued by the server at login
     mv_user  -> cached public profile { id, name, email, role, avatarUrl, createdAt }
   (The real passwords live only in MongoDB, hashed with bcrypt.) */
const TOKEN_KEY = "mv_token";
const USER_KEY = "mv_user";

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

/* One wrapper for every request: adds the Bearer token, sends JSON or
   FormData (for Multer uploads), and turns error responses into Errors. */
async function apiFetch(path, { method = "GET", body, form, keepalive = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = "Bearer " + token;

  let payload;
  if (form) {
    payload = form; // browser sets the multipart boundary itself
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(API_BASE + path, { method, headers, body: payload, keepalive });
  } catch (e) {
    throw new Error("Cannot reach the server. Is it running?");
  }

  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    /* empty body */
  }

  if (!res.ok) {
    if (res.status === 401 && token) {
      // token expired / invalid -> back to login
      clearSession();
      window.location.href = "login.html";
    }
    const err = new Error((data && data.message) || "Request failed (" + res.status + ")");
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ==================== 2. Auth ==================== */

async function registerUser({ name, email, password }) {
  try {
    const data = await apiFetch("/auth/register", { method: "POST", body: { name, email, password } });
    return { ok: true, user: data.user };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/* Returns { ok, user, token } — auth.js then calls setCurrentUser(). */
async function validateLogin(email, password) {
  try {
    const data = await apiFetch("/auth/login", { method: "POST", body: { email, password } });
    return { ok: true, user: data.user, token: data.token };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function setCurrentUser(user, token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

/* Synchronous: the cached profile (used by navbar + page code). */
function getCurrentUser() {
  if (!getToken()) return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

function logout() {
  clearSession();
  sessionStorage.clear();
  window.location.href = "index.html";
}

/* Call at the top of protected pages: `const user = await requireAuth();`
   Verifies the token with the server and refreshes the cached profile. */
async function requireAuth() {
  if (!getToken()) {
    window.location.href = "login.html";
    return null;
  }
  try {
    const data = await apiFetch("/auth/me");
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    return data.user;
  } catch (err) {
    if (err.status !== 401) showToast(err.message, "error", 4000);
    clearSession();
    window.location.href = "login.html";
    return null;
  }
}

/* Call at the top of login/signup pages */
function redirectIfLoggedIn() {
  if (getCurrentUser()) {
    window.location.href = "dashboard.html";
  }
}

/* Admin-only pages */
async function requireAdmin() {
  const user = await requireAuth();
  if (user && user.role !== "admin") {
    window.location.href = "dashboard.html";
    return null;
  }
  return user;
}

/* ==================== 3. Game data (progress + active run) ==================== */

/* Everything the dashboard/profile/rooms pages need in one request:
   { stats, rooms, history, activeRooms }. */
async function getUserData() {
  return apiFetch("/game/progress");
}

async function deleteHistoryEntry(runId) {
  return apiFetch("/game/history/" + encodeURIComponent(runId), { method: "DELETE" });
}

/* Start or resume the session for a room. The SERVER picks a story the
   player hasn't seen yet, so every new session gets a fresh narrative. */
async function startRoomSession(roomId) {
  return apiFetch("/game/sessions", { method: "POST", body: { roomId } });
}

/* Active run: sessionStorage keeps a fast local copy (survives refresh in
   this tab) and the same state is autosaved to MongoDB a moment after each
   change, so the player can resume from another browser/device too. */
function activeRunKey(email, roomId) {
  return "mv_active_" + roomId + "_" + email.toLowerCase();
}

let activeSaveTimer = null;
let pendingActiveState = null;

async function flushActiveRun() {
  clearTimeout(activeSaveTimer);
  if (!pendingActiveState) return;
  const state = pendingActiveState;
  pendingActiveState = null;
  if (!state.sessionId || !getToken()) return;
  try {
    await apiFetch("/game/sessions/" + state.sessionId + "/state", {
      method: "PUT",
      body: { state },
      keepalive: true,
    });
  } catch (err) {
    console.error("Autosave failed:", err);
  }
}

function saveActiveRun(email, roomId, state) {
  sessionStorage.setItem(activeRunKey(email, roomId), JSON.stringify(state));
  pendingActiveState = state;
  clearTimeout(activeSaveTimer);
  activeSaveTimer = setTimeout(flushActiveRun, 600);
}

function getActiveRun(email, roomId) {
  const raw = sessionStorage.getItem(activeRunKey(email, roomId));
  return raw ? JSON.parse(raw) : null;
}

function clearActiveRun(email, roomId) {
  clearTimeout(activeSaveTimer);
  pendingActiveState = null;
  sessionStorage.removeItem(activeRunKey(email, roomId));
}

window.addEventListener("pagehide", flushActiveRun);

/* Tell the server the room is finished. The server measures the time,
   computes accuracy + score, updates stats/history/leaderboard and
   unlocks the next room, then returns the result for the results screen. */
async function completeRoomRun(sessionId, { puzzles, topic }) {
  return apiFetch("/game/sessions/" + sessionId + "/complete", {
    method: "POST",
    body: { puzzles, topic },
  });
}

/* ---- Games: one game = a full room1 -> room3 play-through (history + scorecard) ---- */

async function getGames() {
  return apiFetch("/game/games"); // { games: [...] } newest first
}

async function getGameById(gameId) {
  return apiFetch("/game/games/" + encodeURIComponent(gameId)); // { game }
}

/* endActive:true finishes the game in progress first (its results stay in history). */
async function startNewGame(endActive = false) {
  return apiFetch("/game/games", { method: "POST", body: { endActive } });
}

async function finishGameEarly(gameId) {
  return apiFetch("/game/games/" + encodeURIComponent(gameId) + "/finish", { method: "POST" });
}

/* Only the recipient is sent - the server builds the mail from its own saved results. */
async function sendScorecardEmail(gameId, email) {
  return apiFetch("/game/games/" + encodeURIComponent(gameId) + "/scorecard/email", {
    method: "POST",
    body: { email },
  });
}

/* ==================== 4. Leaderboard ==================== */

/* sortBy: "score" (default) | "time" | "accuracy" | "rooms"
   roomId: "all" or a room id. Returns { rows, yourRank, youHaveRuns }. */
async function getRankedLeaderboard({ sortBy = "score", roomId = "all" } = {}) {
  const qs = new URLSearchParams({ sortBy, roomId }).toString();
  return apiFetch("/leaderboard?" + qs);
}

/* ==================== 5. Helpers ==================== */

/* Uploaded files (avatars) are served by the backend at /uploads/... */
function assetUrl(path) {
  if (!path) return "";
  return API_BASE.replace(/\/api$/, "") + path;
}

/* The server returns user-supplied text (player names), so escape it before
   putting it into innerHTML. */
function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getLevelMessage(level = "Beginner") {
  switch (level) {
    case "Beginner":
      return "Warming up — accuracy over speed for now.";
    case "Intermediate":
      return "Solid pace. Push accuracy up to reach Advanced.";
    case "Advanced":
      return "Elite solver. Harder rooms are calibrated for you.";
    default:
      return "Keep solving to build your profile.";
  }
}

function sumValues(...nums) {
  let total = 0;
  for (const n of nums) {
    total += n;
  }
  return total;
}

function countUnlockedRooms(rooms) {
  var count = 0;
  for (var id in rooms) {
    if (rooms[id].unlocked) count++;
  }
  return count;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatTime(totalSeconds = 0) {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/* ==================== 6. Toast notifications ====================
   Demonstrates: createElement/appendChild/removeChild, a real
   push/shift queue, a Promise-chain via delay().then(), and a
   keyboard event handler. */

const toastQueue = [];
let toastActive = false;
let toastContainer = null;

function getToastContainer() {
  toastContainer = document.querySelector(".mv-toast-container");
  if (!toastContainer) {
    toastContainer = document.createElement("div");
    toastContainer.className = "mv-toast-container";
    document.body.appendChild(toastContainer);
  }
  return toastContainer;
}

function showToast(message, type = "info", duration = 2600) {
  toastQueue.push({ message, type, duration });
  processToastQueue();
}

function processToastQueue() {
  if (toastActive) return;
  if (toastQueue.length === 0) return;

  const next = toastQueue.shift();
  toastActive = true;

  const container = getToastContainer();
  const toastEl = document.createElement("div");
  toastEl.className = `mv-toast mv-toast--${next.type}`;
  toastEl.textContent = next.message;
  container.appendChild(toastEl);

  delay(next.duration)
    .then(() => {
      toastEl.remove();
      toastActive = false;
      processToastQueue();
    })
    .catch((err) => console.error("Toast timing error:", err));
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    toastQueue.length = 0;
    const container = document.querySelector(".mv-toast-container");
    if (container) {
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
    }
    toastActive = false;
  }
});

/* ==================== 7. Shared navbar wiring ==================== */

function initNav() {
  const user = getCurrentUser();
  document.querySelectorAll("[data-logout]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      logout();
    });
  });
  document.querySelectorAll("[data-user-name]").forEach((el) => {
    if (user) el.textContent = user.name.split(" ")[0];
  });
  document.querySelectorAll("[data-auth='logged-in']").forEach((el) => {
    el.style.display = user ? "" : "none";
  });
  document.querySelectorAll("[data-auth='logged-out']").forEach((el) => {
    el.style.display = user ? "none" : "";
  });

  // Role-based UI: admins get an extra "Admin" link in the navbar.
  if (user && user.role === "admin") {
    document.querySelectorAll(".nav-links").forEach((ul) => {
      if (ul.querySelector("[data-admin-link]")) return;
      const li = document.createElement("li");
      li.innerHTML = '<a href="admin.html" data-admin-link>Admin</a>';
      ul.appendChild(li);
    });
  }
}

document.addEventListener("DOMContentLoaded", initNav);
