import axios from "axios";

const BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "http://localhost:5000/api/v1" : "");

const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // Send cookies (refresh token)
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
});

// ─── Request Interceptor: Attach access token (prioritize tab-isolated sessionStorage) ───
apiClient.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem("accessToken") || localStorage.getItem("accessToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      if (!sessionStorage.getItem("accessToken")) {
        sessionStorage.setItem("accessToken", token);
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ─── Response Interceptor: Auto-refresh on 401 ───────────────────────────────
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Only auto-retry on 401 for safe read-only (GET) requests.
    // POST/PUT/PATCH/DELETE are mutations — replaying them creates duplicates.
    const isSafeMethod = originalRequest.method?.toLowerCase() === "get";

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url.includes("/auth/") &&
      isSafeMethod
    ) {
      if (isRefreshing) {
        // Only queue GET requests — mutations must not be replayed
        if (!isSafeMethod) {
          return Promise.reject(error);
        }
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );
        const newToken = data.data.accessToken;
        sessionStorage.setItem("accessToken", newToken);
        localStorage.setItem("accessToken", newToken);
        apiClient.defaults.headers.common.Authorization = `Bearer ${newToken}`;
        processQueue(null, newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        sessionStorage.removeItem("accessToken");
        localStorage.removeItem("accessToken");
        window.dispatchEvent(new Event("auth:logout"));
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // Automatic 1-time retry for transient network glitches / timeouts / 502/503/504 on safe GET requests
    if (
      isSafeMethod &&
      !originalRequest._retryCount &&
      (!error.response || [408, 502, 503, 504].includes(error.response.status))
    ) {
      originalRequest._retryCount = 1;
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return apiClient(originalRequest);
    }

    return Promise.reject(error);
  }
);

export default apiClient;
