import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load the correct .env file based on NODE_ENV
const envFile =
  process.env.NODE_ENV === "production"
    ? ".env.production"
    : process.env.NODE_ENV === "test"
    ? ".env.test"
    : ".env";

dotenv.config({ path: path.resolve(__dirname, "../../", envFile) });
// Fall back to .env if the specific file doesn't exist
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const required = (key) => {
  if (!process.env[key]) {
    throw new Error(`[Config] Missing required environment variable: ${key}`);
  }
  return process.env[key];
};

const optional = (key, defaultValue) =>
  process.env[key] !== undefined ? process.env[key] : defaultValue;

export const env = {
  // ─── App ────────────────────────────────────────────────────────────────────
  NODE_ENV:    optional("NODE_ENV", "development"),
  PORT:        parseInt(optional("PORT", "5000"), 10),
  APP_NAME:    optional("APP_NAME", "RescueBite"),
  APP_VERSION: optional("APP_VERSION", "1.0.0"),

  // ─── MongoDB ─────────────────────────────────────────────────────────────────
  // Support both MONGO_URI (our naming) and MONGODB_URI (provided credentials)
  get MONGO_URI() {
    const val = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!val) throw new Error("[Config] Missing required env var: MONGO_URI or MONGODB_URI");
    return val;
  },
  /**
   * Atlas replica-set name — required for transactions.
   * Leave empty for standalone (dev/test).
   */
  MONGO_REPLICA_SET:    optional("MONGO_REPLICA_SET", ""),
  MONGO_MIN_POOL_SIZE:  parseInt(optional("MONGO_MIN_POOL_SIZE", "2"), 10),
  MONGO_MAX_POOL_SIZE:  parseInt(optional("MONGO_MAX_POOL_SIZE", "10"), 10),
  MONGO_SERVER_SELECTION_TIMEOUT_MS: parseInt(
    optional("MONGO_SERVER_SELECTION_TIMEOUT_MS", "5000"), 10
  ),
  MONGO_SOCKET_TIMEOUT_MS: parseInt(
    optional("MONGO_SOCKET_TIMEOUT_MS", "45000"), 10
  ),

  // ─── JWT ─────────────────────────────────────────────────────────────────────
  // Support both JWT_ACCESS_SECRET (our naming) and JWT_SECRET (provided credentials)
  get JWT_ACCESS_SECRET() {
    const val = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
    if (!val) throw new Error("[Config] Missing required env var: JWT_ACCESS_SECRET or JWT_SECRET");
    return val;
  },
  get JWT_REFRESH_SECRET() {
    const val = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    if (!val) throw new Error("[Config] Missing required env var: JWT_REFRESH_SECRET");
    return val;
  },
  JWT_ACCESS_EXPIRES_IN: optional("JWT_ACCESS_EXPIRES_IN", "365d"),
  JWT_REFRESH_EXPIRES_IN: optional("JWT_REFRESH_EXPIRES_IN", "365d"),

  // ─── Cloudinary ──────────────────────────────────────────────────────────────
  CLOUDINARY_CLOUD_NAME: optional("CLOUDINARY_CLOUD_NAME", ""),
  CLOUDINARY_API_KEY:    optional("CLOUDINARY_API_KEY", ""),
  CLOUDINARY_API_SECRET: optional("CLOUDINARY_API_SECRET", ""),
  CLOUDINARY_FOLDER:     optional("CLOUDINARY_FOLDER", "rescuebite"),
  /** Max file size in bytes for image uploads */
  UPLOAD_MAX_SIZE_MB:    parseInt(optional("UPLOAD_MAX_SIZE_MB", "2"), 10),

  // ─── SMTP ────────────────────────────────────────────────────────────────────
  // Support both SMTP_USER/SMTP_PASS (our naming) and SMTP_EMAIL/SMTP_PASSWORD (provided)
  SMTP_HOST:   optional("SMTP_HOST", "smtp.gmail.com"),
  SMTP_PORT:   parseInt(optional("SMTP_PORT", "587"), 10),
  SMTP_SECURE: optional("SMTP_SECURE", "false") === "true",
  SMTP_USER:   process.env.SMTP_USER || process.env.SMTP_EMAIL || "",
  SMTP_PASS:   process.env.SMTP_PASS || process.env.SMTP_PASSWORD || "",
  EMAIL_FROM:  optional("EMAIL_FROM", `RescueBite <${process.env.SMTP_EMAIL || process.env.SMTP_USER || "noreply@rescuebite.org"}>`),

  // ─── Cache ───────────────────────────────────────────────────────────────────
  /** Redis URL — if empty, falls back to in-process LRU cache */
  REDIS_URL:    optional("REDIS_URL", ""),
  CACHE_TTL_S:  parseInt(optional("CACHE_TTL_S", "60"), 10),        // 60 s default
  CACHE_MAX_KEYS: parseInt(optional("CACHE_MAX_KEYS", "500"), 10),

  // ─── Security ────────────────────────────────────────────────────────────────
  CLIENT_URL:    optional("CLIENT_URL", "http://localhost:5173"),
  COOKIE_SECRET: optional("COOKIE_SECRET", "fallback_cookie_secret"),

  RATE_LIMIT_WINDOW_MS: parseInt(optional("RATE_LIMIT_WINDOW_MS", "900000"), 10),
  RATE_LIMIT_MAX:       parseInt(optional("RATE_LIMIT_MAX", "100"), 10),
  /** express-slow-down: start delaying after this many req in window */
  SLOW_DOWN_AFTER: parseInt(optional("SLOW_DOWN_AFTER", "50"), 10),

  // ─── Auth token expiry ───────────────────────────────────────────────────────
  PASSWORD_RESET_EXPIRES_MINUTES: parseInt(
    optional("PASSWORD_RESET_EXPIRES_MINUTES", "30"), 10
  ),
  EMAIL_VERIFY_EXPIRES_MINUTES: parseInt(
    optional("EMAIL_VERIFY_EXPIRES_MINUTES", "1440"), 10
  ),

  // ─── Swagger ─────────────────────────────────────────────────────────────────
  SWAGGER_ENABLED: optional("SWAGGER_ENABLED", "true") === "true",
  SWAGGER_USER:    optional("SWAGGER_USER", ""),    // Basic auth for prod docs
  SWAGGER_PASS:    optional("SWAGGER_PASS", ""),

  // ─── Monitoring ──────────────────────────────────────────────────────────────
  /** Optional Sentry DSN — leave empty to disable */
  SENTRY_DSN: optional("SENTRY_DSN", ""),
  /** Log level override: error | warn | info | http | debug */
  LOG_LEVEL: optional("LOG_LEVEL", ""),

  // ─── Razorpay ─────────────────────────────────────────────────────────────
  RAZORPAY_KEY_ID:         optional("RAZORPAY_KEY_ID", ""),
  RAZORPAY_KEY_SECRET:     optional("RAZORPAY_KEY_SECRET", ""),
  RAZORPAY_WEBHOOK_SECRET: optional("RAZORPAY_WEBHOOK_SECRET", ""),
  PLATFORM_SERVICE_FEE_PERCENT: parseFloat(optional("PLATFORM_SERVICE_FEE_PERCENT", "5")),

  // ─── Helpers ─────────────────────────────────────────────────────────────────
  isProduction:  () => process.env.NODE_ENV === "production",
  isDevelopment: () => process.env.NODE_ENV === "development",
  isTest:        () => process.env.NODE_ENV === "test",
};

