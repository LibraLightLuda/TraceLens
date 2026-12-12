import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  worker: { format: "es" },
  server: {
    fs: {
      deny: ["**/.lab/**", "**/.env*", "**/.git/**", "**/*.key", "**/*.pem"],
    },
    proxy: { "/api": "http://127.0.0.1:47183" },
  },
});
