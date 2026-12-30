import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The page only loads files from itself, so nothing is packed into data: links.
  // The packages it is built from want their licences to come along.
  build: { assetsInlineLimit: 0, license: { fileName: "assets/licences.txt" } },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
