const express = require("express");
const { getMyReturns, createReturn, getStaffReturns, resolveReturn } = require("../controllers/returnController");
const { protect, staffOnly } = require("../middleware/auth");

const router = express.Router();
router.use(protect);
router.get("/", getMyReturns);
router.post("/", createReturn);
router.get("/admin/all", staffOnly, getStaffReturns);
router.put("/:id/review", staffOnly, resolveReturn);
module.exports = router;
