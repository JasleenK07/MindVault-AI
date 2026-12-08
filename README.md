# MindVault AI — CE-2 (Node.js + Express + MongoDB + JWT + Multer)

Your original HTML/CSS/Vanilla-JS escape room, now backed by a real server.
The UI, styling and puzzle flow are unchanged; only the data layer moved from
`localStorage` to the API.

## 1. Folder structure

```
mindvault-ai/
├── server.js                  # starts Express: security middleware, mounts routes, serves the frontend
├── config.js                  # game settings: rooms, par times, roles, score needed to unlock rooms
├── models.js                  # MONGODB: connectDB() + all Mongoose schemas
│                              #   (User, Progress, Story, GameSession, Game, Run, LeaderboardEntry)
├── middleware.js              # ALL middleware: JWT (signToken, protect, authorize), validate,
│                              #   rate limiters, MULTER uploads, notFound + errorHandler
├── email.js                   # EMAIL: Nodemailer SMTP connection + the scorecard e-mail content
├── routes/                    # one file per feature: the URL list on top, its handler functions below
│   ├── auth.js                # /api/auth         register, login, me
│   ├── users.js               # /api/users        profile name, avatar upload
│   ├── game.js                # /api/game         rooms, sessions, scoring, games, scorecard e-mail
│   ├── leaderboard.js         # /api/leaderboard
│   └── admin.js               # /api/admin        users + stories (admin only)
├── seed/                      # stories.json (8 stories), seed.js, sample-import.json
├── uploads/avatars/           # uploaded profile photos (created automatically)
├── package.json
├── .env.example               # copy to .env (never share or commit .env)
└── public/                    # YOUR ORIGINAL FRONTEND (html, css, js)
```

## 2. Install and run

1. Install **Node.js 18+** and **MongoDB** (step 3).
2. In this folder:
   ```bash
   npm install
   cp .env.example .env        # Windows: copy .env.example .env
   ```
3. Open `.env`, set `JWT_SECRET` to a long random string and keep `MONGO_URI`.
   Generate a secret with:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
4. Load the stories into MongoDB (one time, safe to repeat):
   ```bash
   npm run seed
   ```
5. Start the app:
   ```bash
   npm start          # or: npm run dev  (auto-restart)
   ```
6. Open **http://localhost:5000** — the backend serves your frontend too.

**Admin account:** register in the UI using the email in `ADMIN_EMAIL`
(default `admin@mindvault.local`). That account gets an **Admin** link in the navbar.

## 3. MongoDB setup

**Option A: local MongoDB (simplest)**
- Install MongoDB Community Server from mongodb.com/try/download/community
  (also installs the *MongoDB Compass* GUI).
- Windows installs it as a service and starts automatically. macOS:
  `brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community`.
  Linux: follow the official package guide, then `sudo systemctl start mongod`.
- Keep `MONGO_URI=mongodb://127.0.0.1:27017/mindvault`. The database and
  collections are created automatically on first use.

**Option B: MongoDB Atlas (cloud, free tier)**
1. Create a free cluster at cloud.mongodb.com.
2. *Database Access* -> add a database user (username + password).
3. *Network Access* -> add your IP (or `0.0.0.0/0` for a class demo only).
4. *Connect -> Drivers* -> copy the connection string into `MONGO_URI`,
   replacing `<password>` and adding `/mindvault` before the `?`.

## 4. How each integration works

| Requirement | Where | In plain words |
|---|---|---|
| Node + Express | `server.js`, `routes/` | Express receives requests at `/api/...` and sends JSON back. |
| MongoDB | `models.js` | Mongoose schemas store users, progress, sessions, runs, leaderboard, stories. |
| Password hashing | `models.js` (User schema) | A `pre('save')` hook runs bcrypt (cost 12). The hash is never sent to the browser. |
| JWT auth | `routes/auth.js`, `middleware.js` (`signToken`, `protect`), `public/js/app.js` | Login returns a signed token; the browser stores it and sends `Authorization: Bearer <token>` on every call. `protect` verifies it and loads the user. |
| Authorization | `authorize('admin')` in `routes/admin.js` (defined in `middleware.js`) | Role lives in MongoDB (`user`/`admin`) and is set by the server only. Admin routes return 403 for normal users. |
| Multer | `middleware.js` (`uploadAvatar`, `uploadStoryFile`) | Avatars: JPG/PNG/WEBP only, 2 MB max, random file name, plus a magic-byte check. Admin story import: `.json` only, 256 KB max. |
| Email | `email.js` | Nodemailer sends the scorecard. SMTP login comes from `.env`; without it the endpoint answers `503` and the game still works. |
| Progress/scores | `routes/game.js` | The server measures time, computes accuracy and score, saves the run, updates the leaderboard, unlocks the next room. |
| Dynamic stories | `pickFreshStory()` in `routes/game.js`, `Story`, `GameSession` | Each new session picks a story the player hasn't seen (tracked in `Progress.seenStories`) and generates new secret code digits. Resuming a session keeps the same story. Once all are seen, the cycle restarts without repeating the last one back-to-back. |

### API summary
| Method | URL | Access |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | public (rate limited) |
| GET | `/api/auth/me` | logged in |
| PUT | `/api/users/me` | logged in |
| POST/DELETE | `/api/users/me/avatar` | logged in (Multer) |
| GET | `/api/game/progress` | logged in |
| POST | `/api/game/sessions` | logged in (start/resume a room) |
| PUT | `/api/game/sessions/:id/state` | logged in (autosave) |
| POST | `/api/game/sessions/:id/complete` | logged in |
| DELETE | `/api/game/history/:id` | logged in (own rows) |
| GET | `/api/game/games` | logged in (own games, newest first) |
| POST | `/api/game/games` | logged in (`{endActive}`: start a new game) |
| GET | `/api/game/games/:id` | logged in (own game only) |
| POST | `/api/game/games/:id/finish` | logged in (end a game early) |
| POST | `/api/game/games/:id/scorecard/email` | logged in, own finished game, rate limited (`{email}`) |
| GET | `/api/leaderboard?sortBy=&roomId=` | logged in |
| GET/PATCH/DELETE | `/api/admin/users...` | admin |
| GET/POST/PATCH/DELETE | `/api/admin/stories...` | admin |
| POST | `/api/admin/stories/import` | admin (Multer) |

## 5. What changed in your frontend (minimal)

Files now live in `public/`. Everything else is untouched.

- `js/app.js` — localStorage users/data replaced by `apiFetch()` + JWT. Same function names where possible (`registerUser`, `validateLogin`, `requireAuth`, `getUserData`, `saveActiveRun`...), now `async`.
- `js/auth.js` — form handlers `await` the API; auto-initialises (the two inline `<script>` calls in `login.html`/`signup.html` were removed because the server's security headers block inline scripts).
- `js/game.js` — rooms page reads unlock state from the server; the room asks the server for a session; story text and code fragments come from the session; finishing calls the server. Puzzle flow is the same.
- `js/dashboard.js` — dashboard/profile/leaderboard load from the API; profile gets photo upload; history delete calls the API.
- `profile.html` (+ a few CSS lines) — "Change Photo" control. `leaderboard.html` — one sentence updated.
- New: `admin.html`, `js/admin.js`.
- `js/api.js` (your trivia widget) is unchanged.

Behaviour differences to know about:
- Rooms 2 and 3 are no longer hard-locked "coming soon": they unlock after you escape the previous room and use the same engine with a fresh story. Room 1 is always open.
- Login errors are generic ("Invalid email or password") on purpose.
- The final code is 3 random digits per session and may start with 0.

## 6. Quick test checklist
1. Sign up -> log in -> dashboard shows zeros.
2. Rooms -> Start Room 1 -> note the story title; escape it; Rooms 2 unlocks.
3. Play again -> a **different** story title appears.
4. Refresh mid-game -> same story and clues are restored (also from another browser after logging in).
5. Profile -> upload a PNG (works), a `.txt` or >2 MB file (rejected).
6. Register `ADMIN_EMAIL` -> Admin link appears; a normal user opening `admin.html` is redirected, and `GET /api/admin/users` returns 403.
7. Admin -> upload `seed/sample-import.json` -> a 9th story appears.

## 7. Known limits (good to mention in your viva)
- The JWT is kept in `localStorage` (simple for vanilla JS). An httpOnly cookie is safer against XSS but needs CSRF protection.
- Question answers are checked in the browser (as in your original). Time, score and leaderboard are computed on the server.

## 8. Extension: score-based unlocking, scorecard e-mail, game history

### What was added
- **Game** (`Game` in `models.js`): one play-through of Rooms 1-3. `GameSession` (existing) is still one attempt at one room and now points to its `Game`. Old games are never deleted, so previous results stay available.
- **Score-based unlocking**: Room 1 is open in every new game. Room 2 opens only when the player's score in Room 1 reaches `ROOM1_MIN_SCORE_TO_UNLOCK_ROOM2`; Room 3 only when the Room 2 score reaches `ROOM2_MIN_SCORE_TO_UNLOCK_ROOM3`. The server decides when a session is completed (`completeSession`) and re-checks the lock on every `POST /api/game/sessions` (`403` if locked). Scores and unlock flags live in the `Game` document in MongoDB.
- **Retries**: a room finished below the threshold can be replayed in the same game (with a new story). The best-scoring attempt counts for the game's totals.
- **Resume**: the unfinished game is found automatically (`one active game per user`, enforced by a unique partial index). Unfinished room sessions keep their story and secret code.
- **Fresh stories**: every new room session gets a story the player has not seen (and, where possible, not one already used in the same game). The story is stored on the session, so resuming never changes it.
- **Scorecard** (`result.html`): total score, per-room scores, completion time, hints, status; e-mail form with **Send Scorecard**.

### Scoring rules to know
- Room score = existing formula in `computePerformanceScore()` in `routes/game.js` (0-100; about 84 is the practical maximum with no hints).
- Game total score = sum of the three rooms' best scores. Completion time and hints = sums over those same best attempts.
- Status: `Completed` (Room 3 finished), `Incomplete` (game ended early with "Finish game"), `In progress`.

### Setup
```bash
npm install                  # installs the new dependency: nodemailer
```
Add to your `.env` (see `.env.example` for comments):
```
ROOM1_MIN_SCORE_TO_UNLOCK_ROOM2=40
ROOM2_MIN_SCORE_TO_UNLOCK_ROOM3=50

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your.address@gmail.com
SMTP_PASS=<Google App Password, not your normal password>
MAIL_FROM=MindVault AI <your.address@gmail.com>
```
- Gmail: turn on 2-Step Verification, then create an **App Password** (Google Account -> Security -> App passwords).
- For safe testing use a free Ethereal/Mailtrap inbox instead of a real mailbox.
- Without SMTP settings the game still works; sending answers `503 Email sending is not configured`.
- `.env` is in `.gitignore`. Never commit it or send it to anyone (the zip you shared contained one - rotate `JWT_SECRET` and any passwords in it if it left your machine).
- Restart the server after changing `.env`. On first start MongoDB builds the two new unique indexes by itself.

### Test checklist
1. Register/login, open **Rooms**: only Room 1 is unlocked; Rooms 2 and 3 say "Locked · score N+ in ...".
2. Direct API check (replace TOKEN): `POST /api/game/sessions {"roomId":"room2"}` returns **403** before Room 1 is passed.
3. To see the "not enough score" path quickly, play Room 1 slowly and use hints, or temporarily set `ROOM1_MIN_SCORE_TO_UNLOCK_ROOM2=80`, restart, and finish Room 1 -> the end screen says what score is needed and offers **Retry This Room** (Room 2 stays locked, `403`).
4. Set the threshold back to 40, finish Room 1 -> Room 2 unlocks. Repeat for Room 3 (threshold 50).
5. Refresh/close the tab in the middle of a room, come back via **Rooms -> Continue Room**: same story title, same clues.
6. Start another room/game: story titles differ between sessions (8 seeded stories; the cycle restarts after all are seen).
7. Finish Room 3 (or **Finish game** on the Rooms page) -> scorecard page. Check totals match the per-room rows.
8. Enter an email, press **Send Scorecard** -> success message and a formatted HTML mail. Wrong address format -> validation message. More than 5 sends in 15 minutes -> 429.
9. Rooms page -> **Your Games**: previous games listed with their scorecards. **Start new game** ends the current one (kept in history) and gives a fresh game with only Room 1 open.
10. Log in as a second user and open `result.html?game=<first user's game id>` -> 404 (authorization). Calling the email endpoint for it -> 404 as well.
11. MongoDB check: `db.games.find().pretty()` shows `rooms.room1.score`, `rooms.room2.unlocked`, `totalScore`, `scorecardEmails`.

### Known limits
- Answers are still checked in the browser (as in the original), so hints/accuracy reported at completion come from the client. The server computes time and score and builds the e-mail only from its own saved data, but a determined player could still submit fake puzzle results. Moving answer checking to the server would be the next step.
- Unlock status is now per game, so a player who unlocked rooms before this update starts a new game with only Room 1 open (their old runs, stats and leaderboard rows are untouched).
- The scorecard can be sent to any address the player types, so it is limited to finished games, 5 sends per 15 minutes per user and 10 per game.

---

## 9. React frontend (Vite) — CE-3 syllabus

The original HTML/CSS/JS pages in `public/` are **unchanged and still work**.
A React app was added in `client/` for these screens: **Login, Signup, Dashboard, Rooms, Scorecard**.
The escape-room game itself (`public/room.html` + `public/js/game.js`) is still the original engine —
React's "Start Room" button simply opens it. Both frontends use the same backend, the same
JWT and the same localStorage keys (`mv_token`, `mv_user`), so logging in on React also logs you in for the game.

### Backend changes
Only `server.js` got a few lines: it serves the built React app at `/app` (and sends `index.html`
for any `/app/...` URL so React Router works after a refresh). No route, model, middleware or API changed.

### Run it

```bash
# 1. backend (as before)
npm install
npm run seed          # first time only
npm run dev           # http://localhost:5000

# 2a. React while developing (second terminal)
npm run client:install
npm run client:dev    # http://localhost:5173/app/  (talks to the backend through Vite's proxy)

# 2b. OR build React once and let Express serve it
npm run build:client  # creates client/dist
# open http://localhost:5000/app/
```

### React folder structure

```
client/
  index.html                 the one HTML page React renders into (<div id="root">)
  vite.config.js             Vite + React (Babel) plugin, base /app/, proxy to Express
  src/
    main.jsx                 createRoot (Virtual DOM), BrowserRouter, UserProvider, CSS
    App.jsx                  React Router routes
    api.js                   fetch helper with the JWT (same as apiFetch in app.js)
    react.css                small extra styles (old CSS files are imported as they are)
    context/UserContext.jsx  Context API: logged-in user, login(), logout()
    components/
      Navbar.jsx             component + Fragment + useContext
      RoomCard.jsx           props: room details + best score
      Timer.jsx              useState + useEffect countdown
      DailyChallenge.jsx     coins, answers, Timer, Open Trivia API
      ProfileCard.jsx        props drilling (passes user on)
      UserAvatar.jsx         props drilling (end of the chain)
      ScoreRow.jsx           props: one room's scores
      ProtectedRoute.jsx     only logged-in users
    pages/
      Login.jsx  Signup.jsx  Dashboard.jsx  Rooms.jsx  Scorecard.jsx
```

### React test checklist
1. Open `/app/signup`, create an account → redirected to `/app/login`.
2. Log in → Dashboard shows your name, stats, avatar/initials and the Daily Challenge.
3. Answer the challenge before the 20-second timer ends → +10 coins for a right answer.
4. Rooms → locked rooms show the score needed; "Start Room" opens the original game.
5. Finish a game → Scorecard page → "Send Scorecard" (needs SMTP in `.env`).
6. Refresh on `/app/rooms` → still logged in (token checked with `GET /api/auth/me`).

### Known limits
- Coins live in React state only (reset on refresh); they are not saved in MongoDB.
- Leaderboard, Profile, Admin and the game room are still the original HTML pages.
- After finishing a room, the original game returns to `rooms.html` (the old page); use the navbar or `/app/rooms` to go back to React.
## 10. React Concepts Used in the Frontend

The React frontend demonstrates the following core React concepts:

### 1. Components
The application is divided into reusable components such as `Navbar`, `RoomCard`, `Timer`, and `ProfileCard`. This makes the code easier to maintain and reuse.

### 2. useState Hook
The `useState` hook manages data that can change over time. It is used in components such as `Timer` and `DailyChallenge` to manage countdowns, coins, and answers.

### 3. useEffect Hook
The `useEffect` hook handles side effects such as starting and cleaning up the countdown timer. It can also be used to perform operations when a component loads or when specific values change.

### 4. Props
Props allow parent components to pass data to child components. For example, `RoomCard` receives room details and the best score through props.

### 5. Context API
The `UserContext` component uses React Context to share authentication information across components. It provides login and logout functionality without passing user data through every component.

### 6. React Router DOM
React Router manages navigation between pages such as Login, Signup, Dashboard, Rooms, and Scorecard without requiring a full page reload.

### 7. React Fragment
The `Navbar` component uses a Fragment to group multiple elements without adding an unnecessary HTML element to the DOM.

### 8. Protected Routes
The `ProtectedRoute` component restricts access to authenticated users. Users who are not logged in cannot access protected pages.

### 9. Forms
The Login and Signup pages provide forms for user authentication. Form input is used to collect credentials and communicate with the backend API.

These concepts make the frontend modular, reusable, and easier to maintain.
