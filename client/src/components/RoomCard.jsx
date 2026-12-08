/* RoomCard.jsx - COMPONENT + PROPS.
   One card for one room. Rooms.jsx uses it 3 times with different props:
     <RoomCard id="room1" name="The Abandoned Laboratory" difficulty="Easy" ... />
   The card only DISPLAYS what it receives - it does not fetch anything itself. */
function RoomCard({ id, name, story, difficulty, time, unlocked, active, completions, bestScore, lockedText }) {
  let status = "Not Started";
  if (!unlocked) status = lockedText;
  else if (active) status = "In Progress";
  else if (completions > 0) status = `Completed ×${completions}`;

  let buttonText = "Start Room";
  if (active) buttonText = "Continue Room";
  else if (completions > 0) buttonText = "Play Again";

  return (
    <article className={"room-card" + (unlocked ? "" : " room-card--locked")}>
      <div className={"room-card__difficulty room-card__difficulty--" + difficulty.toLowerCase()}>{difficulty}</div>
      <h3 className="room-card__title">{name}</h3>
      <p className="room-card__story">{story}</p>
      <div className="room-card__meta">
        <span>⏱ {time}</span>
        <span>{status}</span>
      </div>
      {bestScore !== null && <p className="rx-best">Best score this game: <strong>{bestScore}</strong></p>}

      {unlocked ? (
        // The game is the original vanilla JS page, so this is a normal link (full page load)
        <a className="btn btn--primary" href={"/room.html?room=" + id}>{buttonText}</a>
      ) : (
        <button className="btn btn--ghost" disabled>Locked</button>
      )}
    </article>
  );
}

export default RoomCard;
