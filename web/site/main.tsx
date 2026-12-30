import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { answerTouches } from "@/lib/feel"
import { Page } from "./page"
import { askInstead, OWNER, PretendDoor } from "./pretend"
import "./site.css"

const root = document.getElementById("root")
if (!root) throw new Error("no #root")
window.door = new PretendDoor()
askInstead(window.door, OWNER)
answerTouches()
createRoot(root).render(
  <StrictMode>
    <Page door={window.door} />
  </StrictMode>
)
