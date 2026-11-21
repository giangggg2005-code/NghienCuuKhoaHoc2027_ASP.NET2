import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    server: {
      fs: {
        allow: [
          fileURLToPath(new URL(".", import.meta.url)),
          fileURLToPath(new URL("../shared", import.meta.url)),
        ],
      },
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: env.API_PROXY_TARGET || "http://127.0.0.1:5080",
          changeOrigin: true,
        },
        "/socket.io": {
          target: env.API_PROXY_TARGET || "http://127.0.0.1:5080",
          ws: true,
          changeOrigin: false,
        },
      },
    },
  };
});
