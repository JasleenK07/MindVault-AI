/* ==========================================================================
   server.js - starts the app.
   Order of things: load .env -> check JWT secret -> set up middleware ->
   mount the API routes -> serve the frontend -> connect to MongoDB -> listen.
   ========================================================================== */

require("dotenv").config(); // must stay first: loads the values from .env into process.env

const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");

const { connectDB } = require("./models");
const { notFound, errorHandler } = require("./middleware");

const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const gameRoutes = require("./routes/game");
const leaderboardRoutes = require("./routes/leaderboard");
const adminRoutes = require("./routes/admin");

// Refuse to start without a strong JWT secret (the secret itself lives only in .env).
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error("JWT_SECRET is missing or too short. Set it in .env (see .env.example).");
  process.exit(1);
}

const app = express();

/* ---------- security + utility middleware ---------- */

// helmet adds security headers. The Content-Security-Policy only allows what the pages really use:
// our own files, Google Fonts, and the Open Trivia DB API.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'", "https://opentdb.com"],
        // helmet adds this by default, but it breaks plain-http localhost in some browsers
        upgradeInsecureRequests: null,
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// CORS: only the origins listed in CORS_ORIGINS (.env) may call the API from another website.
const extraOrigins = (process.env.CORS_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: extraOrigins.length ? extraOrigins : false }));

app.use(express.json({ limit: "200kb" })); // read JSON request bodies (max 200 KB)
if (process.env.NODE_ENV !== "test") app.use(morgan("dev")); // request log

/* ---------- API routes ---------- */
app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/game", gameRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", notFound); // any other /api/... URL -> JSON 404

/* ---------- uploaded avatars + the frontend (public/) ---------- */
app.use("/uploads", express.static(path.join(__dirname, "uploads"), { dotfiles: "deny" }));
app.use(express.static(path.join(__dirname, "public")));

/* ---------- React frontend (client/, built with Vite) ----------
   After "npm run build:client" the React app is in client/dist and is served at /app.
   Any /app/... URL (like /app/dashboard) returns index.html so React Router can show the page. */
const reactBuild = path.join(__dirname, "client", "dist");
app.use("/app", express.static(reactBuild));
app.get("/app/*", (req, res, next) => {
  res.sendFile(path.join(reactBuild, "index.html"), (err) => {
    if (err) next(); // the React app has not been built yet
  });
});

app.use(errorHandler); // must be last

/* ---------- start ---------- */
const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => app.listen(PORT, () => console.log(`MindVault AI running at http://localhost:${PORT}`)))
  .catch((err) => {
    console.error("Startup failed:", err.message);
    process.exit(1);
  });
