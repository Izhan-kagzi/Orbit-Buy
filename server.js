// ============================================================
// ORBIT BUY BACKEND — SERVER
// ============================================================

// Load environment variables before anything else reads them.
require("dotenv").config();

const app = require("./src/app");
const { connectDB, disconnectDB } = require("./src/config/db");

const PORT = process.env.PORT || 5000;

let server;
let keepAliveTimer;
let cartReminderTimer;

// Render free web services may sleep after a period without traffic. When
// Render provides its public URL, periodically request the existing health
// endpoint to keep the service warm. This can be disabled with
// KEEP_ALIVE_ENABLED=false or pointed at another URL with KEEP_ALIVE_URL.
function startKeepAlive() {
  if (process.env.KEEP_ALIVE_ENABLED === "false") return;

  const baseUrl = process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL;
  if (!baseUrl) {
    console.log("Keep-alive ping disabled: set RENDER_EXTERNAL_URL or KEEP_ALIVE_URL.");
    return;
  }

  const healthUrl = `${baseUrl.replace(/\/$/, "")}/api/health`;
  const parsedInterval = Number(process.env.KEEP_ALIVE_INTERVAL_MS);
  const intervalMs =
    Number.isFinite(parsedInterval) && parsedInterval >= 60_000
      ? parsedInterval
      : 10 * 60 * 1000;

  keepAliveTimer = setInterval(async () => {
    try {
      const response = await fetch(healthUrl, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        console.warn(`Keep-alive ping returned HTTP ${response.status}`);
      }
    } catch (error) {
      console.warn("Keep-alive ping failed:", error.message);
    }
  }, intervalMs);

  // The timer should not prevent graceful process exit.
  keepAliveTimer.unref();
  console.log(`Keep-alive ping enabled (${Math.round(intervalMs / 60_000)} minute interval).`);
}

// ============================================================
// START SERVER
// ============================================================

async function start() {
  try {
    // ----------------------------------------------------------
    // Connect to MongoDB before starting HTTP server
    // ----------------------------------------------------------
    await connectDB();

    console.log("✅ MongoDB connected successfully");

    // ----------------------------------------------------------
    // Start Express server
    // ----------------------------------------------------------
    server = app.listen(PORT, "0.0.0.0", () => {
      console.log("==============================================");
      startKeepAlive();
      const { sendAbandonedCartReminders } = require("./src/services/liveOrders");
      const runCartReminders = () =>
        sendAbandonedCartReminders().catch((error) =>
          console.warn("[cart reminders] scan failed:", error.message)
        );
      runCartReminders();
      cartReminderTimer = setInterval(runCartReminders, 15 * 60 * 1000);
      cartReminderTimer.unref();
      console.log("🛒 Orbit Buy API");
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`🌐 Local: http://localhost:${PORT}`);
      console.log("==============================================");
    });
  } catch (error) {
    console.error(
      "❌ Startup aborted: could not connect to MongoDB."
    );

    console.error(error);

    process.exit(1);
  }
}

// ============================================================
// GRACEFUL SHUTDOWN
// ============================================================

async function shutdown(signal) {
  console.log(`\n⚠️ ${signal} received. Shutting down...`);

  try {
    if (keepAliveTimer) clearInterval(keepAliveTimer);
    if (cartReminderTimer) clearInterval(cartReminderTimer);
    // ----------------------------------------------------------
    // Stop accepting new HTTP requests
    // ----------------------------------------------------------
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });

      console.log("✅ HTTP server closed");
    }

    // ----------------------------------------------------------
    // Disconnect MongoDB
    // ----------------------------------------------------------
    await disconnectDB();

    console.log("✅ MongoDB connection closed");
  } catch (error) {
    console.error("❌ Error during shutdown:", error);
  } finally {
    process.exit(0);
  }
}

// ============================================================
// PROCESS SIGNALS
// ============================================================

["SIGINT", "SIGTERM"].forEach((signal) => {
  process.on(signal, () => shutdown(signal));
});

// ============================================================
// ERROR HANDLING
// ============================================================

process.on("unhandledRejection", (reason) => {
  console.error("❌ Unhandled promise rejection:");

  console.error(reason);
});

process.on("uncaughtException", (error) => {
  console.error("❌ Uncaught exception:");

  console.error(error);

  process.exit(1);
});

// ============================================================
// START APPLICATION
// ============================================================

start();
