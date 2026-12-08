/* ==========================================================================
   api.js — "Daily Mystery Challenge" widget for the dashboard.
   Demonstrates: fetch, async/await, JSON handling, REST API consumption,
   error handling with fallback data, and rest parameters.
   The rest of MindVault AI works fully even if this call fails.
   ========================================================================== */

const TRIVIA_API_URL = "https://opentdb.com/api.php?amount=1&type=boolean";

/* Local fallback pool — array of objects, used only if the API is
   unreachable. Keeps the mini project's API feature non-blocking. */
const FALLBACK_CHALLENGES = [
  { question: "A vault's combination is always exactly four digits long.", correct: "False" },
  { question: "The first modern escape room opened in Japan.", correct: "True" },
  { question: "In cryptography, a Caesar cipher shifts each letter by a fixed amount.", correct: "True" },
  { question: "A locked-room mystery always involves a murder.", correct: "False" },
];

/* rest parameters: pick one of any number of arguments at random */
function pickRandom(...items) {
  return items[Math.floor(Math.random() * items.length)];
}

function decodeHtml(html) {
  // DOM creation used purely as a safe HTML-entity decoder
  const textarea = document.createElement("textarea");
  textarea.innerHTML = html;
  return textarea.value;
}

/* async/await + fetch + REST API + JSON handling */
async function fetchDailyChallenge() {
  const response = await fetch(TRIVIA_API_URL);
  if (!response.ok) {
    throw new Error("Trivia API returned status " + response.status);
  }
  const data = await response.json();
  if (!data.results || !data.results.length) {
    throw new Error("Trivia API returned no results");
  }
  const [item] = data.results; // array destructuring
  return {
    question: decodeHtml(item.question),
    correct: item.correct_answer, // "True" | "False"
  };
}

async function loadDailyChallenge() {
  const box = document.getElementById("challenge-box");
  const questionEl = document.getElementById("challenge-question");
  if (!box || !questionEl) return; // widget not on this page

  questionEl.textContent = "Loading today's mystery challenge…";
  resetChallengeUI();

  try {
    const challenge = await fetchDailyChallenge();
    renderChallenge(challenge, "Live · Open Trivia DB");
  } catch (error) {
    console.error("Daily challenge fetch failed, using fallback:", error);
    const fallback = pickRandom(...FALLBACK_CHALLENGES);
    renderChallenge(fallback, "Offline fallback question");
  }
}

function resetChallengeUI() {
  const resultEl = document.getElementById("challenge-result");
  if (resultEl) {
    resultEl.textContent = "";
    resultEl.className = "challenge-result";
  }
}

function renderChallenge(challenge, sourceLabel) {
  const questionEl = document.getElementById("challenge-question");
  const sourceEl = document.getElementById("challenge-source");
  questionEl.textContent = challenge.question;
  if (sourceEl) sourceEl.textContent = sourceLabel;

  const form = document.getElementById("challenge-form");
  form.dataset.correct = challenge.correct;
}

function initChallengeWidget() {
  const form = document.getElementById("challenge-form");
  if (!form) return;

  form.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-answer]"); // DOM traversal
    if (!btn) return;

    const guess = btn.dataset.answer;
    const correct = form.dataset.correct;
    const resultEl = document.getElementById("challenge-result");
    const isRight = guess === correct;

    // Promise chaining: a short delay before revealing, then styling the result.
    delay(300)
      .then(() => {
        resultEl.textContent = isRight
          ? `Correct — the answer was ${correct}.`
          : `Not quite — the answer was ${correct}.`;
        resultEl.className = "challenge-result " + (isRight ? "challenge-result--right" : "challenge-result--wrong");
      })
      .catch((err) => console.error(err));
  });

  document.getElementById("btn-new-challenge")?.addEventListener("click", loadDailyChallenge);

  loadDailyChallenge();
}

document.addEventListener("DOMContentLoaded", initChallengeWidget);

/* ==========================================================================
   Topic question layer for Room 1's knowledge challenges.
   Isolated from the widget above: the room engine (game.js) only ever
   calls fetchTopicQuestions() and never needs to know whether the result
   came from Open Trivia DB or the local fallback bank.
   ========================================================================== */

/* UI topic id -> Open Trivia DB category id. Technology and Entertainment
   don't have an exact OpenTDB category, so they map to the closest
   sensible one (Computers, Film) rather than being unsupported. */
const TOPIC_CATEGORY_MAP = {
  science: 17,       // Science & Nature
  history: 23,       // History
  technology: 18,    // Science: Computers (closest match)
  geography: 22,     // Geography
  sports: 21,        // Sports
  entertainment: 11, // Entertainment: Film (closest broad match)
  animals: 27,       // Animals
  general: 9,        // General Knowledge
};

/* Small local bank, organized by topic then difficulty, used whenever the
   API is unreachable. Enough for both Room 1 batches (3 + 3) per topic. */
const FALLBACK_QUESTIONS = {
  science: [
    { question: "What planet is known as the Red Planet?", type: "multiple", difficulty: "easy", correctAnswer: "Mars", incorrectAnswers: ["Venus", "Jupiter", "Saturn"] },
    { question: "Water boils at 100°C at sea level.", type: "boolean", difficulty: "easy", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "What gas do plants absorb from the atmosphere for photosynthesis?", type: "multiple", difficulty: "medium", correctAnswer: "Carbon dioxide", incorrectAnswers: ["Oxygen", "Nitrogen", "Hydrogen"] },
    { question: "The human body has 206 bones as an adult.", type: "boolean", difficulty: "medium", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "What is the hardest natural substance on Earth?", type: "multiple", difficulty: "hard", correctAnswer: "Diamond", incorrectAnswers: ["Quartz", "Titanium", "Granite"] },
    { question: "Neutron stars can rotate hundreds of times per second.", type: "boolean", difficulty: "hard", correctAnswer: "True", incorrectAnswers: ["False"] },
  ],
  history: [
    { question: "In which year did World War II end?", type: "multiple", difficulty: "easy", correctAnswer: "1945", incorrectAnswers: ["1943", "1947", "1950"] },
    { question: "The Great Wall of China is visible from the Moon with the naked eye.", type: "boolean", difficulty: "easy", correctAnswer: "False", incorrectAnswers: ["True"] },
    { question: "Who was the first President of the United States?", type: "multiple", difficulty: "medium", correctAnswer: "George Washington", incorrectAnswers: ["Thomas Jefferson", "John Adams", "Abraham Lincoln"] },
    { question: "The Roman Empire fell in 476 AD.", type: "boolean", difficulty: "medium", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "Which empire built Machu Picchu?", type: "multiple", difficulty: "hard", correctAnswer: "The Inca", incorrectAnswers: ["The Aztec", "The Maya", "The Olmec"] },
    { question: "The Treaty of Westphalia was signed in 1648.", type: "boolean", difficulty: "hard", correctAnswer: "True", incorrectAnswers: ["False"] },
  ],
  technology: [
    { question: "What does 'CPU' stand for?", type: "multiple", difficulty: "easy", correctAnswer: "Central Processing Unit", incorrectAnswers: ["Central Program Utility", "Computer Personal Unit", "Central Peripheral Unit"] },
    { question: "HTML is a programming language.", type: "boolean", difficulty: "easy", correctAnswer: "False", incorrectAnswers: ["True"] },
    { question: "Who is considered the founder of the World Wide Web?", type: "multiple", difficulty: "medium", correctAnswer: "Tim Berners-Lee", incorrectAnswers: ["Bill Gates", "Steve Jobs", "Alan Turing"] },
    { question: "A byte is made up of 8 bits.", type: "boolean", difficulty: "medium", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "What does 'RAM' stand for?", type: "multiple", difficulty: "hard", correctAnswer: "Random Access Memory", incorrectAnswers: ["Rapid Access Memory", "Read Access Module", "Random Allocation Memory"] },
    { question: "Quantum computers use bits that can only be 0 or 1, same as classical computers.", type: "boolean", difficulty: "hard", correctAnswer: "False", incorrectAnswers: ["True"] },
  ],
  geography: [
    { question: "What is the largest continent by area?", type: "multiple", difficulty: "easy", correctAnswer: "Asia", incorrectAnswers: ["Africa", "Europe", "North America"] },
    { question: "Australia is both a country and a continent.", type: "boolean", difficulty: "easy", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "Which river is the longest in the world?", type: "multiple", difficulty: "medium", correctAnswer: "The Nile", incorrectAnswers: ["The Amazon", "The Yangtze", "The Mississippi"] },
    { question: "Mount Everest is located in the Andes mountain range.", type: "boolean", difficulty: "medium", correctAnswer: "False", incorrectAnswers: ["True"] },
    { question: "What is the smallest country in the world by area?", type: "multiple", difficulty: "hard", correctAnswer: "Vatican City", incorrectAnswers: ["Monaco", "San Marino", "Liechtenstein"] },
    { question: "The Sahara is the largest hot desert in the world.", type: "boolean", difficulty: "hard", correctAnswer: "True", incorrectAnswers: ["False"] },
  ],
  sports: [
    { question: "How many players are on a standard soccer team on the field?", type: "multiple", difficulty: "easy", correctAnswer: "11", incorrectAnswers: ["9", "10", "12"] },
    { question: "The Olympic Games are held every four years.", type: "boolean", difficulty: "easy", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "In tennis, what is a score of zero called?", type: "multiple", difficulty: "medium", correctAnswer: "Love", incorrectAnswers: ["Nil", "Zero", "Deuce"] },
    { question: "A marathon is longer than 40 kilometers.", type: "boolean", difficulty: "medium", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "Which country has won the most FIFA World Cups?", type: "multiple", difficulty: "hard", correctAnswer: "Brazil", incorrectAnswers: ["Germany", "Italy", "Argentina"] },
    { question: "In chess, a player wins by checkmating the opponent's king.", type: "boolean", difficulty: "hard", correctAnswer: "True", incorrectAnswers: ["False"] },
  ],
  entertainment: [
    { question: "What is the highest-grossing film of all time (unadjusted)?", type: "multiple", difficulty: "easy", correctAnswer: "Avatar", incorrectAnswers: ["Titanic", "Avengers: Endgame", "Star Wars"] },
    { question: "The Mona Lisa was painted by Leonardo da Vinci.", type: "boolean", difficulty: "easy", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "Which instrument has 88 keys?", type: "multiple", difficulty: "medium", correctAnswer: "Piano", incorrectAnswers: ["Organ", "Harp", "Accordion"] },
    { question: "The movie 'Inception' was directed by Christopher Nolan.", type: "boolean", difficulty: "medium", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "Who composed the opera 'The Magic Flute'?", type: "multiple", difficulty: "hard", correctAnswer: "Wolfgang Amadeus Mozart", incorrectAnswers: ["Ludwig van Beethoven", "Johann Sebastian Bach", "Franz Schubert"] },
    { question: "The Cannes Film Festival takes place in Italy.", type: "boolean", difficulty: "hard", correctAnswer: "False", incorrectAnswers: ["True"] },
  ],
  animals: [
    { question: "What is the largest land animal?", type: "multiple", difficulty: "easy", correctAnswer: "African elephant", incorrectAnswers: ["Rhinoceros", "Hippopotamus", "Giraffe"] },
    { question: "A group of lions is called a pride.", type: "boolean", difficulty: "easy", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "What is a baby kangaroo called?", type: "multiple", difficulty: "medium", correctAnswer: "Joey", incorrectAnswers: ["Cub", "Kit", "Pup"] },
    { question: "Octopuses have three hearts.", type: "boolean", difficulty: "medium", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "Which bird species is known for its mimicry of human speech and other sounds?", type: "multiple", difficulty: "hard", correctAnswer: "Lyrebird", incorrectAnswers: ["Peacock", "Ostrich", "Toucan"] },
    { question: "Sharks are mammals.", type: "boolean", difficulty: "hard", correctAnswer: "False", incorrectAnswers: ["True"] },
  ],
  general: [
    { question: "How many continents are there?", type: "multiple", difficulty: "easy", correctAnswer: "7", incorrectAnswers: ["5", "6", "8"] },
    { question: "A triangle has three sides.", type: "boolean", difficulty: "easy", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "What is the currency of Japan?", type: "multiple", difficulty: "medium", correctAnswer: "Yen", incorrectAnswers: ["Won", "Yuan", "Ringgit"] },
    { question: "A leap year occurs every four years.", type: "boolean", difficulty: "medium", correctAnswer: "True", incorrectAnswers: ["False"] },
    { question: "What is the chemical symbol for gold?", type: "multiple", difficulty: "hard", correctAnswer: "Au", incorrectAnswers: ["Ag", "Gd", "Go"] },
    { question: "The speed of light is faster than the speed of sound.", type: "boolean", difficulty: "hard", correctAnswer: "True", incorrectAnswers: ["False"] },
  ],
};

/* Fisher-Yates-ish shuffle used for both answer options and fallback picks */
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* Normalizes one raw question (from either source) into the shape the
   room engine consumes, so it never needs to know where it came from. */
function normalizeQuestion(raw) {
  const options =
    raw.type === "boolean"
      ? ["True", "False"]
      : shuffleArray([raw.correctAnswer, ...raw.incorrectAnswers]);
  return {
    question: decodeHtml(raw.question),
    type: raw.type,
    difficulty: raw.difficulty,
    correctAnswer: decodeHtml(raw.correctAnswer),
    incorrectAnswers: raw.incorrectAnswers.map(decodeHtml),
    options: options.map(decodeHtml),
  };
}

function getFallbackQuestions(topic, difficulty, amount) {
  const bank = FALLBACK_QUESTIONS[topic] || FALLBACK_QUESTIONS.general;
  const matching = bank.filter((q) => q.difficulty === difficulty);
  const pool = matching.length >= amount ? matching : bank; // widen if not enough at this difficulty
  return shuffleArray(pool).slice(0, amount).map(normalizeQuestion);
}

/* The single entry point the room engine calls. Tries the live API first,
   falls back to local data on ANY failure (network, bad status, malformed
   JSON, empty results) — the caller never has to branch on the source. */
async function fetchTopicQuestions(topic, difficulty, amount = 3) {
  const category = TOPIC_CATEGORY_MAP[topic] || TOPIC_CATEGORY_MAP.general;
  const url = `https://opentdb.com/api.php?amount=${amount}&category=${category}&difficulty=${difficulty}`;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Trivia API returned status " + response.status);
    const data = await response.json();
    if (data.response_code !== 0 || !data.results || data.results.length < amount) {
      throw new Error("Trivia API returned an incomplete result set");
    }
    return { questions: data.results.map(normalizeQuestion), source: "live" };
  } catch (error) {
    console.error(`fetchTopicQuestions(${topic}, ${difficulty}) failed, using fallback:`, error);
    return { questions: getFallbackQuestions(topic, difficulty, amount), source: "fallback" };
  }
}
