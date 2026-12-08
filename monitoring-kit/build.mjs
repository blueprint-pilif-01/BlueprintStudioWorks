// Regenerates monitor-kit.cjs from monitor-kit.ts (the original).
//
//   node build.mjs
//
// Needs TypeScript 5 with its JavaScript API. It is looked up from the
// current folder; when this folder has none, point TS_FROM at a project that
// has it:  TS_FROM=/path/to/project node build.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
let ts;
try {
  ts = createRequire(path.resolve(process.env.TS_FROM || process.cwd(), "package.json"))(
    "typescript",
  );
} catch {
  ts = null;
}
if (!ts?.transpileModule) {
  console.error(
    "TypeScript 5 was not found. Set TS_FROM to a project folder that has it installed.",
  );
  process.exit(1);
}
const source = fs.readFileSync(path.join(here, "monitor-kit.ts"), "utf8");
const result = ts.transpileModule(source, {
  fileName: "monitor-kit.ts",
  reportDiagnostics: true,
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    esModuleInterop: false,
    removeComments: false,
  },
});
if (result.diagnostics?.length) {
  for (const item of result.diagnostics)
    console.error(ts.flattenDiagnosticMessageText(item.messageText, "\n"));
  process.exit(1);
}
fs.writeFileSync(
  path.join(here, "monitor-kit.cjs"),
  `// Generated from monitor-kit.ts by build.mjs. Do not edit: change the\n// original and generate again.\n${result.outputText}`,
);
console.log("monitor-kit.cjs regenerated");
