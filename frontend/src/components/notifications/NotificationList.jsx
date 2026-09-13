import { formatDistanceToNow } from "date-fns";
import { BellIcon, CheckIcon, TrashIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";

const typeIcons = {
  claim_submitted: "📬",
  claim_confirmed: "✅",
  claim_rejected: "❌",
  claim_assigned: "🚗",
  claim_picked_up: "📦",
  claim_delivered: "🎉",
  listing_expiring_soon: "⏰",
  listing_expired: "🔴",
  account_approved: "✅",
  account_suspended: "🚫",
  task_assigned: "📋",
  user_registered: "👤",
  default: "🔔",
};

export const NotificationItem = ({ notification, onMarkRead, onDelete }) => {
  const icon = typeIcons[notification.type] || typeIcons.default;

  return (
    <div
      className={clsx(
        "group relative flex gap-3 px-4 py-3.5 transition-all duration-150 items-center justify-between",
        !notification.isRead ? "bg-primary-50/70 dark:bg-primary-900/10" : "hover:bg-gray-50 dark:hover:bg-dark-elevated"
      )}
    >
      <div className="flex gap-3 items-center min-w-0 flex-1">
        <div className="flex-shrink-0 w-9 h-9 rounded-full bg-white dark:bg-dark-surface border border-gray-200 dark:border-dark-border flex items-center justify-center text-base shadow-sm">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className={clsx("text-sm", !notification.isRead ? "font-bold text-gray-900 dark:text-dark-text" : "font-medium text-gray-700 dark:text-dark-muted")}>
            {notification.title}
          </p>
          <p className="text-xs text-gray-500 dark:text-dark-muted mt-0.5 line-clamp-2">{notification.message}</p>
          <p className="text-xs text-gray-400 dark:text-dark-muted mt-1">
            {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
          </p>
        </div>
      </div>

      {/* Action Controls — Hover to show Delete / Mark Read buttons */}
      <div className="flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity flex-shrink-0 ml-2">
        {!notification.isRead && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onMarkRead?.(notification._id);
            }}
            className="p-2 sm:p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg transition-colors"
            title="Mark as read"
            aria-label="Mark as read"
          >
            <CheckIcon className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete?.(notification._id);
          }}
          className="p-2 sm:p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
          title="Remove notification"
          aria-label="Remove notification"
        >
          <TrashIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const NotificationList = ({ notifications, onMarkRead, onDelete, loading }) => {
  if (loading) {
    return (
      <div className="divide-y divide-gray-100 dark:divide-dark-border">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex gap-3 px-4 py-3 animate-pulse">
            <div className="w-9 h-9 bg-gray-200 dark:bg-dark-border rounded-full" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3 bg-gray-200 dark:bg-dark-border rounded w-3/4" />
              <div className="h-3 bg-gray-200 dark:bg-dark-border rounded w-full" />
              <div className="h-2 bg-gray-200 dark:bg-dark-border rounded w-1/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!notifications?.length) {
    return (
      <div className="flex flex-col items-center py-12 text-center px-4">
        <BellIcon className="w-10 h-10 text-gray-300 dark:text-dark-muted mb-3" />
        <p className="text-sm font-medium text-gray-500 dark:text-dark-muted">No notifications yet</p>
        <p className="text-xs text-gray-400 dark:text-dark-muted mt-1">
          You'll see updates on listings, claims, and deliveries here.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-100 dark:divide-dark-border">
      {notifications.map((n) => (
        <NotificationItem key={n._id} notification={n} onMarkRead={onMarkRead} onDelete={onDelete} />
      ))}
    </div>
  );
};
