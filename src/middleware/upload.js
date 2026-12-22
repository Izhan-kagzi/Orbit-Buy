const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { gridfsStorage } = require("../utils/gridfs");

/*
=====================================================
UPLOAD DIRECTORIES
=====================================================
*/

// Set UPLOAD_DIR to a PERSISTENT location in production (e.g. a Render
// Disk mount such as /var/data/uploads). Without it, files are written
// inside the app folder, which Render wipes on every deploy/restart.
const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, "..", "..", "public", "uploads");

const PRODUCT_UPLOAD_DIR = path.join(
  UPLOAD_ROOT,
  "products"
);

const CUSTOM_UPLOAD_DIR = path.join(
  UPLOAD_ROOT,
  "custom"
);

const PROFILE_UPLOAD_DIR = path.join(
  UPLOAD_ROOT,
  "profiles"
);

/*
=====================================================
CREATE DIRECTORIES
=====================================================
*/

[
  UPLOAD_ROOT,
  PRODUCT_UPLOAD_DIR,
  CUSTOM_UPLOAD_DIR,
  PROFILE_UPLOAD_DIR,
].forEach((directory) => {
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, {
      recursive: true,
    });
  }
});

/*
=====================================================
ALLOWED FILE TYPES
=====================================================
*/

const allowedImageTypes = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
];

const allowedVideoTypes = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

/*
=====================================================
GENERAL FILE FILTER
=====================================================
*/

function fileFilter(req, file, cb) {
  const mimetype = String(
    file.mimetype || ""
  ).toLowerCase();

  const isImage =
    allowedImageTypes.includes(mimetype);

  const isVideo =
    allowedVideoTypes.includes(mimetype);

  if (isImage || isVideo) {
    return cb(null, true);
  }

  const error = new Error(
    "Only JPG, JPEG, PNG, WEBP, AVIF images and MP4, WebM or MOV videos are allowed."
  );

  error.code = "INVALID_FILE_TYPE";

  return cb(error, false);
}

/*
=====================================================
PRODUCT STORAGE
=====================================================
*/

// Product / flash-sale media is stored INSIDE MongoDB (GridFS), not on
// the server disk, so it survives restarts and redeploys. The public
// URL stays /uploads/products/<filename> (served from GridFS by
// src/routes/mediaRoutes.js), so the frontend needs no changes.
const productStorage = gridfsStorage({
  getFilename: (req, file) => {
    const originalExtension = path
      .extname(file.originalname || "")
      .toLowerCase();

    let extension = originalExtension;

    if (!extension) {
      extension = allowedVideoTypes.includes(
        String(file.mimetype || "").toLowerCase()
      )
        ? ".mp4"
        : ".jpg";
    }

    return `product-${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${extension}`;
  },
});

/*
=====================================================
PROFILE PICTURE STORAGE
=====================================================
*/

const profileStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, PROFILE_UPLOAD_DIR);
  },

  filename: (req, file, cb) => {
    const originalExtension = path
      .extname(file.originalname || "")
      .toLowerCase();

    const extension =
      originalExtension || ".jpg";

    const userId = String(
      req.user?.id || "user"
    ).replace(
      /[^a-zA-Z0-9_-]/g,
      ""
    );

    const uniqueName = `profile-${userId}-${Date.now()}${extension}`;

    cb(null, uniqueName);
  },
});

/*
=====================================================
GENERAL MULTER INSTANCE
=====================================================

Used by:
- Product uploads
- Flash sale images
- Other general uploads
=====================================================
*/

const upload = multer({
  storage: productStorage,

  fileFilter,

  limits: {
    /*
    Maximum individual file size:
    100 MB

    This allows product videos to be uploaded
    without being rejected by Multer.
    */
    fileSize: 100 * 1024 * 1024,

    /*
    Maximum number of non-file fields.
    */
    fields: 30,

    /*
    Maximum size of an individual text field.
    */
    fieldSize: 10 * 1024 * 1024,
  },
});

/*
=====================================================
PROFILE PICTURE MULTER
=====================================================
*/

const profileUpload = multer({
  storage: profileStorage,

  fileFilter: (req, file, cb) => {
    const mimetype = String(
      file.mimetype || ""
    ).toLowerCase();

    if (!allowedImageTypes.includes(mimetype)) {
      const error = new Error(
        "Profile picture must be a JPG, JPEG, PNG, WEBP or AVIF image."
      );

      error.code =
        "INVALID_PROFILE_IMAGE_TYPE";

      return cb(error, false);
    }

    cb(null, true);
  },

  limits: {
    /*
    Profile pictures:
    Maximum 5 MB
    */
    fileSize: 5 * 1024 * 1024,

    files: 1,

    fields: 5,
  },
});

/*
=====================================================
ERROR-SAFE MULTER WRAPPER
=====================================================
*/

function handleUpload(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) {
        return next(err);
      }

      next();
    });
  };
}

/*
=====================================================
PRODUCT MEDIA UPLOAD
=====================================================

Accepted multipart fields:

image
  → maximum 1 image
  → legacy single-image support

images
  → maximum 10 images

videos
  → maximum 5 videos

The uploaded files are physically stored at:

public/uploads/products/
=====================================================
*/

const uploadProductMedia = handleUpload(
  upload.fields([
    {
      name: "image",
      maxCount: 1,
    },

    {
      name: "images",
      maxCount: 10,
    },

    {
      name: "videos",
      maxCount: 5,
    },
  ])
);

/*
=====================================================
FLASH SALE IMAGES
=====================================================
*/

const uploadFlashSaleImages = handleUpload(
  upload.array("images", 6)
);

/*
=====================================================
PROFILE PICTURE
=====================================================

Expected multipart field:

profilePicture
=====================================================
*/

const uploadProfilePicture = handleUpload(
  profileUpload.single("profilePicture")
);

/*
=====================================================
INSTAGRAM REEL COVER
=====================================================

Expected multipart field:

cover

Image only (a cover is never a video), max 8 MB.
Stored in MongoDB GridFS like other media, and served
from /uploads/custom/<filename>.
=====================================================
*/

const reelCoverStorage = gridfsStorage({
  getFilename: (req, file) => {
    const originalExtension = path
      .extname(file.originalname || "")
      .toLowerCase();

    return `reel-${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${originalExtension || ".jpg"}`;
  },
});

const REEL_COVER_MAX_BYTES = 8 * 1024 * 1024;

const reelCoverUpload = multer({
  storage: reelCoverStorage,

  fileFilter: (req, file, cb) => {
    const mimetype = String(
      file.mimetype || ""
    ).toLowerCase();

    if (!allowedImageTypes.includes(mimetype)) {
      const error = new Error(
        "Cover must be a JPG, PNG, WEBP or AVIF image."
      );

      error.code = "INVALID_FILE_TYPE";

      return cb(error, false);
    }

    cb(null, true);
  },

  limits: {
    fileSize: REEL_COVER_MAX_BYTES,
    files: 1,
    fields: 20,
  },
});

const uploadReelCover = (req, res, next) => {
  reelCoverUpload.single("cover")(req, res, (err) => {
    if (err && err.code === "LIMIT_FILE_SIZE") {
      const error = new Error(
        "Cover image is too large. Maximum size is 8 MB."
      );

      error.statusCode = 400;

      return next(error);
    }

    next(err);
  });
};

const complaintUpload = multer({
  storage: gridfsStorage({
    getFilename: (req, file) => `complaint-${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname || "").toLowerCase()}`,
  }),
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowed.includes(String(file.mimetype || "").toLowerCase())) {
      const error = new Error("Only JPG, PNG, WEBP and PDF attachments are allowed.");
      error.statusCode = 400;
      return cb(error);
    }
    cb(null, true);
  },
  limits: { fileSize: 5 * 1024 * 1024, files: 5, fields: 20 },
});

const uploadComplaintFiles = (req, res, next) => {
  complaintUpload.array("attachments", 5)(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") err.message = "Each attachment must be 5 MB or smaller.";
    next(err);
  });
};

const heroMediaUpload = multer({
  storage: gridfsStorage({
    getFilename: (req, file) => `hero-${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname || "").toLowerCase()}`,
  }),
  fileFilter: (req, file, cb) => {
    const mimetype = String(file.mimetype || "").toLowerCase();
    if (![...allowedImageTypes, ...allowedVideoTypes].includes(mimetype)) {
      const error = new Error("Hero media must be a JPG, PNG, WEBP, AVIF image or MP4, WEBM, MOV video.");
      error.statusCode = 400;
      return cb(error);
    }
    cb(null, true);
  },
  limits: { fileSize: 100 * 1024 * 1024, files: 1 },
});

const uploadHeroMedia = (req, res, next) => {
  heroMediaUpload.single("media")(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") err.message = "Hero video must be 100 MB or smaller.";
    next(err);
  });
};

/*
=====================================================
EXPORTS
=====================================================
*/

module.exports = upload;

module.exports.upload = upload;

module.exports.profileUpload =
  profileUpload;

module.exports.handleUpload =
  handleUpload;

module.exports.uploadProductMedia =
  uploadProductMedia;

module.exports.uploadFlashSaleImages =
  uploadFlashSaleImages;

module.exports.uploadProfilePicture =
  uploadProfilePicture;

module.exports.uploadReelCover =
  uploadReelCover;
module.exports.uploadComplaintFiles = uploadComplaintFiles;
module.exports.uploadHeroMedia = uploadHeroMedia;

/*
-----------------------------------------------------
Directory exports
-----------------------------------------------------
*/

module.exports.UPLOAD_DIR =
  PRODUCT_UPLOAD_DIR;

module.exports.CUSTOM_UPLOAD_DIR =
  CUSTOM_UPLOAD_DIR;

module.exports.PRODUCT_UPLOAD_DIR =
  PRODUCT_UPLOAD_DIR;

module.exports.PROFILE_UPLOAD_DIR =
  PROFILE_UPLOAD_DIR;

/*
-----------------------------------------------------
Allowed type exports
-----------------------------------------------------

Useful if another backend file needs to validate
the same media types.
-----------------------------------------------------
*/

module.exports.allowedImageTypes =
  allowedImageTypes;

module.exports.allowedVideoTypes =
  allowedVideoTypes;
