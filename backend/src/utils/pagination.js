/**
 * Extracts and normalizes pagination params from query string.
 */
export const getPaginationParams = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

/**
 * Build a sort object from a query string like "createdAt:desc,title:asc".
 * Falls back to defaultSort if not provided.
 */
export const getSortParams = (query, defaultSort = { createdAt: -1 }) => {
  if (!query.sort) return defaultSort;
  const sort = {};
  query.sort.split(",").forEach((field) => {
    const [key, order] = field.split(":");
    sort[key] = order === "asc" ? 1 : -1;
  });
  return sort;
};
