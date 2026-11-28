import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { snapshotsPlugin } from "./snapshots-plugin";

const SNAPSHOTS_DIR = fileURLToPath(new URL("../snapshots", import.meta.url));

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), tailwindcss(), snapshotsPlugin(SNAPSHOTS_DIR)],
  server: { port: 5178 },
  preview: { port: 5178 },
});
