const mongoose = require("mongoose");
const { baseOptions } = require("./baseOptions");

const cartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, ref: "Product", required: true },
    quantity: { type: Number, required: true, min: 1, default: 1 },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: String,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    items: { type: [cartItemSchema], default: [] },
    // The cart.updatedAt value that has already triggered a reminder.
    // A cart edit changes updatedAt and makes it eligible again after 24h.
    reminderSentForUpdateAt: { type: Date, default: null },
  },
  baseOptions
);

module.exports = mongoose.model("Cart", cartSchema);
