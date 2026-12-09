# MindVault AI

**An interactive, multi-room escape-room application with user accounts, persistent game progress, score-based room unlocking, leaderboards, and a React-based dashboard.**

MindVault AI combines an original HTML, CSS, and JavaScript escape-room experience with a Node.js/Express backend and MongoDB database. It also includes a React frontend built with Vite for authentication and selected player-facing screens.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Application Architecture](#application-architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Configuration](#environment-configuration)
  - [Database Setup](#database-setup)
  - [Seed the Database](#seed-the-database)
  - [Run the Application](#run-the-application)
- [Frontend Options](#frontend-options)
- [Game Flow and Scoring](#game-flow-and-scoring)
- [API Reference](#api-reference)
- [Security and Validation](#security-and-validation)
- [Email Scorecards](#email-scorecards)
- [Testing Checklist](#testing-checklist)
- [Known Limitations](#known-limitations)
- [Future Improvements](#future-improvements)

---

## Overview

MindVault AI is an escape-room game in which players solve puzzles across three rooms. Players create an account, sign in, complete rooms, earn scores, and unlock subsequent rooms by meeting configurable score thresholds.

The application uses MongoDB to persist user profiles, stories, game sessions, attempts, and leaderboard information. An Express API handles authentication, game operations, scoring, and administrative functionality.

Two frontend experiences are available:

- **React application (`client/`)** — authentication, dashboard, rooms overview, and scorecard screens.
- **Original game interface (`public/`)** — the existing HTML/CSS/JavaScript pages, including the escape-room gameplay.

Both frontends communicate with the same backend and use the same authentication token and user data keys.

## Features

### Player experience

- User registration, login, and authenticated sessions.
- Dashboard with player information and game statistics.
- Three-room escape-room experience.
- Persistent game sessions with resume support.
- Dynamic story selection to provide variety between attempts.
- Score-based room unlocking.
- Room retries when the required score is not achieved.
- Game history and scorecards.
- Leaderboard.
- Profile updates and avatar uploads.
- Optional scorecard delivery by email.
- React Daily Challenge with a countdown and in-session coin rewards.

### Administration

- Role-based admin access.
- Admin user-management endpoints.
- Story management and JSON story import.
- Restricted administrative routes.

### Backend capabilities

- REST API built with Express.
- MongoDB persistence through Mongoose.
- Password hashing with bcrypt.
- JWT-based authentication and authorization.
- Request validation and rate limiting.
- File-upload validation with Multer.
- Scorecard email delivery through Nodemailer.

---

## Technology Stack

| Area | Technologies |
|---|---|
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JSON Web Tokens (JWT), bcrypt |
| Frontend | HTML, CSS, JavaScript |
| React frontend | React, Vite, React Router DOM |
| File uploads | Multer |
| Email | Nodemailer |
| API communication | Fetch API, JSON |
| Development | npm, Visual Studio Code |

---

## Application Architecture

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

The React interface and original frontend are separate client applications. They share the Express backend, database, and authentication mechanism. The React **Start Room** action opens the original gameplay page.

---

## Project Structure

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

## Getting Started

### Prerequisites

- **Node.js 18 or later**
- **npm**
- **MongoDB Community Server** (local) or a MongoDB Atlas cluster
- **Git** (optional, for cloning the repository)

### Installation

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

### Environment Configuration

Create a `.env` file in the project root by copying the example.

**Windows Command Prompt:**

```bat
copy .env.example .env
```

**macOS / Linux:**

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

### Database Setup

You can use either a local MongoDB installation or MongoDB Atlas.

#### Option A: Local MongoDB

1. Install MongoDB Community Server.
2. Start the MongoDB service.
3. Keep the following connection string in `.env`:

   ```env
   MONGO_URI=mongodb://127.0.0.1:27017/mindvault
   ```

MongoDB creates the database and collections when the application first writes data.

#### Option B: MongoDB Atlas

1. Create a cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user under **Database Access**.
3. Configure **Network Access** to allow your development IP address.
4. Select **Connect → Drivers** and copy the connection string.
5. Replace the username and password placeholders, and specify the `mindvault` database.

Add the resulting connection string as `MONGO_URI` in `.env`.

### Seed the Database

Run the seed script to insert the initial stories:

```bash
npm run seed
```

The seed script is safe to run again; it adds missing seed stories rather than duplicating existing ones.

### Run the Application

#### Option 1: Development mode

Open two terminals in the project root.

**Terminal 1 — start the backend:**

```bash
npm run dev
```

**Terminal 2 — start the React development server:**

```bash
npm run client:dev
```

Open the React application:

```text
http://localhost:5173/app/
```

The React development server uses Vite's proxy to communicate with the backend.

#### Option 2: Serve the built React application through Express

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

## Frontend Options

### React frontend

The React application provides the following screens:

| Route | Page | Access |
|---|---|---|
| `/app/login` | Login | Public |
| `/app/signup` | Signup | Public |
| `/app/dashboard` | Dashboard | Authenticated |
| `/app/rooms` | Rooms | Authenticated |
| `/app/scorecard/:gameId` | Scorecard | Authenticated |

The React frontend demonstrates reusable components, React Hooks, Context API, props, forms, and client-side routing.

### Original gameplay frontend

The escape-room gameplay remains implemented in the original HTML/CSS/JavaScript frontend under `public/`. The React Rooms page opens this gameplay experience when the player starts a room.

Both frontends use the same backend API and authentication data. Logging in through the React application also makes the session available to the original game interface.

---

## Game Flow and Scoring

A game consists of three rooms. Each room has its own session and score.

1. **Room 1** is available when a new game begins.
2. **Room 2** unlocks when the Room 1 score meets `ROOM1_MIN_SCORE_TO_UNLOCK_ROOM2`.
3. **Room 3** unlocks when the Room 2 score meets `ROOM2_MIN_SCORE_TO_UNLOCK_ROOM3`.
4. If a player does not meet a room's score threshold, they can retry that room within the same game.
5. The best attempt for each room is used in the game's total score.
6. Players can resume an unfinished game and continue an unfinished room session.

### Story selection

Each new room session selects a story the player has not previously seen, where possible. The selected story is stored with the session, so resuming a session preserves its story and clues. After the available stories have been used, the selection cycle restarts.

### Scorecard

The scorecard includes:

- Overall game score.
- Individual room scores.
- Completion time.
- Hint usage.
- Game status.

Game statuses include **In progress**, **Completed**, and **Incomplete**.

The room score is calculated by `computePerformanceScore()` in `routes/game.js`. The game total uses the sum of the best scores from the three rooms.

---

## API Reference

All endpoints are served under `/api`.

### Authentication

| Method | Endpoint | Access |
|---|---|---|
| `POST` | `/api/auth/register` | Public |
| `POST` | `/api/auth/login` | Public |
| `GET` | `/api/auth/me` | Authenticated |

### User Profile

| Method | Endpoint | Access |
|---|---|---|
| `PUT` | `/api/users/me` | Authenticated |
| `POST` | `/api/users/me/avatar` | Authenticated |
| `DELETE` | `/api/users/me/avatar` | Authenticated |

### Game and Sessions

| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/api/game/progress` | Authenticated |
| `POST` | `/api/game/sessions` | Authenticated |
| `PUT` | `/api/game/sessions/:id/state` | Authenticated |
| `POST` | `/api/game/sessions/:id/complete` | Authenticated |
| `DELETE` | `/api/game/history/:id` | Owner |
| `GET` | `/api/game/games` | Authenticated |
| `POST` | `/api/game/games` | Authenticated |
| `GET` | `/api/game/games/:id` | Owner |
| `POST` | `/api/game/games/:id/finish` | Owner |
| `POST` | `/api/game/games/:id/scorecard/email` | Owner; rate limited |

### Leaderboard

| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/api/leaderboard?sortBy=&roomId=` | Authenticated |

### Administration

| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/api/admin/users...` | Admin |
| `PATCH` | `/api/admin/users...` | Admin |
| `DELETE` | `/api/admin/users...` | Admin |
| `GET` | `/api/admin/stories...` | Admin |
| `POST` | `/api/admin/stories...` | Admin |
| `PATCH` | `/api/admin/stories...` | Admin |
| `DELETE` | `/api/admin/stories...` | Admin |
| `POST` | `/api/admin/stories/import` | Admin |

For exact request and response payloads, refer to the corresponding route files in `routes/`.

---

## Security and Validation

The backend includes several security and validation measures:

- **Password hashing:** passwords are hashed using bcrypt before storage.
- **JWT authentication:** protected endpoints require a valid bearer token.
- **Role-based authorization:** administrative endpoints require the admin role.
- **Request validation:** incoming data is validated before processing.
- **Rate limiting:** selected endpoints, including authentication and scorecard email, are rate limited.
- **Avatar upload validation:** JPG, PNG, and WEBP images are accepted, with a 2 MB size limit and file-signature validation.
- **Story import validation:** admin story imports accept JSON files with a 256 KB size limit.
- **Error handling:** centralized not-found and error-handling middleware manages API errors.

The admin account is determined by the email configured in `ADMIN_EMAIL` (default: `admin@mindvault.local`). Register through the application using that email to receive the admin role.

---

## Email Scorecards

MindVault AI can send a formatted scorecard email for a finished game. Configure SMTP settings in `.env` to enable this feature:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your.address@gmail.com
SMTP_PASS=your_google_app_password
MAIL_FROM=MindVault AI <your.address@gmail.com>
```

For Gmail, use an App Password rather than your normal account password. SMTP configuration is optional: the game remains usable without it, but the email endpoint will report that email sending is not configured.

Restart the backend after changing environment variables.

---

## Testing Checklist

### Player flows

- [ ] Register a new account and log in.
- [ ] Confirm the dashboard loads player information and statistics.
- [ ] Start Room 1 and complete its puzzles.
- [ ] Confirm Room 2 unlocks only after the required score is achieved.
- [ ] Confirm Room 3 follows the configured Room 2 threshold.
- [ ] Retry a room when the score is below its threshold.
- [ ] Refresh during an unfinished session and confirm it can be resumed.
- [ ] Confirm a new session can select a different story.
- [ ] Open game history and review previous scorecards.
- [ ] Finish a game and verify the scorecard totals.
- [ ] Test scorecard email after configuring SMTP.

### Profile and administration

- [ ] Upload a valid PNG/JPG/WEBP avatar.
- [ ] Confirm unsupported file types and files larger than 2 MB are rejected.
- [ ] Register using the configured `ADMIN_EMAIL`.
- [ ] Confirm an admin can access the admin area.
- [ ] Confirm a normal user cannot access admin-only endpoints.
- [ ] Import a valid story JSON file as an admin.

### React frontend

- [ ] Open `/app/signup` and create an account.
- [ ] Log in and confirm the dashboard appears.
- [ ] Complete the Daily Challenge before its timer expires.
- [ ] Open the Rooms page and confirm room lock states.
- [ ] Start a room and confirm the original game opens.
- [ ] Refresh a protected React page and confirm authentication is restored.

---

## Known Limitations

- The JWT is stored in `localStorage`. An `httpOnly` cookie-based approach with appropriate CSRF protection would provide stronger protection against token theft through XSS.
- Puzzle answers are checked in the browser in the original gameplay implementation. The server calculates and stores time and score, but client-side answer checking means a determined user could submit manipulated puzzle results.
- Daily Challenge coins are held in React state and reset when the page is refreshed; they are not persisted in MongoDB.
- The leaderboard, profile, admin interface, and game room continue to use the original HTML pages rather than React screens.
- Email scorecards require SMTP configuration.
- The React application is a frontend for selected screens; the escape-room gameplay itself still uses the original JavaScript game engine.

---

## Future Improvements

Potential areas for further development include:

- Move puzzle-answer validation to the backend.
- Store Daily Challenge coins and related activity in MongoDB.
- Migrate the remaining profile, leaderboard, and admin screens to React.
- Use secure, HTTP-only cookies for authentication with CSRF protection.
- Add automated unit and integration tests for API routes and game logic.
- Add deployment configuration and production monitoring.

---

## License

No license information is specified in this repository. Add a `LICENSE` file if you intend to distribute the project under an open-source license.

---

**Repository:** [JasleenK07/MindVault-AI](https://github.com/JasleenK07/MindVault-AI)
