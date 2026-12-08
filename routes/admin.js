/* ==========================================================================
   routes/admin.js - user management and story management (admin only).
   Mounted at /api/admin
   Uses: authorization (authorize("admin")) and Multer (uploadStoryFile)
   ========================================================================== */

const router = require("express").Router();
const { body, param } = require("express-validator");
const { User, Progress, GameSession, Game, Run, LeaderboardEntry, Story } = require("../models");
const { catchErrors, protect, authorize, validate, uploadStoryFile, deleteAvatarFile } = require("../middleware");

// Every route below needs a valid token AND the "admin" role.
router.use(protect, authorize("admin"));

/* ---------------------------------- ROUTES ---------------------------------- */

// Users
router.get("/users", catchErrors(listUsers));
router.patch(
  "/users/:id/role",
  param("id").isMongoId(),
  body("role").isIn(["user", "admin"]).withMessage("Role must be user or admin."),
  validate,
  catchErrors(setRole)
);
router.delete("/users/:id", param("id").isMongoId(), validate, catchErrors(deleteUser));

// Stories
router.get("/stories", catchErrors(listStories));
router.post("/stories", catchErrors(createStory));
router.post("/stories/import", uploadStoryFile, catchErrors(importStories));
router.patch("/stories/:id", param("id").isMongoId(), validate, catchErrors(updateStory));
router.delete("/stories/:id", param("id").isMongoId(), validate, catchErrors(deleteStory));

/* ------------------------------ HANDLERS: USERS ------------------------------ */

// GET /api/admin/users
async function listUsers(req, res) {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ users: users.map((u) => u.toPublic()) });
}

// PATCH /api/admin/users/:id/role  { role }
async function setRole(req, res) {
  if (req.params.id === req.user._id.toString()) {
    return res.status(400).json({ message: "You cannot change your own role." });
  }
  const user = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true });
  if (!user) return res.status(404).json({ message: "User not found." });
  res.json({ user: user.toPublic() });
}

// DELETE /api/admin/users/:id - removes the user AND everything that belongs to them
async function deleteUser(req, res) {
  if (req.params.id === req.user._id.toString()) {
    return res.status(400).json({ message: "You cannot delete your own account here." });
  }
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return res.status(404).json({ message: "User not found." });

  deleteAvatarFile(user.avatarUrl);
  await Promise.all([
    Progress.deleteMany({ user: user._id }),
    GameSession.deleteMany({ user: user._id }),
    Game.deleteMany({ user: user._id }),
    Run.deleteMany({ user: user._id }),
    LeaderboardEntry.deleteMany({ user: user._id }),
  ]);
  res.json({ ok: true });
}

/* ----------------------------- HANDLERS: STORIES ----------------------------- */

const STORY_TEXT_FIELDS = [
  "title", "tagline", "objective", "calibrateLine", "lock1Line",
  "chamberLine", "lock2Line", "revelationLine", "revelationLede", "escapeLine",
];

// Stories are shown with innerHTML in the game, so angle brackets are removed (stops XSS).
function cleanText(value) {
  return String(value == null ? "" : value).replace(/[<>]/g, "").trim();
}

// "My Story!" -> "my-story"
function makeSlug(text) {
  return cleanText(text).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
}

// Copies only the allowed fields from the request and cleans them.
function sanitizeStory(input) {
  const story = {};
  STORY_TEXT_FIELDS.forEach((field) => {
    if (input[field] !== undefined) story[field] = cleanText(input[field]);
  });
  if (input.slug !== undefined) story.slug = makeSlug(input.slug);
  if (Array.isArray(input.intro)) story.intro = input.intro.map(cleanText).filter(Boolean);
  if (input.active !== undefined) story.active = !!input.active;
  return story;
}

// Same as sanitizeStory, and creates the slug from the title when no slug was sent.
function sanitizeNewStory(input) {
  const story = sanitizeStory(input);
  if (!story.slug && story.title) story.slug = makeSlug(story.title);
  return story;
}

// GET /api/admin/stories
async function listStories(req, res) {
  res.json({ stories: await Story.find().sort({ createdAt: 1 }) });
}

// POST /api/admin/stories
async function createStory(req, res) {
  const story = await Story.create(sanitizeNewStory(req.body));
  res.status(201).json({ story });
}

// PATCH /api/admin/stories/:id
async function updateStory(req, res) {
  const story = await Story.findByIdAndUpdate(req.params.id, sanitizeStory(req.body), {
    new: true,
    runValidators: true,
  });
  if (!story) return res.status(404).json({ message: "Story not found." });
  res.json({ story });
}

// DELETE /api/admin/stories/:id
async function deleteStory(req, res) {
  const story = await Story.findByIdAndDelete(req.params.id);
  if (!story) return res.status(404).json({ message: "Story not found." });
  res.json({ ok: true });
}

// POST /api/admin/stories/import  (Multer put the uploaded .json file in req.file.buffer)
// The file must contain an array of story objects. A story with an existing slug is updated.
async function importStories(req, res) {
  if (!req.file) return res.status(400).json({ message: "Attach a .json file." });

  let list;
  try {
    list = JSON.parse(req.file.buffer.toString("utf8"));
  } catch (e) {
    return res.status(400).json({ message: "File is not valid JSON." });
  }
  if (!Array.isArray(list) || !list.length || list.length > 50) {
    return res.status(400).json({ message: "JSON must be an array of 1-50 stories." });
  }

  let imported = 0;
  for (const item of list) {
    const data = sanitizeNewStory(item || {});
    if (!data.slug) continue; // cannot import a story without a slug or title

    const existing = await Story.findOne({ slug: data.slug });
    if (existing) {
      Object.assign(existing, data);
      await existing.save();
    } else {
      await Story.create(data);
    }
    imported += 1;
  }
  res.json({ imported });
}

module.exports = router;
