/* ScoreRow.jsx - PROPS example for scores.
   Scorecard.jsx passes ONE room's result as the "room" prop:
     <ScoreRow room={game.rooms.room1} />
   and this component turns it into one table row. */
import { formatTime } from "../api.js";

function ScoreRow({ room }) {
  const played = room.score !== null;

  let result = "Not played";
  if (!room.unlocked) result = "Locked";
  else if (played) result = room.passed ? "Cleared" : `Below ${room.minScoreToUnlockNext}`;

  return (
    <tr>
      <td>
        {room.name}
        {room.storyTitle && <div className="scorecard-story">{room.storyTitle}</div>}
      </td>
      <td>{played ? room.score : "—"}</td>
      <td>{played ? formatTime(room.timeSeconds) : "—"}</td>
      <td>{played ? room.hintsUsed : "—"}</td>
      <td>{played ? room.accuracy + "%" : "—"}</td>
      <td>{room.attempts}</td>
      <td>{result}</td>
    </tr>
  );
}

export default ScoreRow;
