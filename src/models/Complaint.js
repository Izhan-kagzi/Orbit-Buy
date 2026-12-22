const mongoose = require("mongoose");
const { baseOptions } = require("./baseOptions");

const complaintSchema = new mongoose.Schema({
  userId: { type: String, default: null, index: true },
  userName: { type: String, required: true, trim: true },
  userEmail: { type: String, required: true, trim: true, lowercase: true, index: true },
  orderId: { type: String, default: "", trim: true },
  category: { type: String, required: true, trim: true },
  subject: { type: String, default: "", trim: true },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  attachments: [{ name: String, url: String, type: String, size: Number }],
  status: { type: String, enum: ["open", "replied", "closed"], default: "open", index: true },
  replies: [{
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    repliedBy: { type: String, default: "" },
    repliedByName: { type: String, default: "Orbit Buy Team" },
    repliedByRole: { type: String, default: "admin" },
    repliedAt: { type: Date, default: Date.now },
  }],
}, baseOptions);

complaintSchema.index({ createdAt: -1 });
module.exports = mongoose.model("Complaint", complaintSchema);
