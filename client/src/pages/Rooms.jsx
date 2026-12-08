/* Rooms.jsx - the room list + your games.
     useEffect -> GET /api/game/progress (which rooms are unlocked, scores)
                  GET /api/game/games    (current game + past games)
     Props     -> each room's details and score are passed to <RoomCard />
   Locking is still decided by the SERVER (score-based unlocking from CE-2). */
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, formatTime } from "../api.js";
import RoomCard from "../components/RoomCard.jsx";

// Fixed text for each room (same as ROOM_META in the old game.js)
const ROOMS = [
  { id: "room1", name: "The Abandoned Laboratory", difficulty: "Easy", time: "10–15 min",
    story: "You wake up in a sealed lab. Choose a knowledge domain and answer your way through security to escape." },
  { id: "room2", name: "The Forgotten Mansion", difficulty: "Medium", time: "15–20 min",
    story: "A mansion frozen in time. Somewhere inside, a will was hidden — and so was a secret." },
  { id: "room3", name: "The Hacker's Vault", difficulty: "Hard", time: "20–25 min",
    story: "A rogue AI has locked down a vault of stolen data. Breach it before the trace completes." },
];

const STATUS_TEXT = { in_progress: "In progress", completed: "Completed", incomplete: "Ended early" };

function Rooms() {
  const [progress, setProgress] = useState(null);
  const [games, setGames] = useState([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  function loadData() {
    apiFetch("/game/progress")
      .then((data) => setProgress(data))
      .catch((err) => setError(err.message));
    apiFetch("/game/games")
      .then((data) => setGames(data.games))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleFinishGame(gameId) {
    if (!window.confirm("Finish this game now? Locked rooms stay unplayed, but your results are kept.")) return;
    try {
      await apiFetch("/game/games/" + gameId + "/finish", { method: "POST" });
      navigate("/scorecard/" + gameId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleNewGame() {
    if (!window.confirm("Start a new game? The game in progress will be ended (its results are kept).")) return;
    try {
      await apiFetch("/game/games", { method: "POST", body: { endActive: true } });
      loadData(); // refresh the page data
    } catch (err) {
      setError(err.message);
    }
  }

  if (!progress) {
    return <div className="container"><p className="empty-row">{error || "Loading rooms…"}</p></div>;
  }

  const activeGame = games.find((g) => g.status === "active");
  const finishedGames = games.filter((g) => g.status !== "active");
  const unlockedCount = ROOMS.filter((room) => progress.rooms[room.id].unlocked).length;

  return (
    <div className="container">
      <div className="page-head">
        <h1>Choose Your Vault</h1>
        <p>{unlockedCount} of {ROOMS.length} vaults are unlocked in your current game. Reach the required score in a room to unlock the next.</p>
      </div>

      {error && <p className="form-message form-message--error">{error}</p>}

      <div className="game-panel">
        {activeGame ? (
          <>
            <div className="game-panel__info">
              <strong>Game in progress</strong>
              <span>
                {activeGame.roomsCleared}/{activeGame.totalRooms} vaults cleared · total score {activeGame.totalScore} · started{" "}
                {new Date(activeGame.startedAt).toLocaleString()}
              </span>
            </div>
            <div className="game-panel__actions">
              <Link className="btn btn--ghost btn--sm" to={"/scorecard/" + activeGame.id}>Scorecard</Link>
              <button className="btn btn--ghost btn--sm" type="button" onClick={() => handleFinishGame(activeGame.id)}>Finish game</button>
              <button className="btn btn--ghost btn--sm" type="button" onClick={handleNewGame}>Start new game</button>
            </div>
          </>
        ) : (
          <div className="game-panel__info">
            <strong>No game in progress</strong>
            <span>Start Room 1 to begin a new game.</span>
          </div>
        )}
      </div>

      <div className="rooms-grid">
        {ROOMS.map((room, index) => {
          const data = progress.rooms[room.id]; // from MongoDB
          const previousRoom = ROOMS[index - 1];
          const lockedText = data.minScoreToUnlock && previousRoom
            ? `Locked · score ${data.minScoreToUnlock}+ in ${previousRoom.name}`
            : "Locked";

          return (
            <RoomCard
              key={room.id}
              id={room.id}
              name={room.name}
              story={room.story}
              difficulty={room.difficulty}
              time={room.time}
              unlocked={data.unlocked}
              active={!!(progress.activeRooms && progress.activeRooms[room.id])}
              completions={data.completions}
              bestScore={data.bestScore}
              lockedText={lockedText}
            />
          );
        })}
      </div>

      <section className="games-history">
        <h2>Your Games</h2>
        <p className="games-history__sub">Every play-through is saved separately. Open a past scorecard any time.</p>
        <ul className="games-list">
          {finishedGames.length === 0 && <li className="empty-row">No finished games yet.</li>}
          {finishedGames.map((g) => (
            <li className="games-list__row" key={g.id}>
              <span>{new Date(g.completedAt || g.startedAt).toLocaleDateString()}</span>
              <span>{STATUS_TEXT[g.completionStatus] || g.completionStatus}</span>
              <span>{g.roomsCleared}/{g.totalRooms} cleared</span>
              <span>Score <strong>{g.totalScore}</strong></span>
              <span>{formatTime(g.totalTimeSeconds)}</span>
              <Link className="btn btn--ghost btn--sm" to={"/scorecard/" + g.id}>Scorecard</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default Rooms;
