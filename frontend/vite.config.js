import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // ── Registration ──────────────────────────────────────────────────────
      registerType: "autoUpdate",
      injectRegister: "auto",

      // ── Strategy: GenerateSW (Workbox handles SW generation) ──────────────
      strategies: "generateSW",

      // ── Dev support (service worker active in dev for testing) ────────────
      devOptions: {
        enabled: false, // keep SW out of dev to avoid stale-cache confusion
      },

      // ── Web App Manifest ──────────────────────────────────────────────────
      manifest: {
        name: "ResQBite",
        short_name: "ResQBite",
        description: "ResQBite — Turning Surplus into Sustenance",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait-primary",
        // Terracotta accent — matches existing theme-color in index.html
        theme_color: "#C56B4B",
        // Warm ivory background — matches the ResQBite luxury design system
        background_color: "#F8F4EE",
        lang: "en",
        categories: ["food", "social", "utilities"],
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },

      // ── Workbox configuration ─────────────────────────────────────────────
      workbox: {
        // ── Precache: only static build assets ──────────────────────────────
        // Precache JS/CSS/HTML/font chunks produced by Vite.
        // We intentionally exclude API routes, dynamic data, and anything
        // under /api/ from caching to prevent stale food listings,
        // payment state, claims, OTPs, or reservation data appearing offline.
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff,woff2}"],

        // ── Runtime caching: SAFE assets only ───────────────────────────────
        runtimeCaching: [
          // Google Fonts stylesheets — network-first with cache fallback
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "resqbite-google-fonts-stylesheets",
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
            },
          },
          // Google Fonts files (woff2) — cache-first, long-lived
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "resqbite-google-fonts-webfonts",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Static public images (food-placeholder, home hero images)
          // NetworkFirst so fresh images are preferred; cache is fallback only.
          {
            urlPattern: /\/images\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "resqbite-static-images",
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
              },
              networkTimeoutSeconds: 5,
            },
          },
          // ── EXPLICITLY EXCLUDED from caching ──────────────────────────────
          // All /api/* requests must NOT be cached — claims, reservations,
          // payments, Razorpay state, OTPs, settlements, and user data must
          // always be fetched fresh from the network.
          // (No entry = no caching. Workbox only caches what's listed here.)
        ],

        // Never cache API routes — belt-and-suspenders exclusion
        navigateFallbackDenylist: [/^\/api\//],

        // App shell navigation fallback for SPA routing
        navigateFallback: "/index.html",

        // Clean up outdated caches on SW activation
        cleanupOutdatedCaches: true,

        // Skip waiting so new SW activates immediately on update
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@components": path.resolve(__dirname, "src/components"),
      "@pages": path.resolve(__dirname, "src/pages"),
      "@layouts": path.resolve(__dirname, "src/layouts"),
      "@hooks": path.resolve(__dirname, "src/hooks"),
      "@contexts": path.resolve(__dirname, "src/contexts"),
      "@services": path.resolve(__dirname, "src/services"),
      "@utils": path.resolve(__dirname, "src/utils"),
      "@assets": path.resolve(__dirname, "src/assets"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom", "react-router-dom"],
          maps: ["@react-google-maps/api"],
          charts: ["recharts"],
          forms: ["react-hook-form", "@hookform/resolvers", "zod"],
        },
      },
    },
  },
});
