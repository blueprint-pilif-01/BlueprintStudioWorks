/**
 * Blueprint monitor kit — contract v1.
 *
 * One dependency-free file that gives a site with a Node backend the answers
 * the Blueprint hub asks for (a public "works / does not" and a key-protected
 * summary) plus a small rolling record of what went wrong. The same file is
 * used by every monitored site: copy it as it is and keep the site's own
 * choices in the file that calls createMonitor(). The original of this file
 * and the contract it implements (CONTRACT.md) are kept in the Blueprint
 * repository, folder monitoring-kit/; change it there, then copy it again.
 *
 * Rules it keeps, whatever the caller does:
 * - it never throws into a request and never delays one;
 * - the record is a capped file on disk, so it still works when the database
 *   is the thing that failed, and it cannot fill the disk;
 * - nothing personal leaves the site: no query strings, bodies, addresses or
 *   long identifiers; e-mail addresses and long numbers are masked.
 */
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export const MONITOR_CONTRACT = 1;

const BUFFER_FILE = "monitor-incidents.jsonl";
const BUFFER_BYTES = 256 * 1024;
const HOUR = 3600000;

/** What browsers report that no one can act on. */
const BROWSER_NOISE = [
  /^script error\.?$/i,
  /resizeobserver loop/i,
  /extension:\/\//i,
  /^(?:uncaught )?(?:aborterror|the (?:user|operation was) aborted)/i,
];

export interface MonitorRequest {
  method?: string | undefined;
  url?: string | undefined;
  originalUrl?: string | undefined;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  readableEnded?: boolean | undefined;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
}

export interface MonitorResponse {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(body?: string): unknown;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
}

export type MonitorNext = (error?: unknown) => void;

export type MonitorCheckResult =
  | boolean
  | string
  | void
  | { ok?: boolean; detail?: string };

export interface MonitorCheck {
  /** Short stable name: "database", "worker", "email". */
  id: string;
  /** What the hub shows; defaults to the id. */
  label?: string;
  /** Critical checks also decide the public health answer. */
  critical?: boolean;
  timeoutMs?: number;
  /** Throw or return false / { ok: false, detail } when it does not hold. */
  run: () => MonitorCheckResult | Promise<MonitorCheckResult>;
}

export interface MonitorOptions {
  /** Slug the hub knows the site by: "mamayah", "calul-alb". */
  site: string;
  /** The per-site key. Empty or shorter than 32 characters: summary is off. */
  key?: string | undefined;
  /** A writable folder that survives deployments, outside the web root. */
  dir: string;
  /** The site's own origin; browser reports from anywhere else are dropped. */
  origin?: string | undefined;
  checks?: MonitorCheck[];
  /** Keep the first line of error messages (masked). Default true. */
  messages?: boolean;
  /** Clock, for tests. */
  now?: () => number;
}

export interface MonitorCheckReport {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface MonitorIncident {
  kind: string;
  summary: string;
  detail: string;
  count: number;
  firstAt: number;
  lastAt: number;
}

export interface MonitorSummary {
  contract: number;
  site: string;
  time: number;
  hours: number;
  checks: MonitorCheckReport[];
  incidents: MonitorIncident[];
  dropped: number;
}

interface Entry {
  t: number;
  k: string;
  s: string;
  d: string;
}

class MonitorTimeout extends Error {}

function clean(value: unknown, max: number): string {
  if (value === null || value === undefined) return "";
  let text: string;
  try {
    text = typeof value === "string" ? value : String(value);
  } catch {
    return "";
  }
  return text
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/[^\s@<>"'(),;:]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, "[email]")
    .replace(/[A-Za-z0-9_-]{32,}/g, "[cod]")
    .replace(/\d{7,}/g, "[nr]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function kindOf(value: unknown): string {
  return typeof value === "string" && /^[a-z][a-z0-9_]{0,31}$/.test(value)
    ? value
    : "other";
}

function header(req: MonitorRequest, name: string): string {
  const value = req.headers[name];
  return typeof value === "string" ? value : "";
}

/** The path that failed, without its query and with identifiers masked. */
function routeOf(req: MonitorRequest): string {
  const raw = String(req.originalUrl || req.url || "/").split(/[?#]/)[0] ?? "/";
  const masked = raw
    .split("/")
    .map((part) =>
      /^\d+$/.test(part) || /^[0-9a-f-]{16,}$/i.test(part) || part.length > 40
        ? ":id"
        : part,
    )
    .join("/");
  return clean(masked, 120) || "/";
}

function topFrame(stack: unknown): string {
  if (typeof stack !== "string") return "";
  for (const line of stack.split("\n").slice(1, 14)) {
    if (line.includes("node_modules") || line.includes("node:")) continue;
    const found = /([^()\s\\/]+):(\d+):\d+\)?\s*$/.exec(line);
    if (found?.[1] && found[2]) return `${found[1]}:${found[2]}`;
  }
  return "";
}

function describeError(error: unknown, messages: boolean): string {
  if (typeof error === "string") return messages ? clean(error, 160) : "";
  if (!error || typeof error !== "object") return "";
  const source = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    stack?: unknown;
  };
  const name = clean(source.name, 60) || "Error";
  const code =
    typeof source.code === "string" || typeof source.code === "number"
      ? ` ${clean(source.code, 40)}`
      : "";
  const firstLine =
    messages && typeof source.message === "string"
      ? (source.message.split("\n").find((line) => line.trim()) ?? "")
      : "";
  const message = firstLine ? `: ${clean(firstLine, 160)}` : "";
  const frame = topFrame(source.stack);
  return clean(`${name}${code}${message}${frame ? ` @ ${frame}` : ""}`, 400);
}

function later(ms: number, run: () => void): () => void {
  const timer = setTimeout(run, ms);
  const handle: unknown = timer;
  if (
    handle &&
    typeof handle === "object" &&
    "unref" in handle &&
    typeof handle.unref === "function"
  )
    handle.unref();
  return () => clearTimeout(timer);
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const cancel = later(ms, () => reject(new MonitorTimeout()));
    work.then(
      (value) => {
        cancel();
        resolve(value);
      },
      (error: unknown) => {
        cancel();
        reject(error);
      },
    );
  });
}

function send(res: MonitorResponse, status: number, body?: unknown): void {
  res.statusCode = status;
  res.setHeader("Cache-Control", "no-store");
  if (body === undefined) {
    res.end();
    return;
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** The small JSON body of a browser report, whoever parsed it (or nobody). */
function readBody(req: MonitorRequest): Promise<unknown> {
  const parsed = req.body;
  if (typeof parsed === "string") return Promise.resolve(parseJson(parsed));
  if (Buffer.isBuffer(parsed))
    return Promise.resolve(parseJson(parsed.toString("utf8")));
  if (parsed && typeof parsed === "object") return Promise.resolve(parsed);
  if (req.readableEnded) return Promise.resolve(null);
  return new Promise<unknown>((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const finish = (value: unknown) => {
      if (settled) return;
      settled = true;
      cancel();
      resolve(value);
    };
    const cancel = later(2000, () => finish(null));
    req.on("data", (chunk) => {
      if (settled) return;
      const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      size += part.length;
      if (size > 2048) finish(null);
      else chunks.push(part);
    });
    req.on("end", () =>
      finish(parseJson(Buffer.concat(chunks).toString("utf8"))),
    );
    req.on("error", () => finish(null));
  });
}

function group(entries: Entry[]): MonitorIncident[] {
  const groups = new Map<string, MonitorIncident>();
  for (const entry of entries) {
    const id = `${entry.k}\n${entry.s}`;
    const known = groups.get(id);
    if (!known) {
      groups.set(id, {
        kind: entry.k,
        summary: entry.s,
        detail: entry.d,
        count: 1,
        firstAt: entry.t,
        lastAt: entry.t,
      });
      continue;
    }
    known.count += 1;
    if (entry.t < known.firstAt) known.firstAt = entry.t;
    if (entry.t >= known.lastAt) {
      known.lastAt = entry.t;
      if (entry.d) known.detail = entry.d;
    }
  }
  return [...groups.values()].sort((a, b) => b.lastAt - a.lastAt).slice(0, 50);
}

export function createMonitor(options: MonitorOptions) {
  const now = options.now ?? Date.now;
  const site = clean(options.site, 40) || "site";
  const messages = options.messages !== false;
  const checks = options.checks ?? [];
  const dir = options.dir;
  const file = path.join(dir, BUFFER_FILE);
  const digest = (value: string) =>
    crypto.createHash("sha256").update(value).digest();
  const expected =
    typeof options.key === "string" && options.key.length >= 32
      ? digest(options.key)
      : null;
  let ownOrigin = "";
  try {
    if (options.origin) ownOrigin = new URL(options.origin).origin;
  } catch {
    ownOrigin = "";
  }

  const quieted = new WeakSet<object>();
  const errors = new WeakMap<object, string>();
  let chain: Promise<void> = Promise.resolve();
  let dropped = 0;

  function meter(limit: number, windowMs: number): () => boolean {
    let start = 0;
    let used = 0;
    return () => {
      const time = now();
      if (time - start >= windowMs) {
        start = time;
        used = 0;
      }
      used += 1;
      return used <= limit;
    };
  }
  const writeMeter = meter(30, 60000);
  const summaryMeter = meter(60, 60000);
  const browserMeter = meter(20, 60000);

  /**
   * Notes that something went wrong. Safe to call from anywhere and to leave
   * un-awaited; the promise settles once the line is on disk and never
   * rejects.
   */
  function record(kind: string, summary: unknown, detail?: unknown): Promise<void> {
    let line: string;
    try {
      const text = clean(summary, 200);
      if (!text) return chain;
      if (!writeMeter()) {
        dropped += 1;
        return chain;
      }
      const entry: Entry = {
        t: now(),
        k: kindOf(kind),
        s: text,
        d: clean(detail, 400),
      };
      line = `${JSON.stringify(entry)}\n`;
    } catch {
      return chain;
    }
    chain = chain
      .then(async () => {
        await fs.promises.mkdir(dir, { recursive: true });
        const size = await fs.promises.stat(file).then(
          (stat) => stat.size,
          () => 0,
        );
        if (size > BUFFER_BYTES)
          await fs.promises.rename(file, `${file}.1`).catch(() => undefined);
        await fs.promises.appendFile(file, line, { mode: 0o600 });
      })
      .catch(() => {
        dropped += 1;
      });
    return chain;
  }

  async function read(since: number): Promise<Entry[]> {
    const found: Entry[] = [];
    for (const name of [`${file}.1`, file]) {
      const text = await fs.promises.readFile(name, "utf8").catch(() => "");
      for (const line of text.split("\n")) {
        if (!line) continue;
        const entry = parseJson(line) as Partial<Entry> | null;
        if (
          entry &&
          typeof entry.t === "number" &&
          entry.t >= since &&
          typeof entry.k === "string" &&
          typeof entry.s === "string"
        )
          found.push({
            t: entry.t,
            k: entry.k,
            s: entry.s,
            d: typeof entry.d === "string" ? entry.d : "",
          });
      }
    }
    return found;
  }

  async function runChecks(criticalOnly = false): Promise<MonitorCheckReport[]> {
    const chosen = criticalOnly ? checks.filter((check) => check.critical) : checks;
    return Promise.all(
      chosen.map(async (check) => {
        const base = {
          id: clean(check.id, 32) || "check",
          label: clean(check.label ?? check.id, 60),
        };
        try {
          const result = await withTimeout(
            Promise.resolve().then(() => check.run()),
            check.timeoutMs ?? 3000,
          );
          if (result === false) return { ...base, ok: false, detail: "" };
          if (typeof result === "string")
            return { ...base, ok: true, detail: clean(result, 200) };
          if (result && typeof result === "object")
            return {
              ...base,
              ok: result.ok !== false,
              detail: clean(result.detail, 200),
            };
          return { ...base, ok: true, detail: "" };
        } catch (error) {
          return {
            ...base,
            ok: false,
            detail:
              error instanceof MonitorTimeout
                ? "nu a răspuns la timp"
                : clean(describeError(error, false), 200),
          };
        }
      }),
    );
  }

  /** Marks a response whose failure is the hub's news, not an incident. */
  function quiet(res: MonitorResponse): void {
    quieted.add(res);
  }

  /** First middleware of the app: notes every answer of 500 or above. */
  function watch(req: MonitorRequest, res: MonitorResponse, next: MonitorNext): void {
    try {
      res.on("finish", () => {
        try {
          if (res.statusCode < 500 || quieted.has(res)) return;
          void record(
            "server_error",
            `${clean(req.method, 10) || "?"} ${routeOf(req)} → ${res.statusCode}`,
            errors.get(req) ?? "",
          );
        } catch {
          // Monitoring never becomes the failure.
        }
      });
    } catch {
      // Monitoring never becomes the failure.
    }
    next();
  }

  /**
   * Error middleware placed before the site's own: keeps what the error was
   * for the record and hands it on untouched.
   */
  function errorHandler(
    error: unknown,
    req: MonitorRequest,
    _res: MonitorResponse,
    next: MonitorNext,
  ): void {
    try {
      errors.set(req, describeError(error, messages));
    } catch {
      // Monitoring never becomes the failure.
    }
    next(error);
  }

  /** Public: 200 { ok: true } while the critical checks hold, else 503. */
  async function health(_req: MonitorRequest, res: MonitorResponse): Promise<void> {
    quiet(res);
    let ok = true;
    try {
      ok = (await runChecks(true)).every((check) => check.ok);
    } catch {
      ok = false;
    }
    send(res, ok ? 200 : 503, { ok, site });
  }

  /** Key-protected: the checks and the incidents of the last hours. */
  async function summary(req: MonitorRequest, res: MonitorResponse): Promise<void> {
    quiet(res);
    try {
      if (!expected) return send(res, 404, { error: "not_found" });
      if (!summaryMeter()) return send(res, 429, { error: "too_many_requests" });
      const given = /^Bearer\s+(\S+)$/i.exec(header(req, "authorization"))?.[1];
      if (!given || !crypto.timingSafeEqual(digest(given), expected)) {
        res.setHeader("WWW-Authenticate", "Bearer");
        return send(res, 401, { error: "unauthorized" });
      }
      const asked = Number(
        new URL(String(req.originalUrl || req.url || "/"), "http://site").searchParams.get(
          "hours",
        ),
      );
      const hours = Number.isInteger(asked) && asked >= 1 && asked <= 168 ? asked : 24;
      const time = now();
      const [reports, entries] = await Promise.all([
        runChecks(),
        read(time - hours * HOUR),
      ]);
      const body: MonitorSummary = {
        contract: MONITOR_CONTRACT,
        site,
        time,
        hours,
        checks: reports,
        incidents: group(entries),
        dropped,
      };
      send(res, 200, body);
    } catch {
      send(res, 500, { error: "monitor_failed" });
    }
  }

  /**
   * Intake for errors seen in visitors' browsers. Always answers 204; only a
   * same-origin report with a usable message is kept.
   */
  async function browserError(req: MonitorRequest, res: MonitorResponse): Promise<void> {
    quiet(res);
    try {
      const origin = header(req, "origin");
      const fetchSite = header(req, "sec-fetch-site");
      let sameOrigin = false;
      if (origin && (!fetchSite || fetchSite === "same-origin"))
        sameOrigin = ownOrigin
          ? origin === ownOrigin
          : new URL(origin).host === header(req, "host");
      if (sameOrigin && browserMeter()) {
        const body = (await readBody(req)) as {
          message?: unknown;
          source?: unknown;
          line?: unknown;
          column?: unknown;
          path?: unknown;
        } | null;
        const message = clean(body?.message, 160);
        if (message && !BROWSER_NOISE.some((pattern) => pattern.test(message))) {
          const source =
            typeof body?.source === "string"
              ? (body.source.split(/[?#]/)[0]?.split("/").pop() ?? "")
              : "";
          const line = Number.isInteger(body?.line) ? `:${String(body?.line)}` : "";
          const column =
            line && Number.isInteger(body?.column) ? `:${String(body?.column)}` : "";
          const page =
            typeof body?.path === "string"
              ? routeOf({ url: body.path, headers: {}, on: () => undefined })
              : "";
          await record(
            "browser_error",
            message,
            [source ? `${source}${line}${column}` : "", page ? `pagina ${page}` : ""]
              .filter(Boolean)
              .join(" · "),
          );
        }
      }
    } catch {
      // A malformed report is simply not kept.
    }
    send(res, 204);
  }

  const beatFile = (name: string) =>
    path.join(dir, `monitor-beat-${name.replace(/[^a-z0-9_-]/gi, "_").slice(0, 40)}`);

  /** Marks that a scheduled job has just run. */
  function beat(name: string): Promise<void> {
    return fs.promises
      .mkdir(dir, { recursive: true })
      .then(() => fs.promises.writeFile(beatFile(name), String(now()), { mode: 0o600 }))
      .catch(() => undefined);
  }

  /**
   * A check that fails once the job named has not marked a run for too long.
   * The clock starts when the check is first asked, so a job that never runs
   * after installation is caught too.
   */
  function beatCheck(name: string, maxMinutes: number, label?: string): MonitorCheck {
    return {
      id: `job_${name}`.slice(0, 32),
      label: label ?? name,
      run: async () => {
        const text = await fs.promises.readFile(beatFile(name), "utf8").catch(() => "");
        const at = Number(text);
        if (!text || !Number.isFinite(at)) {
          await beat(name);
          return { ok: true, detail: "urmărit de acum" };
        }
        const minutes = Math.max(0, Math.round((now() - at) / 60000));
        return {
          ok: minutes <= maxMinutes,
          detail: `ultima rulare acum ${minutes} min`,
        };
      },
    };
  }

  /** Runs a scheduled job: marks its run, records its failure, rethrows. */
  async function wrap<T>(name: string, job: () => T | Promise<T>): Promise<T> {
    try {
      const result = await job();
      await beat(name);
      return result;
    } catch (error) {
      await record("job_failed", name, describeError(error, messages));
      throw error;
    }
  }

  return {
    site,
    enabled: expected !== null,
    record,
    watch,
    errorHandler,
    health,
    summary,
    browserError,
    quiet,
    beat,
    beatCheck,
    wrap,
    /** Resolves when everything recorded so far is on disk. */
    flush: () => chain,
  };
}

export type Monitor = ReturnType<typeof createMonitor>;
