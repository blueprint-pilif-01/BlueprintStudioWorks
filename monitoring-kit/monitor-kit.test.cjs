// Tests of the kit itself. Run from this folder:  node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { createMonitor, MONITOR_CONTRACT } = require("./monitor-kit.cjs");

const KEY = "k".repeat(40);
const folders = [];
function folder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "monitor-kit-"));
  folders.push(dir);
  return dir;
}
test.after(() => {
  for (const dir of folders) fs.rmSync(dir, { recursive: true, force: true });
});

/** A plain node:http site around a monitor, the way demo-site.cjs does it. */
async function site(options = {}) {
  const monitor = createMonitor({ site: "test", key: KEY, dir: folder(), ...options });
  const server = http.createServer((req, res) => {
    monitor.watch(req, res, () => {
      const url = String(req.url).split("?")[0];
      if (url === "/api/health") return void monitor.health(req, res);
      if (url === "/api/monitor/summary") return void monitor.summary(req, res);
      if (url === "/api/monitor/browser-error") return void monitor.browserError(req, res);
      if (url.startsWith("/boom")) {
        const error = Object.assign(
          new TypeError("Cannot read 'price' for ana.pop@example.ro, order 20261207001"),
          { code: "E_TEST" },
        );
        monitor.errorHandler(error, req, res, () => {
          res.statusCode = 500;
          res.end("error");
        });
        return;
      }
      if (url === "/gone") {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.end("ok");
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const summary = async (query = "") => {
    const response = await fetch(`${base}/api/monitor/summary${query}`, {
      headers: { Authorization: `Bearer ${KEY}` },
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  /** Waits until the incidents satisfy the test; "finish" lands after the reply. */
  const incidents = async (wanted) => {
    for (let i = 0; i < 40; i += 1) {
      await monitor.flush();
      const found = (await summary()).incidents;
      if (wanted(found)) return found;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error("the expected incidents never appeared");
  };
  return { monitor, base, summary, incidents, close: () => new Promise((r) => server.close(r)) };
}

test("the summary is off without a key and closed without the right one", async () => {
  const off = await site({ key: "too-short" });
  assert.equal(off.monitor.enabled, false);
  assert.equal((await fetch(`${off.base}/api/monitor/summary`)).status, 404);
  await off.close();

  const on = await site();
  const none = await fetch(`${on.base}/api/monitor/summary`);
  assert.equal(none.status, 401);
  assert.equal(none.headers.get("www-authenticate"), "Bearer");
  const wrong = await fetch(`${on.base}/api/monitor/summary`, {
    headers: { Authorization: `Bearer ${"x".repeat(40)}` },
  });
  assert.equal(wrong.status, 401);
  assert.deepEqual(await wrong.json(), { error: "unauthorized" });
  const query = await fetch(`${on.base}/api/monitor/summary?key=${KEY}`);
  assert.equal(query.status, 401, "the key is never accepted from the address");
  await on.close();
});

test("the summary has the shape of the contract", async () => {
  const s = await site({
    checks: [
      { id: "database", label: "Baza de date", critical: true, run: () => undefined },
      { id: "email", run: () => ({ ok: false, detail: "3 netrimise" }) },
      { id: "note", run: () => "totul la zi" },
      { id: "thrown", run: () => { throw Object.assign(new Error("secret host db.internal"), { code: "ECONNREFUSED" }); } },
      { id: "slow", timeoutMs: 30, run: () => new Promise(() => {}) },
      { id: "plain", run: () => false },
    ],
  });
  const response = await fetch(`${s.base}/api/monitor/summary`, {
    headers: { Authorization: `Bearer ${KEY}` },
  });
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.deepEqual(Object.keys(body).sort(), ["checks", "contract", "dropped", "hours", "incidents", "site", "time"]);
  assert.equal(body.contract, MONITOR_CONTRACT);
  assert.equal(body.site, "test");
  assert.equal(body.hours, 24);
  assert.ok(Math.abs(body.time - Date.now()) < 5000);
  assert.deepEqual(body.incidents, []);
  assert.deepEqual(body.checks, [
    { id: "database", label: "Baza de date", ok: true, detail: "" },
    { id: "email", label: "email", ok: false, detail: "3 netrimise" },
    { id: "note", label: "note", ok: true, detail: "totul la zi" },
    { id: "thrown", label: "thrown", ok: false, detail: body.checks[3].detail },
    { id: "slow", label: "slow", ok: false, detail: "nu a răspuns la timp" },
    { id: "plain", label: "plain", ok: false, detail: "" },
  ]);
  assert.match(body.checks[3].detail, /^Error ECONNREFUSED/);
  assert.doesNotMatch(body.checks[3].detail, /secret|internal/, "a failing check never quotes its error message");
  assert.equal((await s.summary("?hours=3")).hours, 3);
  assert.equal((await s.summary("?hours=9999")).hours, 24);
  await s.close();
});

test("health follows the critical checks only and is never an incident", async () => {
  let up = true;
  const s = await site({
    checks: [
      { id: "database", critical: true, run: () => { if (!up) throw new Error("down"); } },
      { id: "email", run: () => false },
    ],
  });
  const fine = await fetch(`${s.base}/api/health`);
  assert.equal(fine.status, 200);
  assert.deepEqual(await fine.json(), { ok: true, site: "test" });
  up = false;
  const down = await fetch(`${s.base}/api/health`);
  assert.equal(down.status, 503);
  assert.deepEqual(await down.json(), { ok: false, site: "test" });
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual((await s.summary()).incidents, []);
  await s.close();
});

test("answers of 500 are recorded, grouped and stripped of anything personal", async () => {
  const s = await site();
  await fetch(`${s.base}/boom/1234/3f2a9c1e-77aa-4b1c-9d2e-0a1b2c3d4e5f?email=ana@example.ro&token=abc`);
  await fetch(`${s.base}/boom/987/3f2a9c1e-77aa-4b1c-9d2e-ffffffffffff`);
  await fetch(`${s.base}/gone`);
  await fetch(`${s.base}/fine`);
  const found = await s.incidents((list) => list[0]?.count === 2);
  assert.equal(found.length, 1, "4xx and 2xx answers are not incidents");
  const [incident] = found;
  assert.equal(incident.kind, "server_error");
  assert.equal(incident.summary, "GET /boom/:id/:id → 500");
  assert.match(incident.detail, /^TypeError E_TEST: Cannot read 'price' for \[email\], order \[nr\] @ monitor-kit\.test\.cjs:\d+$/);
  assert.ok(incident.firstAt <= incident.lastAt);
  const raw = fs.readFileSync(path.join(folders.at(-1), "monitor-incidents.jsonl"), "utf8");
  assert.doesNotMatch(raw, /example\.ro|token|20261207001|3f2a9c1e/);
  await s.close();

  const strict = await site({ messages: false });
  await fetch(`${strict.base}/boom`);
  const [bare] = await strict.incidents((list) => list.length === 1);
  assert.match(bare.detail, /^TypeError E_TEST @ monitor-kit\.test\.cjs:\d+$/);
  await strict.close();
});

test("record() keeps kinds tidy, newest first, and never rejects", async () => {
  let clock = 1_800_000_000_000;
  const dir = folder();
  const monitor = createMonitor({ site: "t", key: KEY, dir, now: () => clock });
  await monitor.record("job_failed", "Trimitere newsletter", "SMTP timeout");
  clock += 1000;
  await monitor.record("Not A Kind!", "Ceva neclasat");
  clock += 1000;
  await monitor.record("job_failed", "Trimitere newsletter", "SMTP refuzat");
  await monitor.record("job_failed", "   ");
  const s = await site({ dir, now: () => clock });
  const list = (await s.summary()).incidents;
  assert.deepEqual(list, [
    { kind: "job_failed", summary: "Trimitere newsletter", detail: "SMTP refuzat", count: 2, firstAt: 1_800_000_000_000, lastAt: 1_800_000_002_000 },
    { kind: "other", summary: "Ceva neclasat", detail: "", count: 1, firstAt: 1_800_000_001_000, lastAt: 1_800_000_001_000 },
  ]);
  clock += 25 * 3600000;
  assert.deepEqual((await s.summary()).incidents, [], "older than the window");
  assert.equal((await s.summary("?hours=48")).incidents.length, 2);
  await s.close();

  const blocked = path.join(folder(), "a-file");
  fs.writeFileSync(blocked, "not a folder");
  const stuck = createMonitor({ site: "t", key: KEY, dir: blocked });
  await stuck.record("other", "cannot be written");
  await stuck.flush();
});

test("the record cannot grow without bound", async () => {
  let clock = 1_800_000_000_000;
  const dir = folder();
  const monitor = createMonitor({ site: "t", key: KEY, dir, now: () => clock });
  for (let i = 0; i < 100; i += 1) void monitor.record("other", `burst ${i}`);
  await monitor.flush();
  const file = path.join(dir, "monitor-incidents.jsonl");
  assert.equal(fs.readFileSync(file, "utf8").trim().split("\n").length, 30, "30 a minute per process");

  const long = "x ".repeat(190);
  for (let i = 0; i < 1500; i += 1) {
    clock += 3000;
    void monitor.record("other", `entry ${i % 7}`, long);
  }
  await monitor.flush();
  assert.ok(fs.existsSync(`${file}.1`), "the full file was set aside once");
  const total = fs.statSync(file).size + fs.statSync(`${file}.1`).size;
  assert.ok(total < 2 * 256 * 1024 + 2048, `two files of at most 256 KB, got ${total}`);

  const s = await site({ dir, now: () => clock });
  const body = await s.summary();
  assert.ok(body.incidents.length <= 50);
  await s.close();
});

test("browser reports: same origin only, small, without the usual noise", async () => {
  const s = await site();
  const post = (body, headers = {}) =>
    fetch(`${s.base}/api/monitor/browser-error`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: s.base, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const good = {
    message: "TypeError: x is not a function",
    source: "https://site.test/assets/app-3fa2.js?v=9#top",
    line: 12,
    column: 345,
    path: "/produs/pulover-rosu/1234567?utm=x",
  };
  for (const response of [
    await post(good),
    await post(good, { Origin: "https://elsewhere.example" }),
    await post(good, { "Sec-Fetch-Site": "cross-site" }),
    await post({ ...good, message: "Script error." }),
    await post({ ...good, message: "ResizeObserver loop limit exceeded" }),
    await post({ message: "" }),
    await post("not json"),
    await post({ message: "big", padding: "p".repeat(4000) }),
  ])
    assert.equal(response.status, 204, "the answer never says what happened");
  const found = await s.incidents((list) => list.length >= 1);
  assert.deepEqual(
    found.map(({ kind, summary, detail, count }) => ({ kind, summary, detail, count })),
    [{ kind: "browser_error", summary: "TypeError: x is not a function", detail: "app-3fa2.js:12:345 · pagina /produs/pulover-rosu/:id", count: 1 }],
  );
  await s.close();

  // A body some other middleware already parsed is used as it is.
  const dir = folder();
  const monitor = createMonitor({ site: "t", key: KEY, dir, origin: "https://shop.example/" });
  const answer = { statusCode: 0, setHeader() {}, end() {}, on() {} };
  await monitor.browserError(
    { method: "POST", url: "/api/monitor/browser-error", headers: { origin: "https://shop.example" }, body: { message: "Parsed elsewhere" }, on() {} },
    answer,
  );
  assert.equal(answer.statusCode, 204);
  assert.match(fs.readFileSync(path.join(dir, "monitor-incidents.jsonl"), "utf8"), /Parsed elsewhere/);
});

test("scheduled jobs: a run is marked, a failure is recorded, silence is noticed", async () => {
  let clock = 1_800_000_000_000;
  const dir = folder();
  const monitor = createMonitor({ site: "t", key: KEY, dir, now: () => clock });
  const check = monitor.beatCheck("newsletter", 30, "Newsletter");
  assert.equal(check.id, "job_newsletter");
  assert.deepEqual(await check.run(), { ok: true, detail: "urmărit de acum" });
  clock += 31 * 60000;
  assert.deepEqual(await check.run(), { ok: false, detail: "ultima rulare acum 31 min" });
  assert.equal(await monitor.wrap("newsletter", () => 7), 7);
  assert.deepEqual(await check.run(), { ok: true, detail: "ultima rulare acum 0 min" });
  await assert.rejects(
    monitor.wrap("newsletter", () => { throw new RangeError("no recipients"); }),
    RangeError,
  );
  const s = await site({ dir, now: () => clock });
  const [incident] = (await s.summary()).incidents;
  assert.equal(incident.kind, "job_failed");
  assert.equal(incident.summary, "newsletter");
  assert.match(incident.detail, /^RangeError: no recipients/);
  await s.close();
});

test("monitoring never becomes the failure", () => {
  const monitor = createMonitor({ site: "t", key: KEY, dir: folder() });
  let passed = 0;
  // A response that cannot be listened to, a request without anything.
  monitor.watch({ headers: {} }, { on() { throw new Error("no events"); } }, () => { passed += 1; });
  const original = new Error("the site's own error");
  monitor.errorHandler(original, null, {}, (error) => { if (error === original) passed += 1; });
  assert.equal(passed, 2);
  assert.equal(monitor.errorHandler.length, 4, "Express recognises error middleware by its four arguments");
});
