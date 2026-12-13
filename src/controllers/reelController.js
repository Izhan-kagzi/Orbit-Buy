const Reel = require("../models/Reel");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { deleteMediaByPaths } = require("../utils/gridfs");

/**
 * Instagram reels.
 *
 * Public:  GET    /api/reels             -> active reels (storefront)
 * Staff:   GET    /api/reels/admin/all   -> every reel, hidden ones too
 *          POST   /api/reels             -> add a reel (multipart: cover)
 *          PUT    /api/reels/:id         -> edit; send a new `cover` file to
 *                                           change the cover
 *          PATCH  /api/reels/:id         -> same as PUT (e.g. { active })
 *          DELETE /api/reels/:id         -> delete the reel and its cover
 */

/* ============================================================
   HELPERS
============================================================ */

const SECTIONS = ["men", "women"];

const INSTAGRAM_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
]);

// /reel/ID, /reels/ID, /p/ID, /tv/ID — optionally prefixed by /username
const INSTAGRAM_POST_PATH =
  /^\/(?:[A-Za-z0-9._]+\/)?(?:reel|reels|p|tv)\/[A-Za-z0-9_-]+\/?$/;

/**
 * Accepts whatever an admin pastes from Instagram and returns a clean
 * canonical link. Only real instagram.com post/reel links get through, so
 * the stored value is always safe to use as an <a href> on the storefront
 * (no javascript: URLs, no look-alike domains). Tracking params such as
 * ?igsh=… are dropped.
 */
const normalizeReelUrl = (value) => {
  const raw = String(value ?? "").trim();

  if (!raw) {
    throw new ApiError(400, "Instagram reel link is required.");
  }

  let parsed;

  try {
    parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch (error) {
    throw new ApiError(400, "That doesn't look like a valid link.");
  }

  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    !INSTAGRAM_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    throw new ApiError(400, "Please paste a link from instagram.com.");
  }

  if (!INSTAGRAM_POST_PATH.test(parsed.pathname)) {
    throw new ApiError(
      400,
      "Please paste the link of a specific reel (instagram.com/reel/…), not a profile page."
    );
  }

  const path = parsed.pathname.endsWith("/")
    ? parsed.pathname
    : `${parsed.pathname}/`;

  return `https://www.instagram.com${path}`;
};

const parseSection = (value) => {
  const section = String(value ?? "").trim().toLowerCase();

  if (!SECTIONS.includes(section)) {
    throw new ApiError(400, 'Section must be "men" or "women".');
  }

  return section;
};

const parseText = (value, label, max) => {
  const text = String(value ?? "").trim();

  if (text.length > max) {
    throw new ApiError(400, `${label} is too long (max ${max} characters).`);
  }

  return text;
};

const parseBool = (value, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return ["true", "1", "yes", "on"].includes(String(value).toLowerCase());
};

const parseOrder = (value, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new ApiError(400, "Display order must be a number.");
  }

  return Math.trunc(number);
};

const staffStamp = (req) =>
  req.user
    ? { id: req.user.id, name: req.user.name, role: req.user.role }
    : { id: null, name: null, role: null };

/* Cover uploaded through multer on this request (GridFS). */
const getUploadedCover = (req) =>
  req.file ? `/uploads/custom/${req.file.filename}` : null;

/* The file is stored by multer BEFORE validation runs, so if the request
   is then rejected, remove it instead of leaving an orphan in GridFS. */
const discardUploadedCover = (uploadedCover) =>
  uploadedCover ? deleteMediaByPaths([uploadedCover]) : Promise.resolve();

const assertLinkNotUsed = async (reelUrl, excludeId = null) => {
  const existing = await Reel.findOne({
    reelUrl,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).lean();

  if (existing) {
    throw new ApiError(409, "This reel has already been added.");
  }
};

const sortOrder = { order: 1, createdAt: -1 };

/* ============================================================
   PUBLIC — ACTIVE REELS
   GET /api/reels?section=men|women
============================================================ */

const getReels = asyncHandler(async (req, res) => {
  const filter = { active: true };

  if (req.query.section) {
    filter.section = parseSection(req.query.section);
  }

  const reels = await Reel.find(filter).sort(sortOrder);

  res.json({
    success: true,
    count: reels.length,
    reels,
  });
});

/* ============================================================
   STAFF — EVERY REEL (INCLUDING HIDDEN)
   GET /api/reels/admin/all
============================================================ */

const getAllReels = asyncHandler(async (req, res) => {
  const reels = await Reel.find().sort(sortOrder);

  res.json({
    success: true,
    count: reels.length,
    reels,
  });
});

/* ============================================================
   ADD A REEL
   POST /api/reels   (multipart/form-data)
   fields: reelUrl, section, title?, category?, active?, order?
   file:   cover (required)
============================================================ */

const createReel = asyncHandler(async (req, res) => {
  const uploadedCover = getUploadedCover(req);

  try {
    const { reelUrl, section, title, category, active, order } =
      req.body || {};

    const normalizedUrl = normalizeReelUrl(reelUrl);
    const normalizedSection = parseSection(section);
    const normalizedTitle = parseText(title, "Title", 120);
    const normalizedCategory = parseText(category, "Category", 40);

    if (!uploadedCover) {
      throw new ApiError(400, "A cover image is required.");
    }

    await assertLinkNotUsed(normalizedUrl);

    // New reels go to the end unless an order was given.
    let nextOrder;

    if (order === undefined || order === null || order === "") {
      const last = await Reel.findOne().sort({ order: -1 }).lean();
      nextOrder = last ? (last.order || 0) + 1 : 0;
    } else {
      nextOrder = parseOrder(order, 0);
    }

    const reel = await Reel.create({
      reelUrl: normalizedUrl,
      section: normalizedSection,
      title: normalizedTitle,
      category: normalizedCategory,
      cover: uploadedCover,
      active: parseBool(active, true),
      order: nextOrder,
      createdBy: staffStamp(req),
      updatedBy: staffStamp(req),
    });

    res.status(201).json({
      success: true,
      message: "Reel added successfully.",
      reel,
    });
  } catch (error) {
    await discardUploadedCover(uploadedCover);
    throw error;
  }
});

/* ============================================================
   EDIT A REEL (and/or CHANGE ITS COVER)
   PUT|PATCH /api/reels/:id   (multipart/form-data or JSON)
   Send a `cover` file to replace the cover; omit it to keep the
   current one. Any field left out is left unchanged.
============================================================ */

const updateReel = asyncHandler(async (req, res) => {
  const uploadedCover = getUploadedCover(req);

  try {
    const reel = await Reel.findById(req.params.id);

    if (!reel) {
      throw new ApiError(404, "Reel not found.");
    }

    const { reelUrl, section, title, category, active, order } =
      req.body || {};

    if (reelUrl !== undefined) {
      const normalizedUrl = normalizeReelUrl(reelUrl);

      if (normalizedUrl !== reel.reelUrl) {
        await assertLinkNotUsed(normalizedUrl, reel._id);
        reel.reelUrl = normalizedUrl;
      }
    }

    if (section !== undefined) reel.section = parseSection(section);
    if (title !== undefined) reel.title = parseText(title, "Title", 120);

    if (category !== undefined) {
      reel.category = parseText(category, "Category", 40);
    }

    if (active !== undefined) reel.active = parseBool(active, reel.active);
    if (order !== undefined) reel.order = parseOrder(order, reel.order);

    const previousCover = reel.cover;

    if (uploadedCover) reel.cover = uploadedCover;

    reel.updatedBy = staffStamp(req);

    await reel.save();

    // The old cover is only removed once the new one is safely saved.
    if (uploadedCover && previousCover && previousCover !== uploadedCover) {
      await deleteMediaByPaths([previousCover]);
    }

    res.json({
      success: true,
      message: uploadedCover
        ? "Reel updated and cover changed."
        : "Reel updated successfully.",
      reel,
    });
  } catch (error) {
    await discardUploadedCover(uploadedCover);
    throw error;
  }
});

/* ============================================================
   DELETE A REEL
   DELETE /api/reels/:id
============================================================ */

const deleteReel = asyncHandler(async (req, res) => {
  const reel = await Reel.findById(req.params.id);

  if (!reel) {
    throw new ApiError(404, "Reel not found.");
  }

  await Reel.deleteOne({ _id: reel._id });

  // Best-effort: never fails the request.
  await deleteMediaByPaths([reel.cover]);

  res.json({
    success: true,
    message: "Reel deleted successfully.",
    id: String(reel._id),
  });
});

module.exports = {
  getReels,
  getAllReels,
  createReel,
  updateReel,
  deleteReel,
};