MindVault AI
An interactive, multi-room escape-room application with user accounts, persistent game progress, score-based room unlocking, leaderboards, and a React-based dashboard.
MindVault AI combines an original HTML, CSS, and JavaScript escape-room experience with a Node.js/Express backend and MongoDB database. It also includes a React frontend built with Vite for authentication and selected player-facing screens.
---
Table of Contents
Overview
Features
Technology Stack
Application Architecture
Project Structure
Getting Started
Prerequisites
Installation
Environment Configuration
Database Setup
Seed the Database
Run the Application
Frontend Options
Game Flow and Scoring
API Reference
Security and Validation
Email Scorecards
Testing Checklist
Known Limitations
Future Improvements
---
Overview
MindVault AI is an escape-room game in which players solve puzzles across three rooms. Players create an account, sign in, complete rooms, earn scores, and unlock subsequent rooms by meeting configurable score thresholds.
The application uses MongoDB to persist user profiles, stories, game sessions, attempts, and leaderboard information. An Express API handles authentication, game operations, scoring, and administrative functionality.
Two frontend experiences are available:
React application (`client/`) — authentication, dashboard, rooms overview, and scorecard screens.
Original game interface (`public/`) — the existing HTML/CSS/JavaScript pages, including the escape-room gameplay.
Both frontends communicate with the same backend and use the same authentication token and user data keys.
Features
Player experience
User registration, login, and authenticated sessions.
Dashboard with player information and game statistics.
Three-room escape-room experience.
Persistent game sessions with resume support.
Dynamic story selection to provide variety between attempts.
Score-based room unlocking.
Room retries when the required score is not achieved.
Game history and scorecards.
Leaderboard.
Profile updates and avatar uploads.
Optional scorecard delivery by email.
React Daily Challenge with a countdown and in-session coin rewards.
Administration
Role-based admin access.
Admin user-management endpoints.
Story management and JSON story import.
Restricted administrative routes.
Backend capabilities
REST API built with Express.
MongoDB persistence through Mongoose.
Password hashing with bcrypt.
JWT-based authentication and authorization.
Request validation and rate limiting.
File-upload validation with Multer.
Scorecard email delivery through Nodemailer.
---
Technology Stack
Area	Technologies
Backend	Node.js, Express.js
Database	MongoDB, Mongoose
Authentication	JSON Web Tokens (JWT), bcrypt
Frontend	HTML, CSS, JavaScript
React frontend	React, Vite, React Router DOM
File uploads	Multer
Email	Nodemailer
API communication	Fetch API, JSON
Development	npm, Visual Studio Code
---
Application Architecture
```text
                         ┌─────────────────────────┐
                         │        Player           │
                         └────────────┬────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │                                   │
          ┌─────────▼─────────┐               ┌─────────▼─────────┐
          │   React Frontend  │               │ Original Frontend│
          │   client/         │               │ public/          │
          │   Vite + React    │               │ HTML/CSS/JS       │
          └─────────┬─────────┘               └─────────┬─────────┘
                    │                                   │
                    └─────────────────┬─────────────────┘
                                      │ HTTP / JSON
                            ┌─────────▼─────────┐
                            │  Express REST API │
                            │     server.js     │
                            └─────────┬─────────┘
                                      │
                   ┌──────────────────┼──────────────────┐
                   │                  │                  │
          ┌────────▼────────┐ ┌───────▼────────┐ ┌──────▼───────┐
          │ Authentication  │ │ Game and Score │ │ Admin and   │
          │ and User Routes │ │ Routes         │ │ Story Routes│
          └────────┬────────┘ └───────┬────────┘ └──────┬───────┘
                   │                  │                 │
                   └──────────────────┼─────────────────┘
                                      │
                            ┌─────────▼─────────┐
                            │ MongoDB Database │
                            │   Mongoose       │
                            └───────────────────┘
```
The React interface and original frontend are separate client applications. They share the Express backend, database, and authentication mechanism. The React Start Room action opens the original gameplay page.
---
Project Structure
```text
mindvault-ai/
│
├── server.js                 # Express application entry point
├── config.js                 # Room settings, roles, and score thresholds
├── models.js                 # MongoDB connection and Mongoose schemas
├── middleware.js             # Authentication, authorization, validation,
│                             # rate limiting, uploads, and error handling
├── email.js                  # Nodemailer configuration and scorecard email
├── routes/
│   ├── auth.js               # Registration, login, and current-user routes
│   ├── users.js              # Profile and avatar routes
│   ├── game.js               # Rooms, sessions, games, scoring, and scorecards
│   ├── leaderboard.js        # Leaderboard routes
│   └── admin.js              # Admin user and story-management routes
├── seed/
│   ├── seed.js               # Database seeding script
│   ├── stories.json          # Seed stories
│   └── sample-import.json    # Example story-import file
├── uploads/
│   └── avatars/              # Uploaded profile images
├── public/                   # Original HTML, CSS, and JavaScript frontend
│   ├── room.html             # Escape-room gameplay page
│   └── js/
│       ├── app.js
│       ├── auth.js
│       ├── game.js
│       ├── dashboard.js
│       └── admin.js
├── client/                   # React + Vite frontend
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── api.js
│       ├── react.css
│       ├── context/
│       │   └── UserContext.jsx
│       ├── components/
│       │   ├── Navbar.jsx
│       │   ├── RoomCard.jsx
│       │   ├── Timer.jsx
│       │   ├── DailyChallenge.jsx
│       │   ├── ProfileCard.jsx
│       │   ├── UserAvatar.jsx
│       │   ├── ScoreRow.jsx
│       │   └── ProtectedRoute.jsx
│       └── pages/
│           ├── Login.jsx
│           ├── Signup.jsx
│           ├── Dashboard.jsx
│           ├── Rooms.jsx
│           └── Scorecard.jsx
├── .env.example              # Environment variable template
├── .gitignore
└── package.json
```
---
Getting Started
Prerequisites
Node.js 18 or later
npm
MongoDB Community Server (local) or a MongoDB Atlas cluster
Git (optional, for cloning the repository)
Installation
Clone the repository and move into the project directory:
```bash
git clone https://github.com/JasleenK07/MindVault-AI.git
cd MindVault-AI
```
Install the backend dependencies:
```bash
npm install
```
Install the React frontend dependencies:
```bash
npm run client:install
```
Environment Configuration
Create a `.env` file in the project root by copying the example.
Windows Command Prompt:
```bat
copy .env.example .env
```
macOS / Linux:
```bash
cp .env.example .env
```
Open `.env` and configure the required values. At minimum, set a strong `JWT_SECRET` and a valid `MONGO_URI`.
Generate a random JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Example local configuration:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/mindvault
JWT_SECRET=replace_with_a_long_random_secret
ADMIN_EMAIL=admin@mindvault.local

ROOM1_MIN_SCORE_TO_UNLOCK_ROOM2=40
ROOM2_MIN_SCORE_TO_UNLOCK_ROOM3=50
```
Keep `.env` private. It contains secrets and must never be committed to Git or shared publicly.
Database Setup
You can use either a local MongoDB installation or MongoDB Atlas.
Option A: Local MongoDB
Install MongoDB Community Server.
Start the MongoDB service.
Keep the following connection string in `.env`:
```env
   MONGO_URI=mongodb://127.0.0.1:27017/mindvault
   ```
MongoDB creates the database and collections when the application first writes data.
Option B: MongoDB Atlas
Create a cluster in MongoDB Atlas.
Create a database user under Database Access.
Configure Network Access to allow your development IP address.
Select Connect → Drivers and copy the connection string.
Replace the username and password placeholders, and specify the `mindvault` database.
Add the resulting connection string as `MONGO_URI` in `.env`.
Seed the Database
Run the seed script to insert the initial stories:
```bash
npm run seed
```
The seed script is safe to run again; it adds missing seed stories rather than duplicating existing ones.
Run the Application
Option 1: Development mode
Open two terminals in the project root.
Terminal 1 — start the backend:
```bash
npm run dev
```
Terminal 2 — start the React development server:
```bash
npm run client:dev
```
Open the React application:
```text
http://localhost:5173/app/
```
The React development server uses Vite's proxy to communicate with the backend.
Option 2: Serve the built React application through Express
Build the React frontend:
```bash
npm run build:client
```
Start the backend:
```bash
npm start
```
Open:
```text
http://localhost:5000/app/
```
The Express server also serves the original frontend.
---
Frontend Options
React frontend
The React application provides the following screens:
Route	Page	Access
`/app/login`	Login	Public
`/app/signup`	Signup	Public
`/app/dashboard`	Dashboard	Authenticated
`/app/rooms`	Rooms	Authenticated
`/app/scorecard/:gameId`	Scorecard	Authenticated
The React frontend demonstrates reusable components, React Hooks, Context API, props, forms, and client-side routing.
Original gameplay frontend
The escape-room gameplay remains implemented in the original HTML/CSS/JavaScript frontend under `public/`. The React Rooms page opens this gameplay experience when the player starts a room.
Both frontends use the same backend API and authentication data. Logging in through the React application also makes the session available to the original game interface.
---
Game Flow and Scoring
A game consists of three rooms. Each room has its own session and score.
Room 1 is available when a new game begins.
Room 2 unlocks when the Room 1 score meets `ROOM1_MIN_SCORE_TO_UNLOCK_ROOM2`.
Room 3 unlocks when the Room 2 score meets `ROOM2_MIN_SCORE_TO_UNLOCK_ROOM3`.
If a player does not meet a room's score threshold, they can retry that room within the same game.
The best attempt for each room is used in the game's total score.
Players can resume an unfinished game and continue an unfinished room session.
Story selection
Each new room session selects a story the player has not previously seen, where possible. The selected story is stored with the session, so resuming a session preserves its story and clues. After the available stories have been used, the selection cycle restarts.
Scorecard
The scorecard includes:
Overall game score.
Individual room scores.
Completion time.
Hint usage.
Game status.
Game statuses include In progress, Completed, and Incomplete.
The room score is calculated by `computePerformanceScore()` in `routes/game.js`. The game total uses the sum of the best scores from the three rooms.
---
API Reference
All endpoints are served under `/api`.
Authentication
Method	Endpoint	Access
`POST`	`/api/auth/register`	Public
`POST`	`/api/auth/login`	Public
`GET`	`/api/auth/me`	Authenticated
User Profile
Method	Endpoint	Access
`PUT`	`/api/users/me`	Authenticated
`POST`	`/api/users/me/avatar`	Authenticated
`DELETE`	`/api/users/me/avatar`	Authenticated
Game and Sessions
Method	Endpoint	Access
`GET`	`/api/game/progress`	Authenticated
`POST`	`/api/game/sessions`	Authenticated
`PUT`	`/api/game/sessions/:id/state`	Authenticated
`POST`	`/api/game/sessions/:id/complete`	Authenticated
`DELETE`	`/api/game/history/:id`	Owner
`GET`	`/api/game/games`	Authenticated
`POST`	`/api/game/games`	Authenticated
`GET`	`/api/game/games/:id`	Owner
`POST`	`/api/game/games/:id/finish`	Owner
`POST`	`/api/game/games/:id/scorecard/email`	Owner; rate limited
Leaderboard
Method	Endpoint	Access
`GET`	`/api/leaderboard?sortBy=&roomId=`	Authenticated
Administration
Method	Endpoint	Access
`GET`	`/api/admin/users...`	Admin
`PATCH`	`/api/admin/users...`	Admin
`DELETE`	`/api/admin/users...`	Admin
`GET`	`/api/admin/stories...`	Admin
`POST`	`/api/admin/stories...`	Admin
`PATCH`	`/api/admin/stories...`	Admin
`DELETE`	`/api/admin/stories...`	Admin
`POST`	`/api/admin/stories/import`	Admin
For exact request and response payloads, refer to the corresponding route files in `routes/`.
---
Security and Validation
The backend includes several security and validation measures:
Password hashing: passwords are hashed using bcrypt before storage.
JWT authentication: protected endpoints require a valid bearer token.
Role-based authorization: administrative endpoints require the admin role.
Request validation: incoming data is validated before processing.
Rate limiting: selected endpoints, including authentication and scorecard email, are rate limited.
Avatar upload validation: JPG, PNG, and WEBP images are accepted, with a 2 MB size limit and file-signature validation.
Story import validation: admin story imports accept JSON files with a 256 KB size limit.
Error handling: centralized not-found and error-handling middleware manages API errors.
The admin account is determined by the email configured in `ADMIN_EMAIL` (default: `admin@mindvault.local`). Register through the application using that email to receive the admin role.
---
Email Scorecards
MindVault AI can send a formatted scorecard email for a finished game. Configure SMTP settings in `.env` to enable this feature:
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your.address@gmail.com
SMTP_PASS=your_google_app_password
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
