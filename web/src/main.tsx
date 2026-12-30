import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { App } from "@/app"
import { answerTouches } from "@/lib/feel"
import "@/index.css"

const root = document.getElementById("root")
if (!root) throw new Error("no #root")
answerTouches()
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
)
