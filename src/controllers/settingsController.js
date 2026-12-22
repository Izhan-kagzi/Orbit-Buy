const Settings = require("../models/Settings");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { invalidateMaintenanceCache } = require("../middleware/maintenanceGate");
const { deleteMediaByPaths } = require("../utils/gridfs");

const SETTINGS_KEY = "maintenance";

async function getSettingsDoc() {
  let doc = await Settings.findOne({ key: SETTINGS_KEY });

  if (!doc) {
    doc = await Settings.create({ key: SETTINGS_KEY });
  }

  return doc;
}

// Maintenance is only actually "in effect" when the toggle is on AND we're
// inside whichever half of the window was set (both sides are optional).
function isActive(m) {
  if (!m?.enabled) return false;

  const now = Date.now();

  if (m.startTime && now < new Date(m.startTime).getTime()) return false;
  if (m.endTime && now >= new Date(m.endTime).getTime()) return false;

  return true;
}

function serialize(m) {
  return {
    enabled: Boolean(m?.enabled),
    active: isActive(m),
    startTime: m?.startTime || null,
    endTime: m?.endTime || null,
    message: m?.message || "",
    updatedBy: m?.updatedBy?.name || null,
    serverTime: new Date().toISOString(),
  };
}

// @route GET /api/settings/maintenance (public)
const getMaintenanceStatus = asyncHandler(async (req, res) => {
  const doc = await getSettingsDoc();

  res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.json({ success: true, maintenance: serialize(doc.maintenance) });
});

// @route PUT /api/settings/maintenance (admin or manager)
// body: { enabled?, startTime?, endTime?, message? }
const updateMaintenance = asyncHandler(async (req, res) => {
  const { enabled, startTime, endTime, message } = req.body;

  for (const value of [startTime, endTime]) {
    if (value && Number.isNaN(new Date(value).getTime())) {
      throw new ApiError(400, "Invalid maintenance date/time.");
    }
  }

  const doc = await getSettingsDoc();

  if (typeof enabled !== "undefined") {
    doc.maintenance.enabled = Boolean(enabled);
  }

  if (typeof message !== "undefined") {
    doc.maintenance.message = String(message || "").slice(0, 300);
  }

  if (typeof startTime !== "undefined") {
    doc.maintenance.startTime = startTime ? new Date(startTime) : null;
  }

  if (typeof endTime !== "undefined") {
    doc.maintenance.endTime = endTime ? new Date(endTime) : null;
  }

  if (
    doc.maintenance.startTime &&
    doc.maintenance.endTime &&
    doc.maintenance.endTime <= doc.maintenance.startTime
  ) {
    throw new ApiError(400, "Maintenance end time must be after the start time.");
  }

  // Turning it on with a window that already ended would silently do
  // nothing, so tell staff instead.
  if (
    doc.maintenance.enabled &&
    doc.maintenance.endTime &&
    doc.maintenance.endTime.getTime() <= Date.now()
  ) {
    throw new ApiError(400, "Maintenance end time is already in the past.");
  }

  doc.maintenance.updatedBy = { id: req.user.id, name: req.user.name };

  await doc.save();

  invalidateMaintenanceCache();

  res.json({ success: true, maintenance: serialize(doc.maintenance) });
});

const getHeroSettings = asyncHandler(async (req, res) => {
  const doc = await Settings.findOne({ key: "hero" }).lean();
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.json({ success: true, slides: doc?.heroSlides ?? null });
});

const uploadHeroMedia = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Choose an image or video file.");
  res.status(201).json({
    success: true,
    media: `/uploads/custom/${req.file.filename}`,
    type: String(req.file.mimetype).startsWith("video/") ? "video" : "image",
  });
});

const updateHeroSettings = asyncHandler(async (req, res) => {
  const incoming = req.body?.slides;
  if (!Array.isArray(incoming) || incoming.length < 1 || incoming.length > 12) {
    throw new ApiError(400, "Keep between 1 and 12 hero slides.");
  }

  const slides = incoming.map((slide, index) => {
    const type = String(slide?.type || "");
    const media = String(slide?.media || "").trim();
    if (!["image", "video"].includes(type) || !media) {
      throw new ApiError(400, `Hero slide ${index + 1} needs valid image or video media.`);
    }
    return {
      id: String(slide.id || `hero-${index + 1}`),
      type,
      media,
      tag: String(slide.tag || "").trim().slice(0, 120),
      title: String(slide.title || "").trim().slice(0, 180),
      primaryButton: String(slide.primaryButton || "Shop Now").trim().slice(0, 60),
      primaryLink: String(slide.primaryLink || "/").trim().slice(0, 300),
      secondaryButton: String(slide.secondaryButton || "").trim().slice(0, 60),
      secondaryLink: String(slide.secondaryLink || "/shop").trim().slice(0, 300),
    };
  });

  const doc = await Settings.findOne({ key: "hero" }) || new Settings({ key: "hero" });
  const previousMedia = (doc.heroSlides || []).map((slide) => slide.media);
  doc.heroSlides = slides;
  await doc.save();

  const nextMedia = new Set(slides.map((slide) => slide.media));
  await deleteMediaByPaths(previousMedia.filter((media) => !nextMedia.has(media)));
  res.json({ success: true, slides: doc.heroSlides });
});

module.exports = {
  getMaintenanceStatus,
  updateMaintenance,
  getHeroSettings,
  uploadHeroMedia,
  updateHeroSettings,
  isActive,
};
