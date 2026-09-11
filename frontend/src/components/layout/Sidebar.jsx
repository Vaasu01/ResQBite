import { NavLink, Link } from "react-router-dom";
import { ROLE_LABELS } from "@utils/constants.js";
import {
  HomeIcon,
  ClipboardDocumentListIcon,
  UsersIcon,
  TruckIcon,
  DocumentCheckIcon,
  XMarkIcon,
  Cog6ToothIcon,
  DocumentMagnifyingGlassIcon,
  BanknotesIcon,
  ExclamationTriangleIcon,
  ShieldExclamationIcon,
} from "@heroicons/react/24/outline";
import { useAuth } from "@contexts/AuthContext.jsx";
import { useNotifications } from "@contexts/NotificationContext.jsx";
import clsx from "clsx";

const Overlay = ({ show, onClick }) =>
  show ? (
    <div
      className="fixed inset-0 z-30 bg-black/50 dark:bg-black/70 backdrop-blur-xs lg:hidden"
      onClick={onClick}
      aria-hidden="true"
    />
  ) : null;

/* ─── Navigation definitions ────────────────────────────────────────────────── */
const navByRole = {
  admin: [
    { label: "Dashboard",         path: "/admin/dashboard",   icon: HomeIcon },
    { label: "Users",             path: "/admin/users",        icon: UsersIcon },
    { label: "Deliveries",        path: "/admin/deliveries",  icon: TruckIcon },
    { label: "Donor Settlements", path: "/admin/settlements", icon: BanknotesIcon },
    { label: "Reports",           path: "/admin/reports",     icon: ExclamationTriangleIcon },
    { label: "Suspensions",       path: "/admin/suspensions", icon: ShieldExclamationIcon },
    { label: "Audit Logs",        path: "/admin/audit-logs",   icon: DocumentMagnifyingGlassIcon },
  ],
  donor: [
    { label: "Dashboard",     path: "/donor/dashboard",    icon: HomeIcon },
    { label: "My Listings",   path: "/donor/listings",     icon: ClipboardDocumentListIcon },
    { label: "Claims",        path: "/donor/claims",       icon: DocumentCheckIcon },
    { label: "My Earnings",    path: "/donor/earnings",     icon: BanknotesIcon },
  ],

  ngo: [
    { label: "Dashboard",          path: "/ngo/dashboard",      icon: HomeIcon },
    { label: "Browse Food",        path: "/ngo/listings",       icon: ClipboardDocumentListIcon },
    { label: "My Claims",          path: "/ngo/claims",         icon: DocumentCheckIcon },
    { label: "Payouts & Expenses", path: "/ngo/payouts",        icon: BanknotesIcon },
  ],
  volunteer: [
    { label: "Dashboard",      path: "/volunteer/dashboard",  icon: HomeIcon },
    { label: "Delivery Tasks", path: "/volunteer/tasks",      icon: ClipboardDocumentListIcon },
    { label: "My Deliveries",  path: "/volunteer/deliveries", icon: DocumentCheckIcon },
    { label: "My Earnings",    path: "/volunteer/earnings",   icon: BanknotesIcon },
  ],
};

export const Sidebar = ({ isOpen, onClose }) => {
  const { user }        = useAuth();
  const { unreadCount } = useNotifications();
  const navItems   = navByRole[user?.role] || [];

  return (
    <>
      {/* Mobile backdrop */}
      <Overlay show={isOpen} onClick={onClose} />

      <aside
        className={clsx(
          "fixed top-16 left-0 bottom-0 z-40 w-60 sm:w-64 max-w-[calc(100vw-3rem)]",
          "bg-white dark:bg-dark-surface",
          "border-r border-[#E8E2D8] dark:border-dark-border",
          "flex flex-col font-sans",
          "transition-transform duration-300 ease-in-out",
          "lg:translate-x-0",
          isOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"
        )}
        aria-label="Sidebar navigation"
      >
        {/* ── Mobile close row ────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8E2D8] dark:border-dark-border lg:hidden">
          <span className="text-sm font-semibold text-[#1F2420] dark:text-dark-text">Menu</span>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#756F67] hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated transition-colors cursor-pointer"
            aria-label="Close sidebar"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* ── User Name + Role pill ─────────────────────────────────────── */}
        <div className="px-4 pt-4 pb-3 border-b border-[#E8E2D8]/80 dark:border-dark-border/80">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold capitalize text-[#1F2420] dark:text-dark-text leading-none tracking-tight">
              {user?.role === "admin" ? (user?.name || "Administrator") : (user?.organizationName || user?.name)}
            </h2>
            <span
              className={clsx(
                "inline-flex items-center px-2 py-0.5",
                "rounded-md text-[10px] font-bold uppercase tracking-wider flex-shrink-0 bg-[#E5ECE7] text-[#173D29] border border-[#C2D4C8]"
              )}
            >
              {(ROLE_LABELS[user?.role] || user?.role)?.toUpperCase()}
            </span>
          </div>
        </div>

        {/* ── Nav items ───────────────────────────────────────────────── */}
        <nav
          className="flex-1 overflow-y-auto px-3 py-3 space-y-1"
          aria-label="Main navigation"
        >
          {navItems.map(({ label, path, icon: Icon, badge }) => (
            <NavLink
              key={path}
              to={path}
              end
              onClick={onClose}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold",
                  "transition-all duration-150",
                  isActive
                    ? "bg-[#E5ECE7] dark:bg-dark-surface text-[#173D29] dark:text-dark-text font-semibold border border-[#C2D4C8] dark:border-dark-border"
                    : "text-[#756F67] dark:text-dark-muted hover:bg-[#EFEAE2] dark:hover:bg-dark-card hover:text-[#1F2420] dark:hover:text-dark-text"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={clsx(
                      "w-4 h-4 flex-shrink-0 transition-colors",
                      isActive
                        ? "text-[#173D29] dark:text-dark-text"
                        : "text-[#756F67] dark:text-dark-muted"
                    )}
                  />
                  <span className="flex-1 truncate">{label}</span>
                  {badge && unreadCount > 0 && (
                    <span className="ml-auto min-w-[18px] h-[18px] bg-[#A64D45] text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* ── Bottom user card ────────────────────────────────────────── */}
        <div className="border-t border-[#E8E2D8] dark:border-dark-border p-3">
          <Link
            to="/profile"
            onClick={onClose}
            title="Open Profile Settings"
            className="flex items-center gap-3 p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border hover:border-[#173D29]/40 transition-all group cursor-pointer shadow-xs"
          >
            {user?.avatar?.url ? (
              <img
                src={user.avatar.url}
                alt={user.name}
                className="w-8 h-8 rounded-lg object-cover ring-2 ring-white dark:ring-dark-border flex-shrink-0"
              />
            ) : (
              <div
                className={clsx(
                  "w-8 h-8 rounded-lg flex items-center justify-center",
                  "flex-shrink-0 bg-[#E5ECE7] text-[#173D29] text-xs font-bold border border-[#C2D4C8]"
                )}
              >
                {user?.name?.[0]?.toUpperCase() || "U"}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[#1F2420] dark:text-dark-text truncate transition-colors">
                {user?.name}
              </p>
              <p className="text-[11px] text-[#756F67] dark:text-dark-muted truncate">
                {user?.email}
              </p>
            </div>
            <div className="p-1.5 rounded-lg text-[#756F67] group-hover:text-[#173D29] dark:group-hover:text-dark-text group-hover:bg-[#E5ECE7] transition-colors flex-shrink-0">
              <Cog6ToothIcon className="w-4 h-4" />
            </div>
          </Link>
        </div>
      </aside>
    </>
  );
};
