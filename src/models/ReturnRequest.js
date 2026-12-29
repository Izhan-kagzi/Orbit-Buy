const crypto = require("crypto");
const mongoose = require("mongoose");
const { baseOptions } = require("./baseOptions");

const returnRequestSchema = new mongoose.Schema({
  _id: { type: String, default: () => `ret-${crypto.randomUUID()}` },
  orderId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  itemId: { type: String, required: true },
  itemName: { type: String, required: true },
  itemImage: { type: String, default: null },
  quantity: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  status: { type: String, enum: ["requested", "approved", "rejected"], default: "requested", index: true },
  requestedAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null },
  resolvedBy: { type: String, default: null },
}, { ...baseOptions, _id: false });

returnRequestSchema.index({ orderId: 1, itemId: 1 }, { unique: true });
returnRequestSchema.index({ status: 1, requestedAt: -1 });

module.exports = mongoose.model("ReturnRequest", returnRequestSchema);
