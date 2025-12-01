import { defineConfig } from "vite";
import { resolve } from "path";
import dts from "vite-plugin-dts";
import fs from "fs";
import type { Plugin } from "vite";

/**
 * Custom plugin to bundle CSS files in order
 */
const emitStyles = (): Plugin => ({
  name: "emit-gantt-styles",
  apply: "build",
  generateBundle() {
    const stylesDir = resolve(__dirname, "src/styles");
    const cssFiles = ["variables.css", "base.css", "timeline.css", "tasks.css", "sidebar.css", "dependencies.css"];

    const cssContents: string[] = [];
    for (const file of cssFiles) {
      const filePath = resolve(stylesDir, file);
      if (fs.existsSync(filePath)) {
        cssContents.push(
          `/* === ${file} === */\n${fs.readFileSync(filePath, "utf-8")}`,
        );
      }
    }

    this.emitFile({
      type: "asset",
      fileName: "styles.css",
      source: cssContents.join("\n\n"),
    });
  },
});

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        headless: resolve(__dirname, "src/headless.ts"),
        "adapters/dayjs": resolve(__dirname, "src/adapters/DayJsAdapter.ts"),
        "adapters/native": resolve(__dirname, "src/adapters/NativeDateAdapter.ts"),
      },
      formats: ["es", "cjs"],
      fileName: (format, entryName) => {
        const ext = format === "es" ? "js" : "cjs";
        return `${entryName}.${ext}`;
      },
    },
    rollupOptions: {
      external: ["dayjs"],
      output: {
        exports: "named",
        globals: {
          dayjs: "dayjs",
        },
      },
    },
    sourcemap: true,
    minify: "terser",
    terserOptions: {
      compress: {
        drop_console: true,
      },
    },
  },
  plugins: [
    dts({
      include: ["src"],
      outDir: "dist",
      rollupTypes: true,
    }),
    emitStyles(),
  ],
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
    },
  },
});
