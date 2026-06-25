import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Чтобы не настраивать CORS отдельно в дев-режиме: фронтенд на :5173
      // ходит на /api/* и Vite сам перенаправляет это на бэкенд :4000.
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
});
