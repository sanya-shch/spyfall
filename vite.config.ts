import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import { defineConfig } from "vitest/config";

// GitHub Pages serves the project site from /<repo>/.
export default defineConfig({
  base: "/spyfall/",
  plugins: [
    react(),
    // Keeps the legacy `import { ReactComponent as X } from "./x.svg"` syntax working.
    svgr({
      include: "**/*.svg",
      svgrOptions: { exportType: "named", ref: true, titleProp: true },
    }),
  ],
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
  },
});
