
const express = require("express");

const {
  getReels,
  getAllReels,
  createReel,
  updateReel,
  deleteReel,
} = require("../controllers/reelController");

const { protect, staffOnly } = require("../middleware/auth");
const { uploadReelCover } = require("../middleware/upload");

const router = express.Router();

/*
============================================================
PUBLIC REELS
GET /api/reels
GET /api/reels?section=men
GET /api/reels?section=women
============================================================
*/

router.get("/", getReels);

/*
============================================================
ADMIN + MANAGER REELS
============================================================

GET    /api/reels/admin/all
POST   /api/reels
PUT    /api/reels/:id
PATCH  /api/reels/:id
DELETE /api/reels/:id

All management routes require authentication
and staff authorization.
============================================================
*/

// Get all reels, including inactive reels.
router.get(
  "/admin/all",
  protect,
  staffOnly,
  getAllReels
);

// Add a new reel.
router.post(
  "/",
  protect,
  staffOnly,
  uploadReelCover,
  createReel
);

// Update reel details.
router.put(
  "/:id",
  protect,
  staffOnly,
  uploadReelCover,
  updateReel
);

// Update reel status or cover image.
router.patch(
  "/:id",
  protect,
  staffOnly,
  uploadReelCover,
  updateReel
);

// Delete a reel.
router.delete(
  "/:id",
  protect,
  staffOnly,
  deleteReel
);

module.exports = router;
