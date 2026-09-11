/**
 * Custom application error class.
 * Carries an HTTP status code so the error handler can respond appropriately.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, errors = null) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.isOperational = true; // Distinguish from unexpected programmer errors
    this.errors = errors;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, errors = null) {
    return new AppError(message, 400, errors);
  }

  static unauthorized(message = "Unauthorized") {
    return new AppError(message, 401);
  }

  static forbidden(message = "Forbidden") {
    return new AppError(message, 403);
  }

  static notFound(message = "Resource not found") {
    return new AppError(message, 404);
  }

  static conflict(message = "Conflict") {
    return new AppError(message, 409);
  }

  static unprocessable(message, errors = null) {
    return new AppError(message, 422, errors);
  }

  static tooManyRequests(message = "Too many requests") {
    return new AppError(message, 429);
  }

  static internal(message = "Internal Server Error") {
    return new AppError(message, 500);
  }

  static internalServerError(message = "Internal Server Error") {
    return new AppError(message, 500);
  }
}
