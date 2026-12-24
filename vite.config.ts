import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  plugins: [tailwind()],
  build:
    mode === "lib"
      ? {
          lib: {
            entry: "src/index.ts",
            formats: ["es"],
            fileName: "index",
            cssFileName: "style",
          },
          rollupOptions: {
            external: [
              "react",
              "react/jsx-runtime",
              "react-dom",
              "jszip",
              "lucide-react",
              "exceljs",
            ],
          },
        }
      : { outDir: "dist-demo" },
}));
