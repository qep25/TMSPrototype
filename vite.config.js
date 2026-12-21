import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  server: mode === "api" ? {
    proxy: {
      "/api/projects": {
        target: "http://127.0.0.1:8080",
        rewrite: path => path.replace(/^\/api/, ""),
      },
    },
  } : undefined,
}));
