const express = require("express");
const { createComplaint, getMyComplaints, getAllComplaints, replyToComplaint } = require("../controllers/complaintController");
const { protect, staffOnly, optionalAuth } = require("../middleware/auth");
const { uploadComplaintFiles } = require("../middleware/upload");

const router = express.Router();
router.post("/", optionalAuth, uploadComplaintFiles, createComplaint);
router.get("/my", protect, getMyComplaints);
router.get("/admin/all", protect, staffOnly, getAllComplaints);
router.put("/:id/reply", protect, staffOnly, replyToComplaint);

module.exports = router;
