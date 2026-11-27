import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const BUILD_VERSION = new Date().toISOString();

function emitVersionFilePlugin() {
  return {
    name: "emit-version-json",
    closeBundle() {
      const distDir = path.resolve(__dirname, "dist");
      if (fs.existsSync(distDir)) {
        fs.writeFileSync(
          path.join(distDir, "version.json"),
          JSON.stringify({ version: BUILD_VERSION }, null, 2),
          "utf-8"
        );
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), emitVersionFilePlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_VERSION),
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/media": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:8000",
        ws: true,
      },
    },
  },
});
