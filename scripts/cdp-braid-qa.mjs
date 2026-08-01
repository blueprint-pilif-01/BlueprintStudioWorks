import { writeFile } from "node:fs/promises"
import { join } from "node:path"

const endpoint = "http://127.0.0.1:9223"
const outputDir = process.argv[2]
if (!outputDir) throw new Error("Missing output directory")

const target = await fetch(
  `${endpoint}/json/new?${encodeURIComponent("http://127.0.0.1:4173/process")}`,
  { method: "PUT" }
).then((response) => response.json())

const socket = new WebSocket(target.webSocketDebuggerUrl)
socket.binaryType = "arraybuffer"
const pending = new Map()
let commandId = 0

socket.addEventListener("message", (event) => {
  const payload =
    typeof event.data === "string"
      ? event.data
      : Buffer.from(event.data).toString("utf8")
  const message = JSON.parse(payload)
  if (!message.id) return
  const callback = pending.get(message.id)
  if (!callback) return
  pending.delete(message.id)
  if (message.error) callback.reject(new Error(message.error.message))
  else callback.resolve(message.result)
})

await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true })
  socket.addEventListener("error", reject, { once: true })
})
console.log("connected", target.id)

function send(method, params = {}) {
  const id = ++commandId
  socket.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

await send("Page.enable")
await send("Runtime.enable")
await send("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
})
await sleep(3500)

async function wheel(count) {
  for (let index = 0; index < count; index += 1) {
    await send("Input.dispatchMouseEvent", {
      type: "mouseWheel",
      x: 720,
      y: 450,
      deltaX: 0,
      deltaY: 100,
    })
    await sleep(55)
  }
  await sleep(750)
}

async function capture(name) {
  const state = await send("Runtime.evaluate", {
    expression: `JSON.stringify((() => {
      const effectiveOpacity = (node) => {
        let opacity = 1;
        for (let element = node; element; element = element.parentElement) {
          opacity *= Number.parseFloat(getComputedStyle(element).opacity || "1");
        }
        return opacity;
      };
      return {
        headings: [...document.querySelectorAll("h2")]
          .map((element) => ({ text: element.textContent.trim(), opacity: effectiveOpacity(element) }))
          .filter((entry) => entry.opacity > 0.02),
        canvases: [...document.querySelectorAll("canvas")]
          .map((element) => ({ opacity: effectiveOpacity(element), width: element.width, height: element.height }))
          .filter((entry) => entry.opacity > 0.02),
      };
    })())`,
    returnByValue: true,
  })
  const screenshot = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
  })
  await writeFile(join(outputDir, `${name}.png`), Buffer.from(screenshot.data, "base64"))
  console.log(name, state.result.value)
}

await wheel(138)
await capture("braid-spread")
await wheel(16)
await capture("braid-forming")
await wheel(11)
await capture("braid-complete")

socket.close()
await fetch(`${endpoint}/json/close/${target.id}`)
