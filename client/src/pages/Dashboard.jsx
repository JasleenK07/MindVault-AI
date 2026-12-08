/* Dashboard.jsx - shows the player's stats from MongoDB.
     useEffect -> API calls: GET /api/game/progress and GET /api/leaderboard
     useState  -> progress (stats + history + scores), rank, error
     Props drilling -> user goes Dashboard -> ProfileCard -> UserAvatar
     Child components -> ProfileCard, DailyChallenge (coins + Timer) */
import { useState, useEffect, useContext } from "react";
import { Link } from "react-router-dom";
import { apiFetch, formatTime } from "../api.js";
import { UserContext } from "../context/UserContext.jsx";
import ProfileCard from "../components/ProfileCard.jsx";
import DailyChallenge from "../components/DailyChallenge.jsx";

const LEVEL_MESSAGES = {
  Beginner: "Warming up — accuracy over speed for now.",
  Intermediate: "Solid pace. Push accuracy up to reach Advanced.",
  Advanced: "Elite solver. Harder rooms are calibrated for you.",
};

function Dashboard() {
  const { user } = useContext(UserContext);
  const [progress, setProgress] = useState(null);
  const [rank, setRank] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/game/progress")
      .then((data) => setProgress(data))
      .catch((err) => setError(err.message));

    apiFetch("/leaderboard")
      .then((data) => setRank(data.yourRank))
      .catch(() => setRank(null)); // the rank is optional
  }, []);

  if (error) return <div className="container"><p className="form-message form-message--error">{error}</p></div>;
  if (!progress) return <div className="container"><p className="empty-row">Loading your stats…</p></div>;

  const { stats, history, rooms, activeRooms } = progress;
  const avgScore = history.length
    ? Math.round(history.reduce((sum, run) => sum + run.score, 0) / history.length)
    : "—";

  // Same "continue" logic as the old dashboard.js. room.html is the original game page.
  let continueText = "Explore More Rooms";
  let continueHref = null;
  if (activeRooms && activeRooms.room1) {
    continueText = "Continue: The Abandoned Laboratory";
    continueHref = "/room.html?room=room1";
  } else if (rooms.room1.completions === 0) {
    continueText = "Start: The Abandoned Laboratory";
    continueHref = "/room.html?room=room1";
  }

  return (
    <div className="container">
      <div className="page-head">
        <h1>Welcome back, <span style={{ color: "var(--accent-2)" }}>{user.name.split(" ")[0]}</span></h1>
        <p>Here's where things stand in the vault.</p>
      </div>

      {/* PROPS DRILLING: user -> ProfileCard -> UserAvatar */}
      <ProfileCard user={user} level={stats.performanceLevel} />

      <div className="stat-grid">
        <div className="stat-card"><div className="stat-card__label">Rooms Completed</div><div className="stat-card__value">{stats.roomsCompleted}</div></div>
        <div className="stat-card"><div className="stat-card__label">Best Time</div><div className="stat-card__value">{stats.bestTime !== null ? formatTime(stats.bestTime) : "—"}</div></div>
        <div className="stat-card"><div className="stat-card__label">Accuracy</div><div className="stat-card__value">{stats.roomsCompleted ? stats.totalAccuracy + "%" : "—"}</div></div>
        <div className="stat-card"><div className="stat-card__label">Hints Used</div><div className="stat-card__value">{stats.hintsUsed}</div></div>
        <div className="stat-card"><div className="stat-card__label">Avg. Score</div><div className="stat-card__value">{avgScore}</div></div>
        <div className="stat-card"><div className="stat-card__label">Leaderboard Rank</div><div className="stat-card__value">{rank ? "#" + rank : "—"}</div></div>
      </div>
      <p className="level-message">{LEVEL_MESSAGES[stats.performanceLevel]}</p>

      <div className="dash-grid">
        <div className="panel-card">
          <h2>Quick Actions</h2>
          <div className="action-row">
            {continueHref
              ? <a className="btn btn--primary" href={continueHref}>{continueText}</a>
              : <Link className="btn btn--primary" to="/rooms">{continueText}</Link>}
            <Link className="btn btn--ghost" to="/rooms">All Rooms</Link>
            <a className="btn btn--ghost" href="/profile.html">View Profile</a>
          </div>
        </div>

        <div className="panel-card">
          <h2>Recent Activity</h2>
          <ul className="history-list">
            {history.length === 0 && <li className="empty-row">No runs yet. Escape your first room to see history here.</li>}
            {history.slice(0, 5).map((run) => (
              <li className="history-row" key={run.id}>
                <span className="history-room">{run.roomName}</span>
                <span className="history-time">{formatTime(run.timeSeconds)}</span>
                <span className="history-acc">{run.accuracy}% acc</span>
                <span className="history-score">Score {run.score}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <DailyChallenge />
    </div>
  );
}

export default Dashboard;
