const Order = require("../models/Order");
const User = require("../models/User");
const ReturnRequest = require("../models/ReturnRequest");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");

const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const deliveredAtFor = (order) => {
  const delivered = (order.timeline || []).find((entry) => entry.status === "Delivered");
  return delivered?.at || order.updatedAt || order.createdAt;
};

const getMyReturns = asyncHandler(async (req, res) => {
  const returns = await ReturnRequest.find({ userId: req.user.id }).sort({ requestedAt: -1 }).lean();
  res.json({ success: true, returns: returns.map((item) => ({ ...item, id: String(item._id) })) });
});

const createReturn = asyncHandler(async (req, res) => {
  const { orderId, itemId, reason } = req.body;
  if (!orderId || !itemId || !String(reason || "").trim()) {
    throw new ApiError(400, "Order, item, and return reason are required.");
  }
  const order = await Order.findOne({ _id: String(orderId), userId: req.user.id });
  if (!order) throw new ApiError(404, "Order not found.");
  if (order.status !== "Delivered") throw new ApiError(400, "Only delivered orders can be returned.");
  const deliveredAt = new Date(deliveredAtFor(order));
  if (!Number.isFinite(deliveredAt.getTime()) || Date.now() - deliveredAt.getTime() > RETURN_WINDOW_MS) {
    throw new ApiError(400, "Returns must be requested within 7 days of delivery.");
  }
  const item = order.items.find((entry) => String(entry.id) === String(itemId));
  if (!item) throw new ApiError(404, "Item was not found in this order.");
  if (await ReturnRequest.exists({ orderId: order.id, itemId: String(item.id) })) {
    throw new ApiError(409, "A return request already exists for this item.");
  }
  const returnRequest = await ReturnRequest.create({
    orderId: order.id, userId: req.user.id, itemId: String(item.id), itemName: item.name || "Product",
    itemImage: item.image || item.images?.[0] || null, quantity: item.quantity, reason: String(reason).trim(),
  });
  res.status(201).json({ success: true, return: { ...returnRequest.toJSON(), id: String(returnRequest.id) } });
});

const getStaffReturns = asyncHandler(async (_req, res) => {
  const returns = await ReturnRequest.find({}).sort({ requestedAt: -1 }).lean();
  const users = await User.find({ _id: { $in: [...new Set(returns.map((item) => item.userId))] } }).select("name email mobile").lean();
  const userMap = new Map(users.map((user) => [String(user._id), user]));
  res.json({ success: true, returns: returns.map((item) => ({
    ...item, id: String(item._id), customer: userMap.get(String(item.userId)) || null,
  })) });
});

const resolveReturn = asyncHandler(async (req, res) => {
  const { action } = req.body;
  if (!["approve", "reject"].includes(action)) throw new ApiError(400, 'action must be "approve" or "reject".');
  const item = await ReturnRequest.findById(req.params.id);
  if (!item) throw new ApiError(404, "Return request not found.");
  if (item.status !== "requested") throw new ApiError(400, "This return request has already been reviewed.");
  item.status = action === "approve" ? "approved" : "rejected";
  item.resolvedAt = new Date();
  item.resolvedBy = req.user.name;
  await item.save();
  res.json({ success: true, return: { ...item.toJSON(), id: String(item.id) } });
});

module.exports = { getMyReturns, createReturn, getStaffReturns, resolveReturn };
