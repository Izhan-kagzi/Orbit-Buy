const { verifyToken } = require("../utils/jwt");
const User = require("../models/User");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const ManagerActivity = require("../models/ManagerActivity");

const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || "";

  // ---------------------------------------------------------
  // CHECK AUTHORIZATION HEADER
  // ---------------------------------------------------------

  if (!authHeader.startsWith("Bearer ")) {
    throw new ApiError(401, "Not authorized. Please log in.");
  }

  const token = authHeader.substring(7).trim();

  if (!token) {
    throw new ApiError(401, "Not authorized. Please log in.");
  }

  // ---------------------------------------------------------
  // VERIFY JWT
  // ---------------------------------------------------------

  let decoded;

  try {
    decoded = verifyToken(token);
  } catch (error) {
    // Safe debugging.
    // NEVER log the JWT token or JWT secret.
    console.error(
      "[auth] JWT verification failed:",
      error.name,
      error.message
    );

    throw new ApiError(401, "Session expired. Please log in again.");
  }

  // ---------------------------------------------------------
  // CHECK JWT USER ID
  // ---------------------------------------------------------

  if (!decoded || !decoded.id) {
    console.error("[auth] JWT does not contain a user id.");

    throw new ApiError(401, "Invalid authentication token.");
  }

  const userId = String(decoded.id);

  // ---------------------------------------------------------
  // FIND USER
  // ---------------------------------------------------------

  let user;

  try {
    user = await User.findById(userId).lean();
  } catch (error) {
    console.error(
      "[auth] User lookup failed:",
      error.name,
      error.message
    );

    throw new ApiError(401, "Invalid authentication token.");
  }

  if (!user) {
    console.error(
      "[auth] USER LOOKUP FAILED:",
      JSON.stringify({
        decodedId: userId,
        decodedIdType: typeof decoded.id,
      })
    );

    throw new ApiError(401, "User no longer exists.");
  }

  // ---------------------------------------------------------
  // ATTACH USER TO REQUEST
  // ---------------------------------------------------------

  req.user = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role || "customer",
  };

  // Human readable staff actions; keep routine reads out of the activity feed.
  const method = req.method.toUpperCase();
  const path = req.originalUrl.split("?")[0] || "";
  let activityAction = "";
  let activityType = "request";
  if (["admin", "manager"].includes(req.user.role)) {
    if (path === "/api/products" && method === "POST") { activityType = "product"; activityAction = `Added product: ${req.body?.name || "New product"}`; }
    else if (/^\/api\/products\/[^/]+$/.test(path) && method === "PUT") { activityType = "product"; activityAction = `Edited product: ${req.body?.name || path.split("/").pop()}`; }
    else if (/^\/api\/products\/[^/]+$/.test(path) && method === "DELETE") { activityType = "product"; activityAction = `Deleted product: ${path.split("/").pop()}`; }
    else if (/^\/api\/users\/[^/]+\/role$/.test(path) && method === "PUT") { activityType = "customer"; activityAction = `Changed customer status to ${req.body?.role || "updated"}`; }
    else if (/^\/api\/orders\/[^/]+\/status$/.test(path) && method === "PUT") { activityType = "customer"; activityAction = `Updated order/customer status to ${req.body?.status || "updated"}`; }
    else if (/^\/api\/returns\/[^/]+\/review$/.test(path) && method === "PUT") { activityType = "customer"; activityAction = `${req.body?.action === "approve" ? "Approved" : "Rejected"} a return request`; }
  }

  // ---------------------------------------------------------
  // MANAGER ACTIVITY TRACKING
  // ---------------------------------------------------------

  if (
    ["manager", "admin"].includes(req.user.role) && activityAction &&
    req.originalUrl !== "/api/auth/logout"
  ) {
    res.once("finish", () => {
      if (res.statusCode >= 400) return;
      ManagerActivity.create({
        managerId: req.user.id,
        type: activityType,
        action: activityAction,
        actorName: req.user.name,
        actorRole: req.user.role,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        ip: req.ip || "",
        userAgent: req.get("user-agent") || "",
      }).catch((error) => {
        console.error(
          "[manager-activity] request log failed:",
          error.message
        );
      });
    });
  }

  next();
});

// ---------------------------------------------------------
// ADMIN ONLY
// ---------------------------------------------------------

const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== "admin") {
    throw new ApiError(403, "Admin access required.");
  }

  next();
};

// ---------------------------------------------------------
// STAFF ONLY
// ---------------------------------------------------------
// Admin + Manager
// ---------------------------------------------------------

const staffOnly = (req, res, next) => {
  if (!req.user || !["admin", "manager"].includes(req.user.role)) {
    throw new ApiError(403, "Staff access required.");
  }

  next();
};

// ---------------------------------------------------------
// OPTIONAL AUTH
// ---------------------------------------------------------

const optionalAuth = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || "";

  if (!authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.substring(7).trim();

  if (!token) {
    return next();
  }

  try {
    const decoded = verifyToken(token);

    if (!decoded || !decoded.id) {
      return next();
    }

    const user = await User.findById(String(decoded.id)).lean();

    if (user) {
      req.user = {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role || "customer",
      };
    }
  } catch (error) {
    // Public endpoint:
    // invalid/expired authentication is ignored.
  }

  next();
});

module.exports = {
  protect,
  adminOnly,
  staffOnly,
  optionalAuth,
};
