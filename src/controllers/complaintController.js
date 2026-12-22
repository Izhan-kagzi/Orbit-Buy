const Complaint = require("../models/Complaint");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");

const createComplaint = asyncHandler(async (req, res) => {
  const { name, email, orderId, category, subject, message } = req.body || {};
  if (!String(name || "").trim() || !String(email || "").trim() || !String(category || "").trim()) {
    throw new ApiError(400, "Name, email and complaint category are required.");
  }
  if (String(message || "").trim().length < 15) throw new ApiError(400, "Please describe your issue in at least 15 characters.");
  if (String(message).length > 5000) throw new ApiError(400, "Complaint message is too long.");

  const complaint = await Complaint.create({
    userId: req.user?.id || null,
    userName: String(name).trim(),
    userEmail: String(email).trim().toLowerCase(),
    orderId: String(orderId || "").trim(),
    category: String(category).trim(),
    subject: String(subject || "").trim(),
    message: String(message).trim(),
    attachments: (req.files || []).map((file) => ({
      name: file.originalname,
      url: `/uploads/custom/${file.filename}`,
      type: file.mimetype,
      size: file.size,
    })),
  });
  res.status(201).json({ success: true, complaint });
});

const getMyComplaints = asyncHandler(async (req, res) => {
  const complaints = await Complaint.find({
    $or: [{ userId: req.user.id }, { userEmail: String(req.user.email || "").toLowerCase() }],
  }).sort({ createdAt: -1 });
  res.json({ success: true, complaints });
});

const getAllComplaints = asyncHandler(async (req, res) => {
  const complaints = await Complaint.find().sort({ createdAt: -1 });
  res.json({ success: true, complaints });
});

const replyToComplaint = asyncHandler(async (req, res) => {
  const message = String(req.body?.reply || req.body?.message || "").trim();
  if (!message) throw new ApiError(400, "Reply cannot be empty.");
  if (message.length > 3000) throw new ApiError(400, "Reply is too long (max 3000 characters).");
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) throw new ApiError(404, "Complaint not found.");
  complaint.replies.push({ message, repliedBy: req.user.id, repliedByName: req.user.name, repliedByRole: req.user.role });
  complaint.status = "replied";
  await complaint.save();
  res.json({ success: true, complaint });
});

module.exports = { createComplaint, getMyComplaints, getAllComplaints, replyToComplaint };
