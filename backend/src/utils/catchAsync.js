/**
 * Wraps an async route handler and forwards errors to Express error middleware.
 * Eliminates repetitive try/catch in every controller.
 */
export const catchAsync = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
