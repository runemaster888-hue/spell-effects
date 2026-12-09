import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  // Relative paths so the build works on GitHub Pages project sites (user.github.io/repo/)
  base: "./",
  server: {
    // Lets Owlbear Rodeo load the extension from `npm run dev`
    cors: true,
  },
  build: {
    rollupOptions: {
      input: {
        background: resolve(__dirname, "background.html"),
        settings: resolve(__dirname, "settings.html"),
      },
    },
  },
});
