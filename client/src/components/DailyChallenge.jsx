/* DailyChallenge.jsx - the React version of the "Daily Mystery Challenge"
   from public/js/api.js, now with coins and a countdown.
     useState  -> challenge, answer, coins, timeUp, loading
     useEffect -> loads the first question from the Open Trivia DB API
     Timer     -> 20 seconds to answer each question
   Rules: right answer = +10 coins, answer in time or the question locks.
   (Coins are kept in React state for this visit only - they are a small
   dashboard bonus and are NOT saved in MongoDB.) */
import { useState, useEffect } from "react";
import Timer from "./Timer.jsx";

const TRIVIA_API_URL = "https://opentdb.com/api.php?amount=1&type=boolean";
const SECONDS_PER_QUESTION = 20;
const COINS_PER_RIGHT_ANSWER = 10;

// Used if the API cannot be reached (same list as the old api.js)
const FALLBACK_CHALLENGES = [
  { question: "A vault's combination is always exactly four digits long.", correct: "False" },
  { question: "The first modern escape room opened in Japan.", correct: "True" },
  { question: "In cryptography, a Caesar cipher shifts each letter by a fixed amount.", correct: "True" },
  { question: "A locked-room mystery always involves a murder.", correct: "False" },
];

// The API sends text like "Rock &amp; Roll" - this turns it into "Rock & Roll"
function decodeHtml(text) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
}

function DailyChallenge() {
  const [challenge, setChallenge] = useState(null); // { question, correct }
  const [source, setSource] = useState("Loading…");
  const [answer, setAnswer] = useState(null); // "True" | "False" | null
  const [timeUp, setTimeUp] = useState(false);
  const [coins, setCoins] = useState(0);
  const [loading, setLoading] = useState(true);

  async function loadChallenge() {
    setLoading(true);
    setAnswer(null);
    setTimeUp(false);
    try {
      const res = await fetch(TRIVIA_API_URL);
      const data = await res.json();
      const item = data.results[0];
      setChallenge({ question: decodeHtml(item.question), correct: item.correct_answer });
      setSource("Live · Open Trivia DB");
    } catch (err) {
      const random = FALLBACK_CHALLENGES[Math.floor(Math.random() * FALLBACK_CHALLENGES.length)];
      setChallenge(random);
      setSource("Offline fallback question");
    } finally {
      setLoading(false);
    }
  }

  // useEffect with [] -> load one question when the dashboard opens
  useEffect(() => {
    loadChallenge();
  }, []);

  function handleAnswer(guess) {
    if (answer || timeUp) return; // only one answer per question
    setAnswer(guess);
    if (guess === challenge.correct) {
      setCoins(coins + COINS_PER_RIGHT_ANSWER);
    }
  }

  let resultText = "";
  let resultClass = "challenge-result";
  if (answer) {
    const right = answer === challenge.correct;
    resultText = right
      ? `Correct — the answer was ${challenge.correct}. +${COINS_PER_RIGHT_ANSWER} coins`
      : `Not quite — the answer was ${challenge.correct}.`;
    resultClass += right ? " challenge-result--right" : " challenge-result--wrong";
  } else if (timeUp) {
    resultText = `Time's up — the answer was ${challenge.correct}.`;
    resultClass += " challenge-result--wrong";
  }

  return (
    <div className="panel-card challenge-card rx-challenge">
      <div className="challenge-card__head">
        <h2>Daily Mystery Challenge</h2>
        <span className="rx-coins">🪙 {coins} coins</span>
      </div>
      <span className="challenge-source">{source}</span>

      <p className="challenge-question">{loading ? "Loading today's mystery challenge…" : challenge.question}</p>

      {!loading && (
        <div className="rx-timer-row">
          {/* key={question}: a new question creates a NEW Timer, so it restarts at 20 */}
          <Timer
            key={challenge.question}
            seconds={SECONDS_PER_QUESTION}
            running={!answer && !timeUp}
            onTimeUp={() => setTimeUp(true)}
          />
        </div>
      )}

      <div className="challenge-form">
        <button type="button" className="btn btn--ghost" disabled={loading || !!answer || timeUp} onClick={() => handleAnswer("True")}>
          True
        </button>
        <button type="button" className="btn btn--ghost" disabled={loading || !!answer || timeUp} onClick={() => handleAnswer("False")}>
          False
        </button>
        <button type="button" className="btn btn--sm btn--primary" onClick={loadChallenge} disabled={loading}>
          New Challenge
        </button>
      </div>
      <p className={resultClass}>{resultText}</p>
    </div>
  );
}

export default DailyChallenge;
