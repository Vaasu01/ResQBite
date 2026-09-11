/**
 * Middleware that parses specific req.body fields from JSON strings to objects.
 * Used on multipart/form-data routes where nested objects arrive as stringified JSON.
 *
 * Usage: parseFormDataJson("pickupAddress", "location", "allergens", "tags")
 */
export const parseFormDataJson = (...fields) => {
  return (req, _res, next) => {
    for (const field of fields) {
      if (req.body[field] && typeof req.body[field] === "string") {
        try {
          req.body[field] = JSON.parse(req.body[field]);
        } catch {
          // Leave as-is; Joi validation will catch the invalid value
        }
      }
    }
    // Also coerce boolean strings from FormData ("true"/"false" → true/false)
    const boolFields = ["isVegetarian", "isVegan", "isHalal", "isGlutenFree"];
    for (const field of boolFields) {
      if (req.body[field] === "true") req.body[field] = true;
      else if (req.body[field] === "false") req.body[field] = false;
    }
    // Coerce quantity and price to number
    if (req.body.quantity !== undefined) {
      req.body.quantity = Number(req.body.quantity);
    }
    if (req.body.price !== undefined && req.body.price !== "") {
      req.body.price = Number(req.body.price);
    }
    next();
  };
};
