/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  darkMode: "class", // toggle by adding/removing .dark on <html>
  theme: {
    extend: {
      colors: {
        // Primary — ResQBite Terracotta theme
        primary: {
          50:  "#FCFAF7",
          100: "#F5E8E2",
          200: "#E8D1C7",
          300: "#DBAA98",
          400: "#D0876E",
          500: "#C56B4B",
          600: "#B0593B",
          700: "#8F4937",
          800: "#73392A",
          900: "#582B1F",
          950: "#3D1D14",
        },
        // Secondary — orange accent
        secondary: {
          50:  "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f97316",
          600: "#ea580c",
          700: "#c2410c",
          800: "#9a3412",
          900: "#7c2d12",
        },
        // Accent — amber
        accent: {
          50:  "#fefce8",
          100: "#fef9c3",
          200: "#fef08a",
          300: "#fde047",
          400: "#facc15",
          500: "#eab308",
          600: "#ca8a04",
        },
        // Dark-mode surface tokens
        dark: {
          bg:       "#0f1117",
          surface:  "#1a1d27",
          border:   "#2a2d3e",
          card:     "#1e2130",
          elevated: "#252838",
          text:     "#e2e8f0",
          muted:    "#94a3b8",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card:        "0 1px 3px 0 rgb(0 0 0/0.08), 0 1px 2px -1px rgb(0 0 0/0.06)",
        "card-hover":"0 4px 12px -2px rgb(0 0 0/0.12), 0 2px 6px -1px rgb(0 0 0/0.08)",
        "card-dark": "0 1px 3px 0 rgb(0 0 0/0.4)",
        "glow-green":"0 0 20px rgb(22 163 74/0.35)",
        "glow-sm":   "0 0 8px  rgb(22 163 74/0.25)",
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
      animation: {
        "fade-in":        "fadeIn 0.2s ease-in-out",
        "fade-up":        "fadeUp 0.3s ease-out",
        "slide-in":       "slideIn 0.3s ease-out",
        "slide-down":     "slideDown 0.2s ease-out",
        "scale-in":       "scaleIn 0.15s ease-out",
        "skeleton-pulse": "skeletonPulse 1.8s ease-in-out infinite",
        "spin-slow":      "spin 2s linear infinite",
        "bounce-gentle":  "bounceGentle 2s ease-in-out infinite",
        "count-up":       "fadeUp 0.5s ease-out",
      },
      keyframes: {
        fadeIn: {
          "0%":   { opacity: "0" },
          "100%": { opacity: "1" },
        },
        fadeUp: {
          "0%":   { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        slideIn: {
          "0%":   { transform: "translateX(-16px)", opacity: "0" },
          "100%": { transform: "translateX(0)",     opacity: "1" },
        },
        slideDown: {
          "0%":   { transform: "translateY(-8px)",  opacity: "0" },
          "100%": { transform: "translateY(0)",     opacity: "1" },
        },
        scaleIn: {
          "0%":   { transform: "scale(0.95)", opacity: "0" },
          "100%": { transform: "scale(1)",    opacity: "1" },
        },
        skeletonPulse: {
          "0%, 100%": { opacity: "1" },
          "50%":      { opacity: "0.4" },
        },
        bounceGentle: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%":      { transform: "translateY(-4px)" },
        },
      },
      transitionDuration: {
        250: "250ms",
      },
      spacing: {
        sidebar: "16rem", // 256px — matches w-64
      },
    },
  },
  plugins: [],
};
