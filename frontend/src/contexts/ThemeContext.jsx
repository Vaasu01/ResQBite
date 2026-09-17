import { createContext, useContext, useState, useEffect, useCallback } from "react";

const ThemeContext = createContext(null);

/**
 * Manages light/dark mode.
 * - Persists to localStorage under "rescuebite-theme"
 * - Falls back to system preference on first visit
 * - Toggles the "dark" class on <html>
 */
export const ThemeProvider = ({ children }) => {
  const [isDark, setIsDark] = useState(false);

  // Always enforce light mode — remove .dark class and lock localStorage to light
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    localStorage.setItem("rescuebite-theme", "light");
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
