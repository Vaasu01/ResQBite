import { cache } from "../config/cache.js";
import { logger } from "../utils/logger.js";

/**
 * Route-level cache middleware.
 *
 * Usage:
 *   router.get("/overview", cacheRoute(120), adminController.getOverview);
 *
 * @param {number}   ttlS      Cache TTL in seconds (default: 60)
 * @param {Function} keyFn     Optional function (req) => string to build the cache key.
 *                             Defaults to `${req.method}:${req.originalUrl}`
 */
export const cacheRoute = (ttlS = 60, keyFn = null) => {
  return (req, res, next) => {
    // Never cache non-GET or authenticated mutations
    if (req.method !== "GET") return next();

    const key = keyFn ? keyFn(req) : `${req.method}:${req.originalUrl}`;
    const hit  = cache.get(key);

    if (hit) {
      logger.debug(`[Cache] HIT  ${key}`);
      res.setHeader("X-Cache", "HIT");
      return res.json(hit);
    }

    // Monkey-patch res.json to capture and store the response
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      // Only cache 2xx responses
      if (res.statusCode >= 200 && res.statusCode < 300) {
        cache.set(key, body, ttlS);
        logger.debug(`[Cache] MISS ${key} (stored ${ttlS}s)`);
      }
      res.setHeader("X-Cache", "MISS");
      return originalJson(body);
    };

    next();
  };
};

/**
 * Invalidate all cache entries that start with a given prefix.
 * Call this in service methods that mutate the relevant data.
 *
 * Examples:
 *   invalidateCache("GET:/api/v1/listings")
 *   invalidateCache("GET:/api/v1/admin")
 */
export const invalidateCache = (prefix) => {
  cache.delPattern(prefix);
};
