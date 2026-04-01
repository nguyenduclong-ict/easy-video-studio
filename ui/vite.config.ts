import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const devServerPort = Number.parseInt(
  process.env.DEV_SERVER_PORT ?? "5176",
  10,
);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "./",
  resolve: {
    alias: {
      "@": "./src",
    },
  },
  server: {
    port: Number.isFinite(devServerPort) ? devServerPort : 5176,
    strictPort: true,
    watch: process.env.DISABLE_WATCH ? { ignored: ["**/*"] } : {},
  },
});
