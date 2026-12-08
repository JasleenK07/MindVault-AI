/* ==========================================================================
   result.js — scorecard page (result.html?game=<id>).
   Shows the totals saved in MongoDB and lets the player e-mail them.
   The browser only sends the recipient address; the server builds the mail.
   ========================================================================== */

const STATUS_TEXT = {
  in_progress: "In progress",
  completed: "Completed",
  incomplete: "Incomplete (ended early)",
};

function roomResultText(r) {
  if (!r.unlocked) return "Locked";
  if (r.score === null) return "Not played";
  return r.passed ? "Cleared" : `Below ${r.minScoreToUnlockNext}`;
}

function renderScorecard(game) {
  document.getElementById("sc-score").textContent = game.totalScore;
  document.getElementById("sc-time").textContent = formatTime(game.totalTimeSeconds);
  document.getElementById("sc-hints").textContent = game.totalHints;
  document.getElementById("sc-status").textContent = STATUS_TEXT[game.completionStatus] || game.completionStatus;
  document.getElementById("sc-cleared").textContent = `${game.roomsCleared}/${game.totalRooms}`;
  document.getElementById("sc-started").textContent = new Date(game.startedAt).toLocaleDateString();
  document.getElementById("result-subtitle").textContent =
    game.completionStatus === "completed"
      ? "You escaped every vault. Here is your full result."
      : game.completionStatus === "in_progress"
      ? "This game is still in progress."
      : "This game ended before every vault was cleared.";

  document.getElementById("sc-rooms").innerHTML = Object.keys(game.rooms)
    .map((id) => {
      const r = game.rooms[id];
      const played = r.score !== null;
      return `<tr>
        <td>${escapeHtml(r.name)}${r.storyTitle ? `<div class="scorecard-story">${escapeHtml(r.storyTitle)}</div>` : ""}</td>
        <td>${played ? r.score : "—"}</td>
        <td>${played ? formatTime(r.timeSeconds) : "—"}</td>
        <td>${played ? r.hintsUsed : "—"}</td>
        <td>${played ? r.accuracy + "%" : "—"}</td>
        <td>${r.attempts}</td>
        <td>${escapeHtml(roomResultText(r))}</td>
      </tr>`;
    })
    .join("");

  const finished = game.status !== "active";
  document.getElementById("send-card").hidden = !finished;
  document.getElementById("active-card").hidden = finished;
}

document.addEventListener("DOMContentLoaded", async () => {
  const user = await requireAuth();
  if (!user) return;

  const gameId = new URLSearchParams(window.location.search).get("game");
  if (!gameId) {
    window.location.href = "rooms.html";
    return;
  }

  let game;
  try {
    game = (await getGameById(gameId)).game;
  } catch (err) {
    document.getElementById("result-subtitle").textContent = err.message;
    return;
  }
  renderScorecard(game);
  document.getElementById("scorecard").hidden = false;

  const emailInput = document.getElementById("send-email");
  emailInput.value = user.email || "";

  document.getElementById("btn-end-game").addEventListener("click", async () => {
    try {
      game = (await finishGameEarly(game.id)).game;
      renderScorecard(game);
    } catch (err) {
      showToast(err.message, "error", 4000);
    }
  });

  const form = document.getElementById("send-form");
  const msg = document.getElementById("send-msg");
  const btn = document.getElementById("send-btn");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    msg.className = "send-card__msg";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg.textContent = "Enter a valid email address.";
      msg.classList.add("send-card__msg--error");
      return;
    }
    btn.disabled = true;
    btn.textContent = "Sending…";
    try {
      const res = await sendScorecardEmail(game.id, email);
      msg.textContent = res.message || "Scorecard sent.";
      msg.classList.add("send-card__msg--ok");
    } catch (err) {
      msg.textContent = err.message;
      msg.classList.add("send-card__msg--error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Send Scorecard";
    }
  });
});
