/* Scorecard.jsx - one game's results (React version of result.html).
     useParams -> reads :gameId from the URL  /app/scorecard/:gameId
     useEffect -> GET /api/game/games/:gameId whenever gameId changes
     useState  -> game (all the scores), sending, message
     Props     -> each room's scores go to <ScoreRow room={...} />
     Context   -> the e-mail address comes from the logged-in user */
import { useState, useEffect, useContext } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch, formatTime } from "../api.js";
import { UserContext } from "../context/UserContext.jsx";
import ScoreRow from "../components/ScoreRow.jsx";

const STATUS_TEXT = { in_progress: "In progress", completed: "Completed", incomplete: "Incomplete (ended early)" };

function Scorecard() {
  const { gameId } = useParams();
  const { user } = useContext(UserContext);

  const [game, setGame] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [mailMessage, setMailMessage] = useState("");
  const [mailOk, setMailOk] = useState(false);

  useEffect(() => {
    apiFetch("/game/games/" + gameId)
      .then((data) => setGame(data.game))
      .catch((err) => setError(err.message));
  }, [gameId]); // runs again if you open a different scorecard

  async function handleFinish() {
    try {
      const data = await apiFetch("/game/games/" + gameId + "/finish", { method: "POST" });
      setGame(data.game); // new state -> React re-renders with the final scores
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSendEmail(e) {
    e.preventDefault();
    setSending(true);
    setMailMessage("");
    try {
      // The server builds the mail from MongoDB and always sends it to the account's own e-mail
      const data = await apiFetch("/game/games/" + gameId + "/scorecard/email", {
        method: "POST",
        body: { email: user.email },
      });
      setMailOk(true);
      setMailMessage(data.message || "Scorecard sent.");
    } catch (err) {
      setMailOk(false);
      setMailMessage(err.message);
    } finally {
      setSending(false);
    }
  }

  if (error) {
    return (
      <div className="container">
        <div className="page-head"><h1>Game Scorecard</h1><p>{error}</p></div>
        <Link className="btn btn--ghost" to="/rooms">Back to Rooms</Link>
      </div>
    );
  }
  if (!game) return <div className="container"><p className="empty-row">Loading your results…</p></div>;

  let subtitle = "This game ended before every vault was cleared.";
  if (game.completionStatus === "completed") subtitle = "You escaped every vault. Here is your full result.";
  if (game.completionStatus === "in_progress") subtitle = "This game is still in progress.";

  const finished = game.status !== "active";

  return (
    <div className="container">
      <div className="page-head">
        <h1>Game Scorecard</h1>
        <p>{subtitle}</p>
      </div>

      <div className="result-grid scorecard-totals">
        <div className="result-item"><div className="result-item__label">Total Score</div><div className="result-item__value">{game.totalScore}</div></div>
        <div className="result-item"><div className="result-item__label">Completion Time</div><div className="result-item__value">{formatTime(game.totalTimeSeconds)}</div></div>
        <div className="result-item"><div className="result-item__label">Hints Used</div><div className="result-item__value">{game.totalHints}</div></div>
        <div className="result-item"><div className="result-item__label">Status</div><div className="result-item__value">{STATUS_TEXT[game.completionStatus] || game.completionStatus}</div></div>
        <div className="result-item"><div className="result-item__label">Vaults Cleared</div><div className="result-item__value">{game.roomsCleared}/{game.totalRooms}</div></div>
        <div className="result-item"><div className="result-item__label">Started</div><div className="result-item__value">{new Date(game.startedAt).toLocaleDateString()}</div></div>
      </div>

      <div className="scorecard-table-wrap">
        <table className="scorecard-table">
          <thead>
            <tr><th>Room</th><th>Score</th><th>Time</th><th>Hints</th><th>Accuracy</th><th>Tries</th><th>Result</th></tr>
          </thead>
          <tbody>
            {Object.keys(game.rooms).map((roomId) => (
              <ScoreRow key={roomId} room={game.rooms[roomId]} />
            ))}
          </tbody>
        </table>
      </div>

      {finished ? (
        <div className="send-card">
          <h3>E-mail this scorecard</h3>
          <form onSubmit={handleSendEmail}>
            <label htmlFor="send-email">Email address</label>
            <div className="send-card__row">
              <input type="email" id="send-email" value={user.email} readOnly />
              <button type="submit" className="btn btn--primary" disabled={sending}>
                {sending ? "Sending…" : "Send Scorecard"}
              </button>
            </div>
            <p className={"send-card__msg " + (mailMessage ? (mailOk ? "send-card__msg--ok" : "send-card__msg--error") : "")}>
              {mailMessage}
            </p>
          </form>
        </div>
      ) : (
        <div className="send-card">
          <h3>This game is still in progress</h3>
          <p>You can e-mail the scorecard once the game is finished.</p>
          <div className="completion-actions">
            <Link className="btn btn--primary" to="/rooms">Continue Playing</Link>
            <button className="btn btn--ghost" type="button" onClick={handleFinish}>Finish Game Now</button>
          </div>
        </div>
      )}

      <div className="completion-actions scorecard-actions">
        <Link className="btn btn--ghost" to="/rooms">Back to Rooms</Link>
        <a className="btn btn--ghost" href="/leaderboard.html">View Leaderboard</a>
      </div>
    </div>
  );
}

export default Scorecard;
