import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import wails from "@wailsio/runtime/plugins/vite";

export default defineConfig(({ command }) => ({
  plugins: [react(), wails("./bindings")],
  define: {
    PREVIEW: JSON.stringify(
      command === "serve" && process.env.VERTEX_SPLASH_PREVIEW === "1",
    ),
  },
  server: {
    host: "127.0.0.1",
    strictPort: true,
    port: Number(process.env.VITE_PORT || 9245),
  },
  build: { target: "es2022" },
}));
