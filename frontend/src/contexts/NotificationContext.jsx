import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { notificationService } from "@services/notificationService.js";
import { useAuth } from "./AuthContext.jsx";

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await notificationService.getUnreadCount();
      setUnreadCount(res.data.data.count);
    } catch (_) {
      // Silently fail
    }
  }, [isAuthenticated]);

  // Poll every 60 seconds while authenticated
  useEffect(() => {
    fetchUnreadCount();
    if (!isAuthenticated) return;
    const interval = setInterval(fetchUnreadCount, 60_000);
    return () => clearInterval(interval);
  }, [isAuthenticated, fetchUnreadCount]);

  const decrementUnread = useCallback(() => {
    setUnreadCount((c) => Math.max(0, c - 1));
  }, []);

  const clearUnread = useCallback(() => setUnreadCount(0), []);

  return (
    <NotificationContext.Provider
      value={{ unreadCount, fetchUnreadCount, decrementUnread, clearUnread }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
};
