import { v4 as uuidv4 } from "uuid";

/**
 * Attaches a unique request ID to every request.
 * - Reads X-Request-ID from the incoming headers (allows tracing from gateway/LB).
 * - Falls back to a new UUID v4.
 * - Sets X-Request-ID on the response so clients can correlate.
 */
export const requestId = (req, res, next) => {
  const id = req.headers["x-request-id"] || uuidv4();
  req.id = id;
  res.setHeader("X-Request-ID", id);
  next();
};
