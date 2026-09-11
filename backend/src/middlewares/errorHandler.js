import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";
import { env } from "../config/env.js";

/**
 * Normalizes known Mongoose/JWT errors into AppError instances.
 */
const normalizeError = (err) => {
  // Mongoose CastError (invalid ObjectId)
  if (err.name === "CastError") {
    return AppError.badRequest(`Invalid ${err.path}: "${err.value}"`);
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    return AppError.conflict(`A record with this ${field} already exists.`);
  }

  // Mongoose ValidationError
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return AppError.unprocessable("Validation failed.", messages);
  }

  // JWT errors (shouldn't reach here if tokenUtils is used, but safety net)
  if (err.name === "JsonWebTokenError") return AppError.unauthorized("Invalid token.");
  if (err.name === "TokenExpiredError") return AppError.unauthorized("Token expired.");

  // Multer errors
  if (err.code === "LIMIT_FILE_SIZE") {
    return AppError.badRequest("File too large. Maximum size is 5MB.");
  }
  if (err.code === "LIMIT_FILE_COUNT") {
    return AppError.badRequest("Too many files. Maximum is 5 images per listing.");
  }

  return err;
};

/**
 * Global Express error handler.
 * Must be registered last, after all routes.
 */
export const errorHandler = (err, req, res, next) => {
  const normalized = normalizeError(err);

  const statusCode = normalized.statusCode || 500;
  const isOperational = normalized.isOperational === true;

  // Log all errors; 5xx as error, 4xx as warn
  if (statusCode >= 500) {
    logger.error({
      message: normalized.message,
      stack: normalized.stack,
      path: req.path,
      method: req.method,
      statusCode,
    });
  } else {
    logger.warn({
      message: normalized.message,
      path: req.path,
      method: req.method,
      statusCode,
    });
  }

  const response = {
    success: false,
    message: normalized.message || "An unexpected error occurred.",
  };

  if (normalized.errors) response.errors = normalized.errors;

  // Include stack trace in development only
  if (env.isDevelopment() && !isOperational) {
    response.stack = normalized.stack;
  }

  return res.status(statusCode).json(response);
};

/**
 * 404 handler — must be registered after all routes.
 */
export const notFoundHandler = (req, res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found.`));
};
