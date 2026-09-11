import { AppError } from "../utils/AppError.js";

/**
 * Role-based access control middleware factory.
 * Usage: authorize("admin", "ngo")
 */
export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) return next(AppError.unauthorized("Authentication required."));
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        AppError.forbidden(
          `Access denied. Required role(s): ${allowedRoles.join(", ")}.`
        )
      );
    }
    next();
  };
};

/**
 * Require the account to be in 'active' status.
 * Some routes (e.g. profile read) may be accessible to pending users, so this
 * is applied selectively rather than in authenticate.
 */
export const requireActive = (req, res, next) => {
  if (!req.user) return next(AppError.unauthorized("Authentication required."));
  if (req.user.role === "admin" || req.user.status === "active") {
    return next();
  }
  return next(
    AppError.forbidden(
      "Your account is not yet active. Please wait for admin approval."
    )
  );
};
