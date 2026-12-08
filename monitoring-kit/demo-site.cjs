// A stand-in monitored site, for trying the hub and the conformance checker
// without a real one. Plain node:http, the kit and nothing else.
//
//   DEMO_KEY=<at least 32 characters> PORT=4099 node demo-site.cjs
//
//   GET  /api/health                  public
//   GET  /api/monitor/summary         needs the key
//   POST /api/monitor/browser-error   same-origin reports
//   GET  /boom                        answers 500, so an incident appears
//   GET  /break  and  /mend           make the "database" check fail / hold
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { createMonitor } = require("./monitor-kit.cjs");

const port = Number(process.env.PORT || 4099);
let broken = false;
const monitor = createMonitor({
  site: process.env.DEMO_SITE || "demo",
  key: process.env.DEMO_KEY,
  dir: process.env.DEMO_DIR || path.join(os.tmpdir(), `monitor-demo-${port}`),
  checks: [
    {
      id: "database",
      label: "Baza de date",
      critical: true,
      run: () => {
        if (broken) throw Object.assign(new Error("down"), { code: "ECONNREFUSED" });
      },
    },
    { id: "email", label: "E-mailuri", run: () => true },
  ],
});

const server = http.createServer((req, res) => {
  monitor.watch(req, res, () => {
    const url = String(req.url).split("?")[0];
    if (url === "/api/health") return void monitor.health(req, res);
    if (url === "/api/monitor/summary") return void monitor.summary(req, res);
    if (url === "/api/monitor/browser-error" && req.method === "POST")
      return void monitor.browserError(req, res);
    if (url === "/break" || url === "/mend") {
      broken = url === "/break";
      res.end("ok");
      return;
    }
    if (url === "/boom") {
      const error = new TypeError("Cannot read properties of undefined (reading 'price')");
      monitor.errorHandler(error, req, res, () => {
        res.statusCode = 500;
        res.end("error");
      });
      return;
    }
    res.statusCode = 404;
    res.end("not found");
  });
});
server.listen(port, "127.0.0.1", () => {
  console.log(`demo site on http://127.0.0.1:${port} (summary ${monitor.enabled ? "on" : "off: set DEMO_KEY"})`);
});
