/* ==========================================================================
   routes/auth.js - register, login, "who am I".   Mounted at /api/auth
   Uses: bcrypt (in models.js), JWT (signToken / protect in middleware.js)
   ========================================================================== */

const router = require("express").Router();
const { body } = require("express-validator");
const { User, Progress } = require("../models");
const { ROLES } = require("../config");
const { catchErrors, signToken, protect, validate, authLimiter } = require("../middleware");

// Validation rule shared by register and login. normalizeEmail makes "A@X.com" and "a@x.com" the same.
const emailRule = body("email")
  .trim()
  .isEmail().withMessage("Enter a valid email address.")
  .normalizeEmail({ gmail_remove_dots: false });

/* ---------------------------------- ROUTES ---------------------------------- */

router.post(
  "/register",
  authLimiter,
  body("name").trim().isLength({ min: 2, max: 60 }).withMessage("Name must be 2-60 characters."),
  emailRule,
  body("password").isLength({ min: 6, max: 128 }).withMessage("Password must be at least 6 characters."),
  validate,
  catchErrors(register)
);

router.post(
  "/login",
  authLimiter,
  emailRule,
  body("password").notEmpty().withMessage("Enter your password."),
  validate,
  catchErrors(login)
);

router.get("/me", protect, me);

/* --------------------------------- HANDLERS --------------------------------- */

// POST /api/auth/register  { name, email, password }
async function register(req, res) {
  const { name, email, password } = req.body;

  if (await User.findOne({ email: email.toLowerCase() })) {
    return res.status(409).json({ message: "An account with this email already exists." });
  }

  // The role is decided by the server only - it is never taken from the request body.
  const isAdmin = process.env.ADMIN_EMAIL && email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase();

  const user = await User.create({
    name,
    email,
    password, // hashed by the pre-save hook in models.js
    role: isAdmin ? ROLES.ADMIN : ROLES.USER,
  });
  await Progress.create({ user: user._id });

  res.status(201).json({ token: signToken(user), user: user.toPublic() });
}

// POST /api/auth/login  { email, password }
async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select("+password");

  // Same message for "no such user" and "wrong password", so attackers cannot find out which emails exist.
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ message: "Invalid email or password." });
  }
  res.json({ token: signToken(user), user: user.toPublic() });
}

// GET /api/auth/me  (protected) - protect() already loaded the user into req.user
function me(req, res) {
  res.json({ user: req.user.toPublic() });
}

module.exports = router;
