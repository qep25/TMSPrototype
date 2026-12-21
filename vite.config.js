import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  server: mode === "api" ? {
    proxy: {
      "/api/projects": {
        target: `http://127.0.0.1:${process.env.TMS_API_PORT || "8081"}`,
        rewrite: path => path.replace(/^\/api/, ""),
      },
    },
  } : undefined,
}));
