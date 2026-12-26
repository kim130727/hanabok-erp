import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

const FONT_PLACEHOLDER = "/__hanabok_font__/";

function externalizeLibFonts(): Plugin {
  const fonts = new Set<string>();
  return {
    name: "hanabok-lib-fonts",
    enforce: "pre",
    transform(code, id) {
      const cleanId = id.split("?")[0].replaceAll("\\", "/");
      if (!cleanId.endsWith("/src/index.css")) return null;
      return code.replaceAll(
        /url\(["']\.\.\/font\/Kimjungchul_Font\/otf\/([^"']+)["']\)/g,
        (_match, file: string) => {
          fonts.add(file);
          return `url("${FONT_PLACEHOLDER}${file}")`;
        },
      );
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        for (const file of fonts) {
          this.emitFile({
            type: "asset",
            fileName: `fonts/${file}`,
            source: readFileSync(
              resolve(process.cwd(), "font/Kimjungchul_Font/otf", file),
            ),
          });
        }
        for (const asset of Object.values(bundle)) {
          if (
            asset.type === "asset" &&
            asset.fileName.endsWith(".css") &&
            typeof asset.source === "string"
          ) {
            asset.source = asset.source.replaceAll(
              FONT_PLACEHOLDER,
              "./fonts/",
            );
          }
        }
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  resolve: { dedupe: ["exceljs"] },
  plugins: [
    ...(mode === "app"
      ? [
          {
            name: "app-entry",
            transformIndexHtml: {
              order: "pre" as const,
              handler: (html: string) =>
                html.replace("/demo/main.tsx", "/adapters/main.tsx"),
            },
          },
        ]
      : []),
    ...(mode === "lib" ? [externalizeLibFonts()] : []),
    tailwind(),
  ],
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
      : { outDir: mode === "app" ? "dist-app" : "dist-demo" },
}));
