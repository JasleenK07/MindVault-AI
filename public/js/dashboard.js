/* ==========================================================================
   dashboard.js — Dashboard, Profile, and Leaderboard rendering.
   These three pages are all "read my stats back to me" screens built on
   the same data (getUserData / getRankedLeaderboard), so they're grouped
   here. Each section guards on its own root element so this one file is
   safe to include on all three pages.
   CE-2 update: the data now comes from the backend (GET /api/game/progress,
   GET /api/leaderboard), so each page loads it with await. Rendering code
   is unchanged.
   ========================================================================== */

/* ==================== dashboard.html ==================== */

document.addEventListener("DOMContentLoaded", async () => {
  const welcomeEl = document.getElementById("welcome-name");
  if (!welcomeEl) return; // not on dashboard.html

  const user = await requireAuth();
  if (!user) return;
  let data;
  try {
    data = await getUserData();
  } catch (err) {
    showToast(err.message, "error", 4000);
    return;
  }
  const { name } = user;
  const { stats, history } = data;
  const { roomsCompleted, bestTime, totalAccuracy, hintsUsed, performanceLevel } = stats;

  welcomeEl.textContent = name.split(" ")[0];
  document.getElementById("stat-rooms").textContent = roomsCompleted;
  document.getElementById("stat-best-time").textContent = bestTime !== null ? formatTime(bestTime) : "—";
  document.getElementById("stat-accuracy").textContent = roomsCompleted ? totalAccuracy + "%" : "—";
  document.getElementById("stat-hints").textContent = hintsUsed;

  const levelEl = document.getElementById("stat-level");
  levelEl.textContent = performanceLevel;
  levelEl.className = "level-pill level-pill--" + performanceLevel.toLowerCase();
  document.getElementById("level-message").textContent = getLevelMessage(performanceLevel);

  const avgScoreEl = document.getElementById("stat-avg-score");
  avgScoreEl.textContent = history.length
    ? Math.round(history.reduce((sum, run) => sum + run.score, 0) / history.length)
    : "—";

  const rankEl = document.getElementById("stat-rank");
  if (rankEl) {
    let rank = null;
    try {
      rank = (await getRankedLeaderboard()).yourRank;
    } catch (err) {
      console.error("Rank unavailable:", err);
    }
    rankEl.textContent = rank ? "#" + rank : "—";
  }

  const continueBtn = document.getElementById("btn-continue");
  const activeRoom1 = !!(data.activeRooms && data.activeRooms.room1);
  if (activeRoom1) {
    continueBtn.href = "room.html?room=room1";
    continueBtn.textContent = "Continue: The Abandoned Laboratory";
  } else if (data.rooms.room1.completions === 0) {
    continueBtn.href = "room.html?room=room1";
    continueBtn.textContent = "Start: The Abandoned Laboratory";
  } else {
    continueBtn.href = "rooms.html";
    continueBtn.textContent = "Explore More Rooms";
  }

  const list = document.getElementById("recent-history");
  if (!data.history.length) {
    list.innerHTML = `<li class="empty-row">No runs yet. Escape your first room to see history here.</li>`;
  } else {
    list.innerHTML = data.history
      .slice(0, 5)
      .map(
        (h) => `
      <li class="history-row">
        <span class="history-room">${h.roomName}</span>
        <span class="history-time">${formatTime(h.timeSeconds)}</span>
        <span class="history-acc">${h.accuracy}% acc</span>
        <span class="history-score">Score ${h.score}</span>
      </li>`
      )
      .join("");
  }
});

/* ==================== profile.html ==================== */

document.addEventListener("DOMContentLoaded", async () => {
  const nameEl = document.getElementById("profile-name");
  if (!nameEl) return; // not on profile.html

  const user = await requireAuth();
  if (!user) return;
  let data;
  try {
    data = await getUserData();
  } catch (err) {
    showToast(err.message, "error", 4000);
    return;
  }
  const { name, email, createdAt } = user;
  const { stats, history, rooms } = data;

  nameEl.textContent = name;
  document.getElementById("profile-email").textContent = email;
  document.getElementById("profile-joined").textContent = new Date(createdAt).toLocaleDateString();
  document.getElementById("stat-unlocked").textContent = `${countUnlockedRooms(rooms)}/${Object.keys(rooms).length}`;

  document.getElementById("stat-rooms").textContent = stats.roomsCompleted;
  document.getElementById("stat-best-time").textContent = stats.bestTime !== null ? formatTime(stats.bestTime) : "—";
  document.getElementById("stat-accuracy").textContent = stats.roomsCompleted ? stats.totalAccuracy + "%" : "—";
  document.getElementById("stat-hints").textContent = stats.hintsUsed;

  const levelEl = document.getElementById("stat-level");
  levelEl.textContent = stats.performanceLevel;
  levelEl.className = "level-pill level-pill--" + stats.performanceLevel.toLowerCase();
  document.getElementById("level-message").textContent = getLevelMessage(stats.performanceLevel);

  const bar = document.getElementById("performance-bar-fill");
  bar.style.width = stats.performanceScore + "%";
  document.getElementById("performance-score-label").textContent = stats.performanceScore + " / 100";

  const avatarEl = document.getElementById("profile-avatar");
  function renderAvatar(u) {
    if (!avatarEl) return;
    if (u.avatarUrl) {
      avatarEl.innerHTML = "";
      const img = document.createElement("img");
      img.alt = "Profile photo";
      img.src = assetUrl(u.avatarUrl);
      avatarEl.appendChild(img);
    } else {
      avatarEl.textContent = u.name.charAt(0).toUpperCase();
    }
    const removeBtn = document.getElementById("btn-avatar-remove");
    if (removeBtn) removeBtn.hidden = !u.avatarUrl;
  }
  renderAvatar(user);

  /* Avatar upload (Multer on the server): quick checks here, real checks there. */
  const avatarInput = document.getElementById("avatar-input");
  if (avatarInput) {
    avatarInput.addEventListener("change", async () => {
      const file = avatarInput.files[0];
      if (!file) return;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        showToast("Only JPG, PNG or WEBP images are allowed.", "error", 3500);
        avatarInput.value = "";
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        showToast("Image must be 2 MB or smaller.", "error", 3500);
        avatarInput.value = "";
        return;
      }
      const form = new FormData();
      form.append("avatar", file);
      try {
        const res = await apiFetch("/users/me/avatar", { method: "POST", form });
        setCurrentUser(res.user);
        renderAvatar(res.user);
        showToast("Profile photo updated.", "success");
      } catch (err) {
        showToast(err.message, "error", 4000);
      }
      avatarInput.value = "";
    });
  }
  document.getElementById("btn-avatar-remove")?.addEventListener("click", async () => {
    try {
      const res = await apiFetch("/users/me/avatar", { method: "DELETE" });
      setCurrentUser(res.user);
      renderAvatar(res.user);
      showToast("Profile photo removed.", "info");
    } catch (err) {
      showToast(err.message, "error", 4000);
    }
  });

  renderLifetimeTotals(history);
  renderBestRuns(history);
  renderHistory(history);

  function renderLifetimeTotals(runs) {
    const totals = runs.reduce(
      (acc, { hintsUsed: h, timeSeconds, accuracy }) => {
        acc.hints += h;
        acc.seconds += timeSeconds;
        acc.perfect += accuracy === 100 ? 1 : 0;
        return acc;
      },
      { hints: 0, seconds: 0, perfect: 0 }
    );
    document.getElementById("total-hints").textContent = totals.hints;
    document.getElementById("total-time").textContent = formatTime(totals.seconds);
    document.getElementById("perfect-runs").textContent = totals.perfect;
  }

  function renderBestRuns(runs) {
    const list = document.getElementById("best-runs-list");
    if (!runs.length) {
      list.innerHTML = `<li class="empty-row">No runs yet.</li>`;
      return;
    }
    const fastest = [...runs].sort((a, b) => a.timeSeconds - b.timeSeconds).slice(0, 3);
    list.innerHTML = fastest
      .map(
        (h, i) => `
      <li class="history-row">
        <span class="history-room">#${i + 1} — ${h.roomName}</span>
        <span class="history-time">${formatTime(h.timeSeconds)}</span>
        <span class="history-acc">${h.accuracy}% acc</span>
        <span class="history-score">Score ${h.score}</span>
      </li>`
      )
      .join("");
  }

  function renderHistory(runs) {
    const list = document.getElementById("history-list");
    if (!runs.length) {
      list.innerHTML = `<li class="empty-row">No completed rooms yet.</li>`;
      return;
    }
    const rows = [];
    let index = 0;
    for (const h of runs) {
      rows.push(`
      <li class="history-row" data-id="${h.id}">
        <span class="history-room">${h.roomName}</span>
        <span class="history-time">${formatTime(h.timeSeconds)}</span>
        <span class="history-acc">${h.accuracy}% acc</span>
        <span class="history-hints">${h.hintsUsed} hints</span>
        <span class="history-score">Score ${h.score}</span>
        <button type="button" class="btn btn--ghost btn--sm" data-remove>✕</button>
      </li>`);
      index++;
    }
    list.innerHTML = rows.join("");
  }

  document.getElementById("history-list").addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-remove]");
    if (!btn) return;
    const row = btn.closest(".history-row");
    const runId = row.dataset.id;

    try {
      await deleteHistoryEntry(runId); // DELETE /api/game/history/:id
    } catch (err) {
      showToast(err.message, "error", 4000);
      return;
    }
    data.history = data.history.filter((h) => h.id !== runId);
    row.remove();
    showToast("History entry removed.", "info");

    renderLifetimeTotals(data.history);
    renderBestRuns(data.history);
  });
});

/* ==================== leaderboard.html ==================== */

document.addEventListener("DOMContentLoaded", async () => {
  const table = document.getElementById("leaderboard-body");
  if (!table) return; // not on leaderboard.html

  const user = await requireAuth();
  if (!user) return;

  const sortSelect = document.getElementById("leaderboard-sort");
  const roomSelect = document.getElementById("leaderboard-room");
  const rankBanner = document.getElementById("your-rank-banner");

  function currentOptions() {
    return { sortBy: sortSelect.value, roomId: roomSelect.value };
  }

  function renderYourRank(board) {
    if (!board.youHaveRuns) {
      rankBanner.innerHTML = `
        <span>No completed runs yet.</span>
        <a class="btn btn--sm btn--primary" href="rooms.html">Enter a Room</a>`;
      return;
    }
    const rank = board.yourRank;
    rankBanner.innerHTML = rank
      ? `<span>Your Rank: <strong>#${rank}</strong></span>`
      : `<span>Not ranked for this filter yet.</span>`;
  }

  function medalFor(rank) {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    return rank;
  }

  async function renderTable() {
    const options = currentOptions();
    let board;
    try {
      board = await getRankedLeaderboard(options); // GET /api/leaderboard
    } catch (err) {
      showToast(err.message, "error", 4000);
      return;
    }
    const rows = board.rows;
    const roomsMode = options.sortBy === "rooms";

    if (!rows.length) {
      table.innerHTML = `<tr><td colspan="8" class="empty-row">No leaderboard entries yet. Be the first to escape a room.</td></tr>`;
      renderYourRank(board);
      return;
    }

    table.innerHTML = rows
      .map((r) => {
        const isYou = r.userId === user.id;
        return `
        <tr class="${isYou ? "leaderboard-row--you" : ""}">
          <td class="leaderboard-rank">${medalFor(r.rank)}</td>
          <td>${escapeHtml(r.playerName)}${isYou ? ' <span class="you-tag">You</span>' : ""}</td>
          <td>${roomsMode ? "All Rooms" : escapeHtml(r.roomName) + (r.topic ? ` <span class="topic-tag">${escapeHtml(r.topic)}</span>` : "")}</td>
          <td>${r.score}</td>
          <td>${roomsMode ? "—" : formatTime(r.time)}</td>
          <td>${roomsMode ? "—" : r.accuracy + "%"}</td>
          <td>${roomsMode ? r.roomsCompleted : r.hints}</td>
          <td>${roomsMode ? "—" : `<span class="level-pill level-pill--${r.difficulty.toLowerCase()}">${r.difficulty}</span>`}</td>
        </tr>`;
      })
      .join("");

    renderYourRank(board);
  }

  sortSelect.addEventListener("change", () => {
    // "Most Rooms Completed" is a cross-room aggregate — disable the room filter for it
    roomSelect.disabled = sortSelect.value === "rooms";
    renderTable();
  });
  roomSelect.addEventListener("change", renderTable);

  renderTable();
});
