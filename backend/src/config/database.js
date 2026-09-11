import mongoose from "mongoose";
import dns from "dns";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

// Configure public DNS servers to resolve MongoDB Atlas SRV URIs without querySrv ECONNREFUSED errors
const setupDnsResolvers = () => {
  try {
    dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);
  } catch {
    // Ignore if custom DNS setting is disallowed in restricted environment
  }
};

/**
 * Build Mongoose connection options.
 * Works for both local standalone and MongoDB Atlas replica sets.
 */
const buildOptions = () => {
  const opts = {
    minPoolSize:              env.MONGO_MIN_POOL_SIZE,
    maxPoolSize:              env.MONGO_MAX_POOL_SIZE,
    serverSelectionTimeoutMS: env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 10_000,
    socketTimeoutMS:          env.MONGO_SOCKET_TIMEOUT_MS || 45_000,
    connectTimeoutMS:         10_000,
    heartbeatFrequencyMS:     10_000,
    readPreference: env.isProduction() ? "secondaryPreferred" : "primary",
  };

  if (env.MONGO_REPLICA_SET && !env.MONGO_URI.includes("mongodb+srv")) {
    opts.replicaSet = env.MONGO_REPLICA_SET;
  }

  return opts;
};

export const connectDB = async (retries = 5, delayMs = 3000) => {
  // Pre-configure DNS for Atlas SRV resolution
  if (env.MONGO_URI.includes("mongodb+srv")) {
    setupDnsResolvers();
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    const t0 = Date.now();
    try {
      await mongoose.connect(env.MONGO_URI, buildOptions());

      const host    = mongoose.connection.host;
      const dbName  = mongoose.connection.name;
      const isAtlas = env.MONGO_URI.includes("mongodb+srv");
      const elapsed = Date.now() - t0;

      logger.info(`[DB] Connected  host=${host}  db=${dbName}  ${isAtlas ? "(Atlas)" : "(local)"}  ${elapsed}ms`);

      // Event listeners for monitoring (attach once)
      if (mongoose.connection.listenerCount("error") === 0) {
        mongoose.connection.on("error",        (err) => logger.error("[DB] Connection error:", err));
        mongoose.connection.on("disconnected", ()    => logger.warn("[DB] Disconnected — will auto-reconnect"));
        mongoose.connection.on("reconnected",  ()    => logger.info("[DB] Reconnected"));
        mongoose.connection.on("close",        ()    => logger.info("[DB] Connection closed"));
      }

      if (env.isDevelopment()) {
        mongoose.set("debug", (coll, op, ...args) => {
          logger.debug(`[Mongoose] ${coll}.${op}`, ...args);
        });
      }

      return; // Connection successful
    } catch (error) {
      const elapsed = Date.now() - t0;
      logger.warn(`[DB] Connection attempt ${attempt}/${retries} failed after ${elapsed}ms: ${error.message}`);

      if (attempt < retries) {
        logger.info(`[DB] Retrying connection in ${delayMs / 1000}s...`);
        await new Promise((res) => setTimeout(res, delayMs));
      } else {
        logger.error(`[DB] All ${retries} connection attempts failed. Check internet connection, MongoDB Atlas IP Whitelist, or URI credentials.`);
        process.exit(1);
      }
    }
  }
};

export const disconnectDB = async () => {
  try {
    await mongoose.connection.close();
    logger.info("[DB] Connection closed gracefully.");
  } catch (err) {
    logger.error("[DB] Error closing connection:", err);
  }
};

export const supportsTransactions = () =>
  mongoose.connection.readyState === 1 &&
  (!!mongoose.connection.replicaSet || !!env.MONGO_REPLICA_SET);
