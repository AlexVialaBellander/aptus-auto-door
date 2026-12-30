import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

import home from "./home.json" with { type: "json" }

const here = (name: string) => resolve(import.meta.dirname, name)

/** The website: `npm run site`. It works in any folder of a web server, like a project's GitHub Pages. */
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    // What the door service writes into the page, see app.py.
    { name: "street", transformIndexHtml: (html) => html.replace("{}", JSON.stringify(home.street)) },
  ],
  build: {
    license: { fileName: "assets/licences.txt" },
    rolldownOptions: { input: [here("index.html"), here("phone.html")] },
  },
  resolve: { alias: { "@": here("../src") } },
})
