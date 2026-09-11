import { verifyAccessToken } from "../utils/tokenUtils.js";
import { userRepository } from "../repositories/index.js";
import { AppError } from "../utils/AppError.js";

/**
 * Verifies the JWT Bearer token and attaches the user to req.user.
 *
 * Hard-blocks:
 *   • Email not verified   — skipped in development (SMTP may not be configured)
 *   • Suspended            — admin blocked the account
 *   • Rejected             — registration was rejected
 *
 * NOTE: "pending" accounts pass through here so /auth/me works.
 * Functional routes use requireActive to block pending users.
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return next(AppError.unauthorized("Authentication required. Please log in."));
    }

    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);

    const user = await userRepository.findById(payload.sub);
    if (!user) {
      return next(AppError.unauthorized("User no longer exists."));
    }

    if (user.status === "suspended") {
      // Check if 7-day suspension period has elapsed for automatic reactivation
      if (user.suspendedUntil && new Date() >= new Date(user.suspendedUntil)) {
        user.status = "active";
        user.suspendedAt = null;
        user.suspendedUntil = null;
        user.suspensionReason = "";
        user.redFlagCount = 0; // Reset all 5 red flags back to 0 (green)
        await user.save();
      } else {
        const untilDate = user.suspendedUntil
          ? new Date(user.suspendedUntil).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "7 days";
        return next(
          AppError.forbidden(
            `Your volunteer account is currently suspended for 7 days. Automatic reactivation: ${untilDate}`
          )
        );
      }
    }
    if (user.status === "rejected") {
      return next(AppError.forbidden("Your account application was rejected."));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};
