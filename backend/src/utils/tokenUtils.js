import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "./AppError.js";

export const signAccessToken = (payload) => {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    issuer: "rescuebite",
  });
};

export const signRefreshToken = (payload) => {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
    issuer: "rescuebite",
  });
};

export const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "rescuebite" });
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw AppError.unauthorized("Access token expired.");
    }
    throw AppError.unauthorized("Invalid access token.");
  }
};

export const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET, { issuer: "rescuebite" });
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw AppError.unauthorized("Refresh token expired. Please log in again.");
    }
    throw AppError.unauthorized("Invalid refresh token.");
  }
};

export const generateTokenPair = (userId, role) => {
  const payload = { sub: userId, role };
  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
  };
};

/**
 * Returns cookie options appropriate for the environment.
 */
export const getRefreshTokenCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction(),
  sameSite: env.isProduction() ? "strict" : "lax",
  maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
  path: "/api/v1/auth",
});
