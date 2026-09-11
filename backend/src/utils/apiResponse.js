/**
 * Standardized API response helpers.
 * Every controller uses these to ensure consistent envelope shape.
 */

export const successResponse = (res, { statusCode = 200, message = "Success", data = null, meta = null } = {}) => {
  const payload = { success: true, message };
  if (data !== null) payload.data = data;
  if (meta !== null) payload.meta = meta;
  return res.status(statusCode).json(payload);
};

export const errorResponse = (res, { statusCode = 500, message = "Internal Server Error", errors = null } = {}) => {
  const payload = { success: false, message };
  if (errors !== null) payload.errors = errors;
  return res.status(statusCode).json(payload);
};

export const paginatedResponse = (res, { data, total, page, limit, message = "Success" }) => {
  const totalPages = Math.ceil(total / limit);
  return res.status(200).json({
    success: true,
    message,
    data,
    meta: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  });
};
