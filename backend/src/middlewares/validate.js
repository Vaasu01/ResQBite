import Joi from "joi";
import { AppError } from "../utils/AppError.js";

/**
 * Middleware factory that validates req.body against a Joi schema.
 * On error, passes a 422 AppError to next().
 */
export const validate = (schema, options = {}) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
      ...options,
    });

    if (error) {
      const messages = error.details.map((d) => d.message.replace(/['"]/g, ""));
      return next(AppError.unprocessable("Validation failed.", messages));
    }

    req.body = value; // Replace body with sanitized/coerced value
    next();
  };
};

/**
 * Validates req.query against a Joi schema.
 */
export const validateQuery = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const messages = error.details.map((d) => d.message.replace(/['"]/g, ""));
      return next(AppError.badRequest(`Invalid query parameters: ${messages.join("; ")}`));
    }

    req.query = value;
    next();
  };
};
