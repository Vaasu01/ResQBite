import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { authService } from "@services/authService.js";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Re-hydrate session on app load (prioritize tab-isolated sessionStorage)
  useEffect(() => {
    const token = sessionStorage.getItem("accessToken") || localStorage.getItem("accessToken");
    if (!token) {
      setLoading(false);
      return;
    }
    if (!sessionStorage.getItem("accessToken")) {
      sessionStorage.setItem("accessToken", token);
    }
    authService
      .getMe()
      .then((res) => setUser(res.data.data))
      .catch(() => {
        sessionStorage.removeItem("accessToken");
        localStorage.removeItem("accessToken");
      })
      .finally(() => setLoading(false));
  }, []);

  // Listen for forced logout from axios interceptor (refresh token expired)
  useEffect(() => {
    const handler = () => {
      setUser(null);
      sessionStorage.removeItem("accessToken");
      localStorage.removeItem("accessToken");
    };
    window.addEventListener("auth:logout", handler);
    return () => window.removeEventListener("auth:logout", handler);
  }, []);

  const login = useCallback(async (credentials) => {
    const res = await authService.login(credentials);
    setUser(res.data.data.user);
    return res.data.data.user;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const updateUser = useCallback((updates) => {
    setUser((prev) => (prev ? { ...prev, ...updates } : prev));
  }, []);

  /**
   * Resend verification email.
   * When called while authenticated, uses the /me endpoint.
   * When called before login, pass the user's email.
   */
  const resendVerification = useCallback(async (email) => {
    await authService.resendVerification(email);
  }, []);

  /**
   * Re-fetch the current user from the server and sync local state.
   * Useful after email verification or admin approval.
   */
  const refreshUser = useCallback(async () => {
    try {
      const res = await authService.getMe();
      setUser(res.data.data);
      return res.data.data;
    } catch {
      return null;
    }
  }, []);

  const value = {
    user,
    loading,
    isAuthenticated: !!user,
    isEmailVerified: user?.isEmailVerified ?? false,
    login,
    logout,
    updateUser,
    refreshUser,
    resendVerification,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
