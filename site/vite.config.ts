import { resolve } from "node:path";
import { defineConfig } from "vite";

const here = import.meta.dirname;

// Multi-page: each page is a real HTML document (good for SEO, no client router).
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        home: resolve(here, "index.html"),
        evidence: resolve(here, "evidence.html"),
        data: resolve(here, "data.html"),
        pricing: resolve(here, "pricing.html"),
        notFound: resolve(here, "404.html"),
      },
    },
  },
});
