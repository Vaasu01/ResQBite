import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/database.js";
import { configureCloudinary } from "./config/cloudinary.js";
import { getTransporter } from "./config/mailer.js";
import { startExpiryJob, startPriorityRefreshJob } from "./jobs/expiryJob.js";
import { startCleanupJobs } from "./jobs/cleanupJob.js";
import { logger } from "./utils/logger.js";

const startupTime = Date.now();
let server;

// ─── Graceful shutdown ────────────────────────────────────────────────────────
const shutdown = async (signal, exitCode = 0) => {
  logger.info(`\n[Server] ${signal} received — shutting down gracefully…`);

  // Stop accepting new connections
  if (server) {
    server.close(async () => {
      logger.info("[Server] HTTP server closed.");
      await disconnectDB();
      logger.info(`[Server] Shutdown complete. Uptime: ${Math.round((Date.now() - startupTime) / 1000)}s`);
      process.exit(exitCode);
    });
  } else {
    process.exit(exitCode);
  }

  // Force kill after 15 seconds
  setTimeout(() => {
    logger.error("[Server] Forced shutdown — timeout exceeded.");
    process.exit(1);
  }, 15_000).unref();
};

// ─── Process signal handlers ──────────────────────────────────────────────────
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason, promise) => {
  logger.error({ message: "Unhandled Promise Rejection", reason, promise });
  shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
  logger.error({ message: "Uncaught Exception", err });
  process.exit(1);
});

// ─── Startup ──────────────────────────────────────────────────────────────────
const start = async () => {
  logger.info("─".repeat(60));
  logger.info(`🥗  ${env.APP_NAME} v${env.APP_VERSION}`);
  logger.info(`    Environment : ${env.NODE_ENV}`);
  logger.info(`    Node.js     : ${process.version}`);
  logger.info(`    PID         : ${process.pid}`);
  logger.info("─".repeat(60));

  // 1. Connect to MongoDB
  await connectDB();

  // 2. Configure external services
  configureCloudinary();
  if (!env.isTest()) {
    getTransporter(); // Warm up SMTP pool
  }

  // 3. Background jobs (not in test mode)
  if (!env.isTest()) {
    startExpiryJob();
    startPriorityRefreshJob();
    startCleanupJobs();
  }

  // 4. Start HTTP server
  server = app.listen(env.PORT, () => {
    const boot = Date.now() - startupTime;
    const mem  = process.memoryUsage();

    logger.info("─".repeat(60));
    logger.info(`🚀  Server listening on port ${env.PORT}  (boot: ${boot}ms)`);
    logger.info(`    Health  : http://localhost:${env.PORT}/api/v1/health`);
    logger.info(`    Deep    : http://localhost:${env.PORT}/api/v1/health/deep`);
    if (env.SWAGGER_ENABLED) {
      logger.info(`    Docs    : http://localhost:${env.PORT}/api/docs`);
    }
    logger.info(
      `    Memory  : heap ${Math.round(mem.heapUsed / 1024 / 1024)}MB / ${Math.round(mem.heapTotal / 1024 / 1024)}MB`
    );
    logger.info("─".repeat(60));
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      logger.error(`[Server] Port ${env.PORT} is already in use (EADDRINUSE). Please kill the process using port ${env.PORT} or set a different PORT in .env.`);
      process.exit(1);
    } else {
      logger.error("[Server] HTTP server error:", err);
    }
  });

  // 5. Periodic memory reporting in production
  if (env.isProduction()) {
    setInterval(() => {
      const m = process.memoryUsage();
      logger.info({
        message:   "[Metrics] Memory usage",
        heapUsed:  `${Math.round(m.heapUsed  / 1024 / 1024)}MB`,
        heapTotal: `${Math.round(m.heapTotal / 1024 / 1024)}MB`,
        rss:       `${Math.round(m.rss       / 1024 / 1024)}MB`,
        external:  `${Math.round(m.external  / 1024 / 1024)}MB`,
      });
    }, 5 * 60 * 1000).unref(); // Every 5 minutes
  }

  return server;
};

start().catch((err) => {
  logger.error("[Server] Failed to start:", err);
  process.exit(1);
});
