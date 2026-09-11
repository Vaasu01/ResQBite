import { Router } from "express";
import mongoose from "mongoose";
import os from "os";
import { env } from "../config/env.js";
import { cache } from "../config/cache.js";

const router = Router();

const formatBytes = (b) => {
  if (b < 1024)       return `${b} B`;
  if (b < 1048576)    return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1073741824) return `${(b / 1048576).toFixed(1)} MB`;
  return `${(b / 1073741824).toFixed(2)} GB`;
};

const formatUptime = (s) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600)  / 60);
  return `${d}d ${h}h ${m}m`;
};

/** GET /api/v1/health — fast shallow health check */
router.get("/", (_req, res) => {
  res.json({
    success:     true,
    status:      "ok",
    name:        env.APP_NAME,
    version:     env.APP_VERSION,
    environment: env.NODE_ENV,
    timestamp:   new Date().toISOString(),
  });
});

/** GET /api/v1/health/deep — full dependency check */
router.get("/deep", async (_req, res) => {
  const checks = {};
  let overallStatus = "ok";

  // ── MongoDB ──────────────────────────────────────────────────────────────────
  try {
    const dbState = mongoose.connection.readyState;
    // 1 = connected, 2 = connecting
    if (dbState === 1) {
      // Ping to confirm connectivity
      await mongoose.connection.db.admin().ping();
      checks.mongodb = { status: "ok", state: "connected" };
    } else {
      checks.mongodb  = { status: "degraded", state: dbState === 2 ? "connecting" : "disconnected" };
      overallStatus   = "degraded";
    }
  } catch (err) {
    checks.mongodb = { status: "error", message: err.message };
    overallStatus  = "error";
  }

  // ── Memory ───────────────────────────────────────────────────────────────────
  const mem    = process.memoryUsage();
  const heapPct = Math.round((mem.heapUsed / mem.heapTotal) * 100);
  checks.memory = {
    status:        heapPct < 90 ? "ok" : "warning",
    heapUsed:      formatBytes(mem.heapUsed),
    heapTotal:     formatBytes(mem.heapTotal),
    heapUsedPct:   `${heapPct}%`,
    rss:           formatBytes(mem.rss),
    external:      formatBytes(mem.external),
  };
  if (heapPct >= 90) overallStatus = overallStatus === "ok" ? "warning" : overallStatus;

  // ── System ───────────────────────────────────────────────────────────────────
  const loadAvg = os.loadavg();
  const cpuCount = os.cpus().length;
  checks.system = {
    status:   "ok",
    platform: os.platform(),
    arch:     os.arch(),
    cpus:     cpuCount,
    loadAvg:  loadAvg.map((l) => l.toFixed(2)),
    load1m:   `${((loadAvg[0] / cpuCount) * 100).toFixed(1)}%`,
    totalMem: formatBytes(os.totalmem()),
    freeMem:  formatBytes(os.freemem()),
  };

  // ── Process ──────────────────────────────────────────────────────────────────
  checks.process = {
    status:  "ok",
    pid:     process.pid,
    uptime:  formatUptime(Math.floor(process.uptime())),
    nodeVersion: process.version,
    env:     env.NODE_ENV,
  };

  // ── Cache ────────────────────────────────────────────────────────────────────
  checks.cache = {
    status: "ok",
    type:   env.REDIS_URL ? "redis" : "in-memory LRU",
    ...cache.stats(),
  };

  const httpStatus = overallStatus === "error" ? 503 : overallStatus === "degraded" ? 207 : 200;

  return res.status(httpStatus).json({
    success:   httpStatus === 200,
    status:    overallStatus,
    timestamp: new Date().toISOString(),
    checks,
  });
});

/** GET /api/v1/health/ready — Kubernetes readiness probe */
router.get("/ready", (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  if (ready) {
    return res.json({ success: true, status: "ready" });
  }
  return res.status(503).json({ success: false, status: "not ready", reason: "database not connected" });
});

/** GET /api/v1/health/live — Kubernetes liveness probe */
router.get("/live", (_req, res) => {
  res.json({ success: true, status: "alive", pid: process.pid });
});

export default router;
