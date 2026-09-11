import { createContext, useContext, useState, useEffect, useCallback } from "react";

const ThemeContext = createContext(null);

/**
 * Manages light/dark mode.
 * - Persists to localStorage under "rescuebite-theme"
 * - Falls back to system preference on first visit
 * - Toggles the "dark" class on <html>
 */
export const ThemeProvider = ({ children }) => {
  const [isDark, setIsDark] = useState(() => {
    const stored = localStorage.getItem("rescuebite-theme");
    if (stored) return stored === "dark";
    // System preference
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  // Apply / remove .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("rescuebite-theme", isDark ? "dark" : "light");
  }, [isDark]);

  // Listen for system preference changes (only when user hasn't explicitly chosen)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e) => {
      if (!localStorage.getItem("rescuebite-theme")) {
        setIsDark(e.matches);
      }
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const toggleTheme = useCallback(() => setIsDark((d) => !d), []);
  const setLight    = useCallback(() => setIsDark(false), []);
  const setDark     = useCallback(() => setIsDark(true),  []);

  return (
    <ThemeContext.Provider value={{ isDark, toggleTheme, setLight, setDark }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
};
