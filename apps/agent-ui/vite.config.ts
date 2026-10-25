import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sourceLogoNames = ["figma", "visual-studio-code", "chrome", "google-keep-2020", "google-photos"] as const;

// Bundle only the referenced, full-color source marks. The dock must render offline.
const sourceLogos = {
  name: "snipwise-source-logos",
  resolveId(id: string) { return id === "virtual:source-logos" ? "\0virtual:source-logos" : null; },
  load(id: string) {
    if (id !== "\0virtual:source-logos") return null;
    const catalog = JSON.parse(readFileSync(require.resolve("@iconify-json/logos/icons.json"), "utf8")) as {
      width?: number;
      height?: number;
      icons: Record<string, { body: string; width?: number; height?: number }>;
    };
    const logos = Object.fromEntries(sourceLogoNames.map(name => {
      const icon = catalog.icons[name];
      const width = icon.width ?? catalog.width ?? 256;
      const height = icon.height ?? catalog.height ?? 256;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${icon.body}</svg>`;
      return [name, `data:image/svg+xml,${encodeURIComponent(svg)}`];
    }));
    return `export default ${JSON.stringify(logos)};`;
  },
};

export default defineConfig({
  plugins: [tailwindcss(), sourceLogos],
  server: { host: "127.0.0.1" },
  build: { outDir: "dist" },
});
