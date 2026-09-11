import responseTimeLib from "response-time";
import { logger } from "../utils/logger.js";

/**
 * Adds X-Response-Time header and logs slow requests (> 1000 ms).
 */
export const responseTime = responseTimeLib((req, res, time) => {
  const ms = Math.round(time);
  res.setHeader("X-Response-Time", `${ms}ms`);

  // Log slow requests
  if (ms > 1000) {
    logger.warn({
      message:  "Slow request detected",
      method:   req.method,
      path:     req.originalUrl,
      statusCode: res.statusCode,
      duration: `${ms}ms`,
      requestId: req.id,
    });
  }
});
