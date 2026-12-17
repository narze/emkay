import "./app.css"

import App from "./App.svelte"
import InstallGate from "./lib/InstallGate.svelte"
import {
  currentDevice,
  detectPlatform,
  isStandalone,
  mustInstall,
} from "./lib/install"
import { mount } from "svelte"

const gated = mustInstall(
  detectPlatform(currentDevice()),
  isStandalone(),
  import.meta.env.VERCEL_ENV,
)

const app = mount(gated ? InstallGate : App, {
  target: document.getElementById("app")!,
})

export default app
