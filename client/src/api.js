/* api.js - one small helper that talks to our Express backend.
   It is the React version of apiFetch() from public/js/app.js:
   same URLs, same JWT header, same localStorage keys (mv_token, mv_user).
   Using the same keys means: log in on React -> room.html also knows you. */

export const TOKEN_KEY = "mv_token";
export const USER_KEY = "mv_user";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveSession(user, token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getSavedUser() {
  if (!getToken()) return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

// apiFetch("/auth/login", { method: "POST", body: { email, password } })
export async function apiFetch(path, options = {}) {
  const method = options.method || "GET";
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = "Bearer " + token; // JWT for protected routes

  let body;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let res;
  try {
    res = await fetch("/api" + path, { method, headers, body });
  } catch (err) {
    throw new Error("Cannot reach the server. Is it running?");
  }

  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    // empty body - nothing to read
  }

  if (!res.ok) {
    // Token expired or invalid -> log out and go back to the login page
    if (res.status === 401 && token) {
      clearSession();
      window.location.href = "/app/login";
    }
    const error = new Error((data && data.message) || "Request failed (" + res.status + ")");
    error.status = res.status;
    throw error;
  }
  return data;
}

// mm:ss, same as formatTime() in the old app.js
export function formatTime(totalSeconds = 0) {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return m + ":" + s;
}
