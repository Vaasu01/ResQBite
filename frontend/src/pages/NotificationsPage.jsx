import { useEffect, useState, useCallback } from "react";
import { notificationService } from "@services/notificationService.js";
import { NotificationList } from "@components/notifications/NotificationList.jsx";
import { Button } from "@components/ui/Button.jsx";
import { Pagination } from "@components/ui/Pagination.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { useNotifications } from "@contexts/NotificationContext.jsx";
import { usePagination } from "@hooks/usePagination.js";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(null);
  const { fetchUnreadCount, clearUnread } = useNotifications();
  const { page, limit, setTotal, goToPage, totalPages, hasNext, hasPrev } = usePagination(20);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationService.getAll({ page, limit });
      setNotifications(res.data.data || []);
      setTotal(res.data.meta?.total || 0);
      setPageError(null);
    } catch {
      setPageError("Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, setTotal]);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  const handleMarkRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      fetchUnreadCount();
    } catch { /* silent */ }
  };

  const handleDelete = async (id) => {
    try {
      await notificationService.delete(id);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      fetchUnreadCount();
    } catch {
      setPageError("Failed to remove notification.");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      clearUnread();
    } catch {
      setPageError("Failed to mark all as read.");
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="max-w-2xl mx-auto space-y-4 animate-fade-up">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError(null)}
          className="mb-2"
        />
      )}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl lg:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">Notifications</h1>
          {unreadCount > 0 && (
            <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">{unreadCount} unread</p>
          )}
        </div>
        {unreadCount > 0 && (
          <Button variant="secondary" size="sm" onClick={handleMarkAllRead} className="w-full sm:w-auto">
            Mark All Read
          </Button>
        )}
      </div>

      <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-xs overflow-hidden">
        <NotificationList
          notifications={notifications}
          onMarkRead={handleMarkRead}
          onDelete={handleDelete}
          loading={loading}
        />
        {totalPages > 1 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={goToPage}
            hasNext={hasNext}
            hasPrev={hasPrev}
          />
        )}
      </div>
    </div>
  );
}
