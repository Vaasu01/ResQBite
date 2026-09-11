import { useState, useCallback } from "react";

/**
 * Generic hook for wrapping API calls with loading/error state.
 * Usage:
 *   const { data, loading, error, execute } = useApi(listingService.getAll);
 *   useEffect(() => { execute({ page: 1 }); }, []);
 */
export const useApi = (apiFn) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const execute = useCallback(
    async (...args) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFn(...args);
        setData(res.data.data ?? res.data);
        return res.data;
      } catch (err) {
        const message =
          err.response?.data?.message || err.message || "Something went wrong.";
        setError(message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [apiFn]
  );

  return { data, loading, error, execute };
};
