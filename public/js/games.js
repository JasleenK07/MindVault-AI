/* ==========================================================================
   games.js — "current game" panel + game history on rooms.html.
   A game = one play-through of the three rooms. The unfinished game is resumed
   automatically (just press Continue on a room); finished games stay listed
   with their scorecards. All data comes from /api/game/games.
   ========================================================================== */

const GAME_STATUS_TEXT = {
  in_progress: "In progress",
  completed: "Completed",
  incomplete: "Ended early",
};

function renderGamesPanel(games) {
  const panel = document.getElementById("game-panel");
  const list = document.getElementById("games-list");
  if (!panel || !list) return;

  const active = games.find((g) => g.status === "active");
  const finished = games.filter((g) => g.status !== "active");

  if (active) {
    panel.innerHTML = `
      <div class="game-panel__info">
        <strong>Game in progress</strong>
        <span>${active.roomsCleared}/${active.totalRooms} vaults cleared · total score ${active.totalScore} · started ${new Date(active.startedAt).toLocaleString()}</span>
      </div>
      <div class="game-panel__actions">
        <a class="btn btn--ghost btn--sm" href="result.html?game=${encodeURIComponent(active.id)}">Scorecard</a>
        <button class="btn btn--ghost btn--sm" id="btn-finish-game" type="button">Finish game</button>
        <button class="btn btn--ghost btn--sm" id="btn-new-game" type="button">Start new game</button>
      </div>`;

    document.getElementById("btn-finish-game").addEventListener("click", async () => {
      if (!window.confirm("Finish this game now? Locked rooms stay unplayed, but your results are kept.")) return;
      try {
        await finishGameEarly(active.id);
        window.location.href = "result.html?game=" + encodeURIComponent(active.id);
      } catch (err) {
        showToast(err.message, "error", 4000);
      }
    });
    document.getElementById("btn-new-game").addEventListener("click", async () => {
      if (!window.confirm("Start a new game? The game in progress will be ended (its results are kept).")) return;
      try {
        await startNewGame(true);
        window.location.reload();
      } catch (err) {
        showToast(err.message, "error", 4000);
      }
    });
  } else {
    panel.innerHTML = `
      <div class="game-panel__info">
        <strong>No game in progress</strong>
        <span>Start Room 1 to begin a new game.</span>
      </div>`;
  }

  if (!finished.length) {
    list.innerHTML = `<li class="empty-row">No finished games yet.</li>`;
    return;
  }
  list.innerHTML = finished
    .map(
      (g) => `
    <li class="games-list__row">
      <span>${escapeHtml(new Date(g.completedAt || g.startedAt).toLocaleDateString())}</span>
      <span>${escapeHtml(GAME_STATUS_TEXT[g.completionStatus] || g.completionStatus)}</span>
      <span>${g.roomsCleared}/${g.totalRooms} cleared</span>
      <span>Score <strong>${g.totalScore}</strong></span>
      <span>${formatTime(g.totalTimeSeconds)}</span>
      <a class="btn btn--ghost btn--sm" href="result.html?game=${encodeURIComponent(g.id)}">Scorecard</a>
    </li>`
    )
    .join("");
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!document.getElementById("game-panel")) return; // not on rooms.html
  if (!getToken()) return; // game.js's requireAuth() is already redirecting to login
  try {
    const { games } = await getGames();
    renderGamesPanel(games);
  } catch (err) {
    showToast(err.message, "error", 4000);
  }
});
