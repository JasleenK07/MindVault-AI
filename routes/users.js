/* ==========================================================================
   routes/users.js - profile name and avatar photo.   Mounted at /api/users
   Uses: Multer (uploadAvatar in middleware.js)
   ========================================================================== */

const router = require("express").Router();
const { body } = require("express-validator");
const { catchErrors, protect, validate, uploadAvatar, looksLikeImage, removeFile, deleteAvatarFile } = require("../middleware");

router.use(protect); // every route below needs a logged-in user

/* ---------------------------------- ROUTES ---------------------------------- */

router.put(
  "/me",
  body("name").trim().isLength({ min: 2, max: 60 }).withMessage("Name must be 2-60 characters."),
  validate,
  catchErrors(updateMe)
);

// Multer runs first (checks file type + size and saves the file), then saveAvatar.
router.post("/me/avatar", uploadAvatar, saveAvatar);
router.delete("/me/avatar", catchErrors(removeAvatar));

/* --------------------------------- HANDLERS --------------------------------- */

// PUT /api/users/me  { name } - change the display name
async function updateMe(req, res) {
  req.user.name = req.body.name;
  await req.user.save();
  res.json({ user: req.user.toPublic() });
}

// POST /api/users/me/avatar  (Multer has already saved the file as req.file)
async function saveAvatar(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: "Choose an image to upload." });

    // Second check: the real file content must be an image, not just the file name.
    if (!looksLikeImage(req.file.path)) {
      removeFile(req.file.path);
      return res.status(400).json({ message: "That file is not a valid image." });
    }

    deleteAvatarFile(req.user.avatarUrl); // remove the previous photo
    req.user.avatarUrl = `/uploads/avatars/${req.file.filename}`;
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  } catch (err) {
    if (req.file) removeFile(req.file.path); // do not keep the new file if saving failed
    next(err);
  }
}

// DELETE /api/users/me/avatar
async function removeAvatar(req, res) {
  deleteAvatarFile(req.user.avatarUrl);
  req.user.avatarUrl = null;
  await req.user.save();
  res.json({ user: req.user.toPublic() });
}

module.exports = router;
