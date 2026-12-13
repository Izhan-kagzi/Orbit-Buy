const mongoose = require("mongoose");
const { baseOptions } = require("./baseOptions");

/**
 * Instagram reels shown in the storefront "Orbit Fashion" section.
 *
 * Instagram doesn't hand out a cover image for a reel link without an
 * API token, so the admin uploads the cover themselves. That is also
 * what makes "change the cover" a first-class action.
 */
const staffStampSchema = new mongoose.Schema(
  {
    id: { type: String, default: null },
    name: { type: String, default: null },
    role: { type: String, default: null },
  },
  { _id: false }
);

const reelSchema = new mongoose.Schema(
  {
    // Optional caption shown on hover.
    title: {
      type: String,
      default: "",
      trim: true,
      maxlength: [120, "Title is too long (max 120 characters)."],
    },

    // Small chip on the card, e.g. "Hoodies", "Cord Sets".
    category: {
      type: String,
      default: "",
      trim: true,
      maxlength: [40, "Category is too long (max 40 characters)."],
    },

    // Which storefront slider the reel appears in.
    section: {
      type: String,
      enum: {
        values: ["men", "women"],
        message: 'Section must be "men" or "women".',
      },
      required: [true, "Section is required."],
      index: true,
    },

    // Normalised, validated Instagram link (https://www.instagram.com/...).
    reelUrl: {
      type: String,
      required: [true, "Instagram reel link is required."],
      trim: true,
      unique: true,
    },

    // /uploads/custom/<filename> — stored in GridFS.
    cover: {
      type: String,
      required: [true, "Cover image is required."],
      trim: true,
    },

    // Hidden reels stay in the dashboard but not on the storefront.
    active: { type: Boolean, default: true, index: true },

    // Lower number shows first.
    order: { type: Number, default: 0 },

    createdBy: { type: staffStampSchema, default: () => ({}) },
    updatedBy: { type: staffStampSchema, default: () => ({}) },
  },
  baseOptions
);

reelSchema.index({ order: 1, createdAt: -1 });

module.exports = mongoose.model("Reel", reelSchema);