import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import mongoSanitize from "express-mongo-sanitize";
import xssClean from "xss-clean";
import hpp from "hpp";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";

import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";
import { swaggerSpec } from "./config/swagger.js";

// ─── Custom middleware ────────────────────────────────────────────────────────
import { requestId }    from "./middlewares/requestId.js";
import { responseTime } from "./middlewares/responseTime.js";
import { apiSlowDown }  from "./middlewares/slowDown.js";

// ─── Routes ──────────────────────────────────────────────────────────────────
import healthRoutes       from "./routes/healthRoutes.js";
import authRoutes         from "./routes/authRoutes.js";
import listingRoutes      from "./routes/listingRoutes.js";
import claimRoutes        from "./routes/claimRoutes.js";
import adminRoutes        from "./routes/adminRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import mapRoutes          from "./routes/mapRoutes.js";
import walletRoutes       from "./routes/v1/walletRoutes.js";
import reportRoutes       from "./routes/reportRoutes.js";
import paymentRoutes      from "./routes/paymentRoutes.js";


// ─── Error handling ───────────────────────────────────────────────────────────
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";

const app = express();

// ─── Trust proxy (required when behind nginx/load balancer) ──────────────────
app.set("trust proxy", 1);

// ─── Request ID (must be first) ───────────────────────────────────────────────
app.use(requestId);

// ─── Response time header ─────────────────────────────────────────────────────
app.use(responseTime);

// ─── Security headers ─────────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy:     env.isProduction() ? undefined : false,
    hsts: env.isProduction()
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
  })
);

// ─── CORS ─────────────────────────────────────────────────────────────────────
const allowedOrigins = [
  env.CLIENT_URL,
  "http://localhost:5173",
  "http://localhost:3000",
].filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS blocked: ${origin}`));
    },
    credentials:    true,
    methods:        ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
    exposedHeaders: ["X-Request-ID", "X-Response-Time", "X-Cache"],
  })
);

// ─── Body parsing ─────────────────────────────────────────────────────────────
app.use(
  express.json({
    limit: "1mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser(env.COOKIE_SECRET));

// ─── Compression ──────────────────────────────────────────────────────────────
app.use(
  compression({
    level: 6,
    threshold: 1024, // Only compress responses > 1KB
    filter: (req, res) => {
      if (req.headers["x-no-compression"]) return false;
      return compression.filter(req, res);
    },
  })
);

// ─── HTTP request logging ─────────────────────────────────────────────────────
if (!env.isTest()) {
  app.use(
    morgan(env.isProduction() ? "combined" : "dev", {
      stream: { write: (msg) => logger.http(msg.trim()) },
      skip:   (req) => req.path.startsWith("/api/v1/health"),
    })
  );
}

// ─── Data sanitization ────────────────────────────────────────────────────────
app.use(mongoSanitize({ replaceWith: "_" }));
app.use(xssClean());
app.use(
  hpp({
    whitelist: ["sort", "fields", "page", "limit"], // Allow array-like query params
  })
);

// ─── Progressive slow-down (before hard rate limit) ──────────────────────────
app.use("/api/v1", apiSlowDown);

// ─── Global rate limiter ──────────────────────────────────────────────────────
app.use(
  "/api/v1",
  rateLimit({
    windowMs:       env.RATE_LIMIT_WINDOW_MS,
    max:            env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders:   false,
    keyGenerator:   (req) => req.ip,
    message:        { success: false, message: "Too many requests. Please try again later." },
    skip:           () => !env.isProduction() || env.isTest(),
  })
);

// ─── Swagger UI ───────────────────────────────────────────────────────────────
if (env.SWAGGER_ENABLED) {
  const swaggerOptions = {
    customSiteTitle: `${env.APP_NAME} API Docs`,
    customCss: `
      .topbar { background: #16a34a; }
      .topbar-wrapper img { content: url(''); }
      .topbar-wrapper::after { content: "🥗 RescueBite API"; color: white; font-weight: bold; font-size: 18px; }
    `,
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      tryItOutEnabled: !env.isProduction(),
    },
  };

  // Optional Basic Auth on docs in production
  if (env.isProduction() && env.SWAGGER_USER && env.SWAGGER_PASS) {
    app.use("/api/docs", (req, res, next) => {
      const auth = req.headers.authorization;
      if (auth && auth.startsWith("Basic ")) {
        const [user, pass] = Buffer.from(auth.slice(6), "base64").toString().split(":");
        if (user === env.SWAGGER_USER && pass === env.SWAGGER_PASS) return next();
      }
      res.setHeader("WWW-Authenticate", 'Basic realm="RescueBite API Docs"');
      return res.status(401).send("Unauthorized");
    });
  }

  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, swaggerOptions)
  );

  // Raw spec endpoint for tooling
  app.get("/api/docs/spec.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.json(swaggerSpec);
  });

  logger.info(`📚 Swagger docs available at /api/docs`);
}

// ─── Health routes ────────────────────────────────────────────────────────────
app.use("/api/v1/health", healthRoutes);

// ─── API routes ───────────────────────────────────────────────────────────────
app.use("/api/v1/auth",          authRoutes);
app.use("/api/v1/listings",      listingRoutes);
app.use("/api/v1/claims",        claimRoutes);
app.use("/api/v1/admin",         adminRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/map",           mapRoutes);
app.use("/api/v1/wallet",        walletRoutes);
app.use("/api/v1/reports",       reportRoutes);
app.use("/api/v1/payments",      paymentRoutes);


// ─── API versioning info ──────────────────────────────────────────────────────
app.get("/api", (_req, res) => {
  res.json({
    name:       env.APP_NAME,
    version:    env.APP_VERSION,
    apiVersion: "v1",
    docs:       env.SWAGGER_ENABLED ? "/api/docs" : "disabled",
    health:     "/api/v1/health",
    base:       "/api/v1",
  });
});

// ─── Error handling ───────────────────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
