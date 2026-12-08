/* ==========================================================================
   middleware.js - every Express middleware in one place.
   A middleware is a function (req, res, next) that runs BEFORE the route
   handler. It either rejects the request or calls next() to continue.

     1. catchErrors      - sends errors from async handlers to errorHandler
     2. JWT AUTH         - signToken(), protect (login check), authorize (role check)
     3. validate         - returns 400 when express-validator found a problem
     4. RATE LIMITERS    - slow down brute force and e-mail spam
     5. MULTER UPLOADS   - avatar images and the admin story .json file
     6. notFound / errorHandler - one JSON error format for the whole API
   ========================================================================== */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const { validationResult } = require("express-validator");
const { User } = require("./models");

/* ---------------------------------------------------------------------------
   1. catchErrors
   Express 4 does not catch errors thrown inside async functions by itself.
   Wrapping a handler with catchErrors() sends any error to next(err), which
   ends up in errorHandler() at the bottom of this file.
   --------------------------------------------------------------------------- */
const catchErrors = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

/* ---------------------------------------------------------------------------
   2. JWT AUTHENTICATION + AUTHORIZATION
   --------------------------------------------------------------------------- */

// Creates the token that is sent to the browser after register / login.
function signToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

/* AUTHENTICATION - "who are you?"
   Reads the header "Authorization: Bearer <token>", checks the JWT signature
   and expiry, then loads the user from MongoDB (so a deleted user or a changed
   role is noticed immediately). On success the user is available as req.user. */
const protect = catchErrors(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Not authenticated. Please log in." });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    const message = err.name === "TokenExpiredError" ? "Session expired. Please log in again." : "Invalid token.";
    return res.status(401).json({ message });
  }

  const user = await User.findById(payload.id);
  if (!user) return res.status(401).json({ message: "Account no longer exists." });

  req.user = user;
  next();
});

/* AUTHORIZATION - "are you allowed to do this?"  Always used AFTER protect.
   Example: router.use(protect, authorize("admin")) */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission to do that." });
    }
    next();
  };
}

/* ---------------------------------------------------------------------------
   3. validate
   Put it after a list of express-validator rules. Replies 400 with the first error.
   --------------------------------------------------------------------------- */
function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const first = result.array()[0];
  res.status(400).json({ message: first.msg, field: first.path });
}

/* ---------------------------------------------------------------------------
   4. RATE LIMITERS (express-rate-limit)
   --------------------------------------------------------------------------- */

// Register + login share this limit (slows down password guessing).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Try again in a few minutes." },
});

// Scorecard e-mails: max 5 per 15 minutes for each logged-in user.
const scorecardLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user._id.toString(), // works because protect() runs first
  message: { message: "Too many scorecard emails. Try again in a few minutes." },
});

/* ---------------------------------------------------------------------------
   5. MULTER FILE UPLOADS
   --------------------------------------------------------------------------- */

const AVATAR_DIR = path.join(__dirname, "uploads", "avatars");
fs.mkdirSync(AVATAR_DIR, { recursive: true });

const MAX_AVATAR_BYTES = (Number(process.env.MAX_AVATAR_MB) || 2) * 1024 * 1024;

// Allowed avatar types: the mimetype AND the file extension must both match.
const IMAGE_TYPES = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

// Avatars are saved on disk. The client's file name is never trusted:
// we use a random name and keep only the (already checked) extension.
const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, AVATAR_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomBytes(16).toString("hex")}${ext}`);
  },
});

function avatarFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExts = IMAGE_TYPES[file.mimetype];
  if (!allowedExts || !allowedExts.includes(ext)) {
    const err = new Error("Only JPG, PNG or WEBP images are allowed.");
    err.status = 400;
    return cb(err);
  }
  cb(null, true);
}

// Middleware for POST /api/users/me/avatar (form field name: "avatar")
const uploadAvatar = multer({
  storage: avatarStorage,
  fileFilter: avatarFilter,
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
}).single("avatar");

/* Real content check: the first bytes of the file ("magic numbers") must match
   an image format. This stops someone renaming malware.exe to photo.png. */
function looksLikeImage(filePath) {
  const fd = fs.openSync(filePath, "r");
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);

  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP";
  return isJpeg || isPng || isWebp;
}

function removeFile(filePath) {
  fs.unlink(filePath, () => {});
}

// Deletes an old avatar file. Only the file NAME is used, so it can never
// delete anything outside the avatars folder.
function deleteAvatarFile(avatarUrl) {
  if (!avatarUrl) return;
  removeFile(path.join(AVATAR_DIR, path.basename(avatarUrl)));
}

// Middleware for POST /api/admin/stories/import (form field name: "stories").
// The .json file is kept in memory (max 256 KB) - it is never written to disk.
const uploadStoryFile = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const okType = ["application/json", "text/json"].includes(file.mimetype);
    if (!okType || ext !== ".json") {
      const err = new Error("Only .json files are allowed.");
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
  limits: { fileSize: 256 * 1024, files: 1 },
}).single("stories");

/* ---------------------------------------------------------------------------
   6. notFound + errorHandler
   --------------------------------------------------------------------------- */
function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Every error in the app ends up here and becomes a clean JSON response.
// (Express recognises an error handler by its 4 parameters.)
function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === "LIMIT_FILE_SIZE";
    return res.status(tooBig ? 413 : 400).json({ message: tooBig ? "File is too large." : `Upload error: ${err.message}` });
  }
  if (err.name === "ValidationError") {
    return res.status(400).json({ message: Object.values(err.errors)[0].message }); // Mongoose validation
  }
  if (err.name === "CastError") {
    return res.status(400).json({ message: "Invalid id." });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: "That value already exists." }); // MongoDB duplicate key
  }

  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    message: status >= 500 && process.env.NODE_ENV === "production" ? "Server error." : err.message,
  });
}

module.exports = {
  catchErrors,
  signToken,
  protect,
  authorize,
  validate,
  authLimiter,
  scorecardLimiter,
  uploadAvatar,
  uploadStoryFile,
  looksLikeImage,
  removeFile,
  deleteAvatarFile,
  notFound,
  errorHandler,
};
