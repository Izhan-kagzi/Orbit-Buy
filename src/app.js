
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");
const fs = require("fs");

const { isConnected } = require("./config/db");

// Routes
const authRoutes = require("./routes/authRoutes");
const productRoutes = require("./routes/productRoutes");
const flashSaleRoutes = require("./routes/flashSaleRoutes");
const cartRoutes = require("./routes/cartRoutes");
const wishlistRoutes = require("./routes/wishlistRoutes");
const orderRoutes = require("./routes/orderRoutes");
const couponRoutes = require("./routes/couponRoutes");
const aiRoutes = require("./routes/aiRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const userRoutes = require("./routes/userRoutes");
const returnRoutes = require("./routes/returnRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const mediaRoutes = require("./routes/mediaRoutes");
const pushRoutes = require("./routes/pushRoutes");
const reelRoutes = require("./routes/reelRoutes");
const complaintRoutes = require("./routes/complaintRoutes");

// Error handling
const {
  errorHandler,
  notFound,
} = require("./middleware/errorHandler");

const maintenanceGate = require("./middleware/maintenanceGate");

const app = express();

/*
============================================================
CORS CONFIGURATION
============================================================
*/

const defaultOrigins = [
  "http://localhost:5173",
  "http://localhost:4173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "https://orbitbuy.vercel.app",
];

const allowedOrigins = [
  ...new Set(
    [
      ...defaultOrigins,
      ...(process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(",")
        : []),
    ]
      .map((origin) => origin.trim())
      .filter(Boolean)
  ),
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header.
      if (!origin) {
        return callback(null, true);
      }

      // Allow configured origins.
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Allow localhost development ports.
      if (
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(
          origin
        )
      ) {
        return callback(null, true);
      }

      console.warn(`CORS blocked origin: ${origin}`);

      return callback(null, false);
    },

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

/*
============================================================
BODY PARSERS
============================================================
*/

app.use(
  express.json({
    limit: "10mb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

/*
============================================================
STATIC UPLOAD DIRECTORIES
============================================================
*/

const PUBLIC_DIR = path.join(
  __dirname,
  "..",
  "public"
);

const UPLOADS_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(PUBLIC_DIR, "uploads");

const PRODUCT_UPLOADS_DIR = path.join(
  UPLOADS_DIR,
  "products"
);

const LEGACY_CUSTOM_UPLOADS_DIR = path.join(
  UPLOADS_DIR,
  "custom"
);

const PROFILE_UPLOADS_DIR = path.join(
  UPLOADS_DIR,
  "profiles"
);

/*
============================================================
CREATE UPLOAD DIRECTORIES
============================================================
*/

[
  PUBLIC_DIR,
  UPLOADS_DIR,
  PRODUCT_UPLOADS_DIR,
  LEGACY_CUSTOM_UPLOADS_DIR,
  PROFILE_UPLOADS_DIR,
].forEach((directory) => {
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, {
      recursive: true,
    });
  }
});

/*
============================================================
STATIC FILE SERVING
============================================================
*/

// Allow uploaded media to load from the frontend.
app.use("/uploads", (req, res, next) => {
  res.set(
    "Cross-Origin-Resource-Policy",
    "cross-origin"
  );

  next();
});

// GridFS media routes.
app.use("/uploads", mediaRoutes);

// Product uploads.
app.use(
  "/uploads/products",
  express.static(PRODUCT_UPLOADS_DIR, {
    maxAge: "7d",
    fallthrough: true,
  })
);

// Legacy product uploads.
app.use(
  "/uploads/products",
  express.static(LEGACY_CUSTOM_UPLOADS_DIR, {
    maxAge: "7d",
    fallthrough: true,
  })
);

// General uploads.
app.use(
  "/uploads",
  express.static(UPLOADS_DIR, {
    maxAge: "7d",
    fallthrough: true,
  })
);

/*
============================================================
LOGGER
============================================================
*/

if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

/*
============================================================
HEALTH CHECK
============================================================
*/

app.get("/api/health", (req, res) => {
  const dbUp = isConnected();

  res.status(dbUp ? 200 : 503).json({
    success: dbUp,

    message: dbUp
      ? "Orbit Buy API is running."
      : "Orbit Buy API is running, but MongoDB is not connected.",

    database: dbUp
      ? "connected"
      : "disconnected",

    timestamp: new Date().toISOString(),
  });
});

/*
============================================================
MAINTENANCE MODE
============================================================
*/

app.use(maintenanceGate);

/*
============================================================
API ROUTES
============================================================
*/

app.use("/api/settings", settingsRoutes);

app.use("/api/auth", authRoutes);

app.use("/api/products", productRoutes);

app.use("/api/flash-sale", flashSaleRoutes);

// Flash sale alias.
app.use("/api/flash-sales", flashSaleRoutes);

app.use("/api/cart", cartRoutes);

app.use("/api/wishlist", wishlistRoutes);

app.use("/api/orders", orderRoutes);

app.use("/api/coupons", couponRoutes);

app.use("/api/ai", aiRoutes);

app.use("/api/payments", paymentRoutes);

app.use("/api/users", userRoutes);
app.use("/api/returns", returnRoutes);

app.use("/api/reviews", reviewRoutes);
app.use("/api/complaints", complaintRoutes);

app.use("/api/push", pushRoutes);

/*
============================================================
REELS API
============================================================

Public:
GET /api/reels

Admin:
GET /api/reels/admin/all

Create:
POST /api/reels

Update:
PUT /api/reels/:id
PATCH /api/reels/:id

Delete:
DELETE /api/reels/:id

============================================================
*/

// IMPORTANT: Register the reels router.
app.use("/api/reels", reelRoutes);

/*
============================================================
404 HANDLER
============================================================
*/

app.use(notFound);

/*
============================================================
GLOBAL ERROR HANDLER
============================================================
*/

app.use(errorHandler);

/*
============================================================
EXPORT APP
============================================================
*/

module.exports = app;
