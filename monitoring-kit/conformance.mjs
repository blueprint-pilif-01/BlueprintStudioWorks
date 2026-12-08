// Checks that a site answers the way the Blueprint hub expects (CONTRACT.md).
//
//   MONITOR_KEY=<the site's key> node conformance.mjs http://127.0.0.1:4000
//
// Options, after the address:
//   --health /api/health             where the public answer is
//   --summary /api/monitor/summary   where the protected summary is
//   --write                          also send one browser report and one
//                                    request to --boom, and expect both in
//                                    the summary. Local servers only.
//   --boom /path                     an address that answers 500 (with --write)
//
// The key is read from the environment so it never appears in a process list
// or a shell history. Nothing but pass/fail lines is printed; the key and the
// summary's content are not.
const [base, ...rest] = process.argv.slice(2);
const option = (name, fallback) => {
  const at = rest.indexOf(name);
  return at >= 0 && rest[at + 1] ? rest[at + 1] : fallback;
};
if (!base || !/^https?:\/\//.test(base)) {
  console.error("Usage: MONITOR_KEY=... node conformance.mjs <site address> [options]");
  process.exit(2);
}
const key = process.env.MONITOR_KEY || "";
const healthUrl = new URL(option("--health", "/api/health"), base);
const summaryUrl = new URL(option("--summary", "/api/monitor/summary"), base);
const write = rest.includes("--write");
const boom = option("--boom", "");
if (write && !["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname)) {
  console.error("--write records test incidents; use it against a local server only.");
  process.exit(2);
}

let failed = 0;
const pass = (text) => console.log(`  ok    ${text}`);
const fail = (text) => {
  failed += 1;
  console.log(`  FAIL  ${text}`);
};
const expect = (condition, text) => (condition ? pass(text) : fail(text));
const get = (url, headers = {}) =>
  fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(10000) });
const isText = (value, max) => typeof value === "string" && value.length <= max;
const isTime = (value) => Number.isInteger(value) && value > 1_500_000_000_000;

console.log(`Health   ${healthUrl.href}`);
try {
  const started = Date.now();
  const response = await get(healthUrl);
  const body = await response.json().catch(() => null);
  expect(response.status === 200, `answers 200 (got ${response.status})`);
  expect(body?.ok === true, "says { ok: true }");
  expect(Date.now() - started < 5000, "answers within 5 seconds");
  expect(/no-store/.test(response.headers.get("cache-control") ?? ""), "is not cacheable (Cache-Control: no-store)");
} catch (error) {
  fail(`could not be reached (${error.name})`);
}

console.log(`Summary  ${summaryUrl.href}`);
let summary = null;
try {
  const anonymous = await get(summaryUrl);
  if (anonymous.status === 404) {
    fail("answers 404: the site has no MONITOR_KEY of at least 32 characters");
  } else {
    expect(anonymous.status === 401, `refuses a request without a key with 401 (got ${anonymous.status})`);
    const wrong = await get(summaryUrl, { Authorization: `Bearer ${"0".repeat(48)}` });
    expect(wrong.status === 401, `refuses a wrong key with 401 (got ${wrong.status})`);
    const leaked = JSON.stringify(await wrong.json().catch(() => ({})));
    expect(!/checks|incidents/.test(leaked), "a refusal carries no data");
    if (!key) fail("MONITOR_KEY is not set here, so the summary itself was not checked");
    else {
      const inQuery = new URL(summaryUrl);
      inQuery.searchParams.set("key", key);
      expect((await get(inQuery)).status === 401, "does not accept the key in the address");
      const response = await get(summaryUrl, { Authorization: `Bearer ${key}` });
      expect(response.status === 200, `accepts the right key (got ${response.status})`);
      expect(/no-store/.test(response.headers.get("cache-control") ?? ""), "is not cacheable");
      if (response.status === 200) summary = await response.json().catch(() => null);
    }
  }
} catch (error) {
  fail(`could not be reached (${error.name})`);
}

function checkShape(body) {
  expect(body?.contract === 1, "contract is 1");
  expect(isText(body?.site, 40) && /^[a-z0-9][a-z0-9-]*$/.test(body.site), "site is a slug");
  expect(isTime(body?.time) && Math.abs(body.time - Date.now()) < 5 * 60000, "time is the site's clock, in milliseconds, within 5 minutes of this machine");
  expect(Number.isInteger(body?.hours) && body.hours >= 1 && body.hours <= 168, "hours is the window, 1 to 168");
  expect(Number.isInteger(body?.dropped) && body.dropped >= 0, "dropped is a count");
  const checks = Array.isArray(body?.checks) ? body.checks : null;
  expect(checks !== null, "checks is a list");
  expect(
    (checks ?? []).every((c) => isText(c?.id, 32) && c.id && isText(c.label, 60) && typeof c.ok === "boolean" && isText(c.detail, 200)),
    "every check has id, label, ok and detail",
  );
  expect(new Set((checks ?? []).map((c) => c?.id)).size === (checks ?? []).length, "check ids are unique");
  const incidents = Array.isArray(body?.incidents) ? body.incidents : null;
  expect(incidents !== null && incidents.length <= 50, "incidents is a list of at most 50 groups");
  expect(
    (incidents ?? []).every(
      (i) =>
        /^[a-z][a-z0-9_]{0,31}$/.test(i?.kind ?? "") && isText(i.summary, 200) && i.summary && isText(i.detail, 400) &&
        Number.isInteger(i.count) && i.count >= 1 && isTime(i.firstAt) && isTime(i.lastAt) && i.firstAt <= i.lastAt,
    ),
    "every incident has kind, summary, detail, count, firstAt and lastAt",
  );
  expect(
    (incidents ?? []).every((i, at) => at === 0 || incidents[at - 1].lastAt >= i.lastAt),
    "incidents are newest first",
  );
  const text = JSON.stringify(body ?? {});
  expect(!/[^\s"@]+@[^\s"@]+\.[a-z]{2,}/i.test(text), "no e-mail address anywhere in the summary");
  expect(!/\?[a-z0-9_]+=/i.test(text), "no query string anywhere in the summary");
}

if (summary) {
  checkShape(summary);
  const hours = await get(new URL(`${summaryUrl.pathname}?hours=2`, base), { Authorization: `Bearer ${key}` });
  expect((await hours.json().catch(() => null))?.hours === 2, "?hours=2 narrows the window");
}

if (write && summary) {
  console.log("Recording (local only)");
  const marker = `conformance ${Date.now().toString(36)}`;
  const origin = new URL(base).origin;
  const report = await fetch(new URL("/api/monitor/browser-error", base), {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ message: `${marker} for someone@example.ro`, source: `${origin}/assets/app.js?v=1`, line: 3, column: 9, path: "/pagina?x=1" }),
  }).catch(() => null);
  // A site without the intake answers 404, or whatever its login wall says first.
  if ([401, 403, 404, 405].includes(report?.status)) console.log(`  --    no browser-error intake here (answers ${report.status}; optional)`);
  else {
    expect(report?.status === 204, `the browser-error intake answers 204 (got ${report?.status})`);
    const foreign = await fetch(new URL("/api/monitor/browser-error", base), {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://elsewhere.example" },
      body: JSON.stringify({ message: `${marker} foreign` }),
    }).catch(() => null);
    expect(foreign?.status === 204, "a report from another origin gets the same 204");
  }
  if (boom) await get(new URL(boom, base)).then((r) => expect(r.status >= 500, `${boom} answers ${r.status}`), () => fail(`${boom} could not be reached`));
  await new Promise((resolve) => setTimeout(resolve, 500));
  const after = await (await get(summaryUrl, { Authorization: `Bearer ${key}` })).json().catch(() => null);
  checkShape(after);
  const list = after?.incidents ?? [];
  if (report?.status === 204) {
    const kept = list.filter((i) => i.kind === "browser_error" && i.summary.startsWith(marker));
    expect(kept.length === 1, "the same-origin report is in the summary, the foreign one is not");
    expect(kept[0]?.summary === `${marker} for [email]`, "its e-mail address was masked");
    expect(kept[0]?.detail === "app.js:3:9 · pagina /pagina", "its script and page are kept without their query strings");
  }
  if (boom) {
    // The kit records identifiers in a path as ":id" (routeOf in monitor-kit.ts).
    const path = new URL(boom, base).pathname
      .split("/")
      .map((part) => (/^\d+$/.test(part) || /^[0-9a-f-]{16,}$/i.test(part) || part.length > 40 ? ":id" : part))
      .join("/");
    expect(
      list.some((i) => i.kind === "server_error" && i.summary.includes(path) && /→ 5\d\d$/.test(i.summary) && Date.now() - i.lastAt < 60000),
      `the 5xx answer of ${path} is in the summary as a server_error`,
    );
  }
  const health = list.filter((i) => i.summary.includes(healthUrl.pathname) || i.summary.includes(summaryUrl.pathname));
  expect(health.length === 0, "the monitoring addresses themselves never appear as incidents");
}

console.log(failed ? `\n${failed} check(s) failed.` : "\nThe site answers as the contract says.");
process.exit(failed ? 1 : 0);
