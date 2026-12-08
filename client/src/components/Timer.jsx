/* Timer.jsx - COMPONENT + useState + useEffect + FRAGMENT.
   A countdown used in the Daily Mystery Challenge.
   Props:
     seconds  - where to start (e.g. 20)
     running  - false = paused (after the player answers)
     onTimeUp - function from the parent, called when time reaches 0 */
import { useState, useEffect } from "react";

function Timer({ seconds, running, onTimeUp }) {
  const [timeLeft, setTimeLeft] = useState(seconds);

  // Runs after every render where timeLeft or running changed.
  useEffect(() => {
    if (!running) return;
    if (timeLeft === 0) {
      onTimeUp();
      return;
    }
    // wait 1 second, then take 1 off -> React re-renders -> this effect runs again
    const id = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
    return () => clearTimeout(id); // cleanup: stop the old timeout
  }, [timeLeft, running]);

  return (
    <>
      <span className={"rx-timer" + (timeLeft <= 5 ? " rx-timer--low" : "")}>⏱ {timeLeft}s</span>
      {running && timeLeft <= 5 && timeLeft > 0 && <small className="rx-muted"> Hurry!</small>}
    </>
  );
}

export default Timer;
