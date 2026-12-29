const crypto = require("crypto");
const mongoose = require("mongoose");
const { baseOptions } = require("./baseOptions");

const securityEventSchema = new mongoose.Schema({
  _id: { type: String, default: () => crypto.randomUUID() },
  userId: { type: String, default: null, index: true },
  email: { type: String, default: "", lowercase: true, trim: true, index: true },
  userName: { type: String, default: "" },
  role: { type: String, default: "unknown" },
  type: { type: String, enum: ["login_failed", "login_success"], required: true, index: true },
  unusual: { type: Boolean, default: false, index: true },
  reason: { type: String, default: "" },
  ip: { type: String, default: "" },
  userAgent: { type: String, default: "" },
}, { ...baseOptions, _id: false });

securityEventSchema.index({ createdAt: -1 });
module.exports = mongoose.model("SecurityEvent", securityEventSchema);
