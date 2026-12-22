const express = require("express");

const {
  getMaintenanceStatus,
  updateMaintenance,
  getHeroSettings,
  uploadHeroMedia,
  updateHeroSettings,
} = require("../controllers/settingsController");

const { protect, adminOnly, staffOnly } = require("../middleware/auth");
const { uploadHeroMedia: receiveHeroMedia } = require("../middleware/upload");

const router = express.Router();

// Public — the storefront polls this to know whether to show the
// maintenance page, and it also has to work while maintenance is on.
router.get("/maintenance", getMaintenanceStatus);

// Admin or manager — turn maintenance on/off and set its time window/message.
router.put("/maintenance", protect, staffOnly, updateMaintenance);

router.get("/hero", getHeroSettings);
router.post("/hero/media", protect, adminOnly, receiveHeroMedia, uploadHeroMedia);
router.put("/hero", protect, adminOnly, updateHeroSettings);

module.exports = router;
