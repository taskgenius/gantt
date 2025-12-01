import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@taskgenius/gantt": resolve(__dirname, "../../src/index.ts"),
    },
  },
});
