import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

// Banc isolé : aucune variable d'environnement ni aucun client de production.
export default defineConfig({
  envDir: false,
  cacheDir: "node_modules/.vite-settings-preview",
  optimizeDeps: { entries: ["settings-preview/index.html"] },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      {
        find: /^(?:\.{1,2}\/)+(?:lib\/)?supabase$/,
        replacement: path.resolve("src/settings-preview/backend.ts"),
      },
      {
        find: /^(?:\.{1,2}\/)+hooks\/useAuth$/,
        replacement: path.resolve("src/settings-preview/context.ts"),
      },
      {
        find: /^(?:\.{1,2}\/)+hooks\/useWorkspace$/,
        replacement: path.resolve("src/settings-preview/context.ts"),
      },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  server: { host: "127.0.0.1", port: 3103, strictPort: true },
});
