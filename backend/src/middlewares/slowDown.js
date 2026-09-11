import slowDown from "express-slow-down";
import { env } from "../config/env.js";

/**
 * Progressive delay middleware — starts slowing requests after SLOW_DOWN_AFTER
 * requests in the rate-limit window. Adds 100 ms per extra request up to 2 s.
 * Applied globally on /api/v1 before the hard rate limiter.
 */
export const apiSlowDown = slowDown({
  windowMs:    env.RATE_LIMIT_WINDOW_MS,
  delayAfter:  env.SLOW_DOWN_AFTER,
  delayMs:     (used) => (used - env.SLOW_DOWN_AFTER) * 100,
  maxDelayMs:  2000,
  skip:        () => !env.isProduction() || env.isTest(),
  validate:    { delayMs: false }, // suppress deprecation warning in v2
});
