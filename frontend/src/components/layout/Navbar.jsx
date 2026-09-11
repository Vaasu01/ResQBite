import { Fragment, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Menu, Transition } from "@headlessui/react";
import {
  BellIcon,
  ChevronDownIcon,
  Bars3Icon,
  ArrowRightOnRectangleIcon,
  Cog6ToothIcon,
  SunIcon,
  MoonIcon,
} from "@heroicons/react/24/outline";
import { useAuth } from "@contexts/AuthContext.jsx";
import { useNotifications } from "@contexts/NotificationContext.jsx";
import { useTheme } from "@contexts/ThemeContext.jsx";
import clsx from "clsx";

const dashboardPaths = {
  admin: "/admin/dashboard",
  donor: "/donor/dashboard",
  ngo: "/ngo/dashboard",
  volunteer: "/volunteer/dashboard",
};

export const Navbar = ({ onMenuToggle }) => {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-16 bg-[#FAF7F2]/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-[#E8E2D8] dark:border-dark-border transition-colors">
      <div className="flex items-center h-full px-4 gap-2">

        {/* Mobile hamburger */}
        <button
          onClick={onMenuToggle}
          className="p-2 rounded-xl text-[#756F67] dark:text-dark-muted hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated hover:text-[#1F2420] transition-colors lg:hidden"
          aria-label="Toggle menu"
        >
          <Bars3Icon className="w-5 h-5" />
        </button>

        {/* Logo */}
        <Link
          to={dashboardPaths[user?.role] || "/"}
          className="flex items-center gap-2 font-serif font-bold text-[#173D29] dark:text-dark-text text-lg flex-shrink-0"
        >
          <img src="/favicon.svg" alt="ResQBite" className="w-7 h-7 object-contain" />
          <span className="hidden sm:block tracking-tight font-semibold">ResQBite</span>
        </Link>

        <div className="flex-1" />

        {/* Dark mode toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-xl text-[#756F67] dark:text-dark-muted hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated transition-colors cursor-pointer"
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDark
            ? <SunIcon className="w-5 h-5 text-amber-400" />
            : <MoonIcon className="w-5 h-5" />
          }
        </button>

        {/* Notifications Bell Icon */}
        <Link
          to="/notifications"
          className="relative p-2 rounded-xl text-[#756F67] dark:text-dark-muted hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated transition-colors cursor-pointer"
          aria-label={`Notifications${unreadCount > 0 ? ` — ${unreadCount} unread` : ""}`}
        >
          <BellIcon className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 min-w-[16px] h-4 bg-[#A64D45] text-white text-[10px] font-bold rounded-full flex items-center justify-center px-0.5">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Link>

        {/* User menu */}
        <Menu as="div" className="relative">
          <Menu.Button className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated transition-colors focus:outline-none cursor-pointer">
            {user?.avatar?.url ? (
              <img src={user.avatar.url} alt={user.name} className="w-8 h-8 rounded-xl object-cover ring-2 ring-white dark:ring-dark-border" />
            ) : (
              <div className="w-8 h-8 rounded-xl bg-[#E5ECE7] dark:bg-primary-900/30 flex items-center justify-center">
                <span className="text-sm font-bold text-[#173D29] dark:text-primary-400">
                  {user?.name?.[0]?.toUpperCase() || "U"}
                </span>
              </div>
            )}
            <div className="hidden sm:block text-left">
              <p className="text-sm font-semibold text-[#1F2420] dark:text-dark-text max-w-[120px] truncate leading-none">
                {user?.name}
              </p>
            </div>
            <ChevronDownIcon className="w-3.5 h-3.5 text-[#756F67] hidden sm:block" />
          </Menu.Button>

          <Transition
            as={Fragment}
            enter="transition ease-out duration-100" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100"
            leave="transition ease-in duration-75"  leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95"
          >
            <Menu.Items className="absolute right-0 mt-2 w-56 bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-xs py-1.5 focus:outline-none z-50">
              {/* User info */}
              <div className="px-4 py-3 border-b border-[#E8E2D8] dark:border-dark-border">
                <p className="text-sm font-semibold text-[#1F2420] dark:text-dark-text truncate">{user?.name}</p>
                <p className="text-xs text-[#756F67] dark:text-dark-muted truncate mt-0.5">{user?.email}</p>
              </div>

              <div className="py-1">
                <Menu.Item>
                  {({ active }) => (
                    <Link
                      to="/profile"
                      className={clsx(
                        "flex items-center gap-2.5 px-4 py-2 text-sm text-[#1F2420] dark:text-dark-text transition-colors rounded-xl mx-1 font-medium",
                        active && "bg-[#E5ECE7] text-[#173D29]"
                      )}
                    >
                      <Cog6ToothIcon className="w-4 h-4 text-[#756F67] dark:text-dark-muted" />
                      Profile & Settings
                    </Link>
                  )}
                </Menu.Item>

                <Menu.Item>
                  {({ active }) => (
                    <button
                      onClick={handleLogout}
                      className={clsx(
                        "flex items-center gap-2.5 w-full px-4 py-2 text-sm text-[#A64D45] dark:text-red-400 transition-colors rounded-xl mx-1 font-medium cursor-pointer",
                        active && "bg-[#FAF4EE]"
                      )}
                    >
                      <ArrowRightOnRectangleIcon className="w-4 h-4" />
                      Sign Out
                    </button>
                  )}
                </Menu.Item>
              </div>
            </Menu.Items>
          </Transition>
        </Menu>
      </div>
    </header>
  );
};
