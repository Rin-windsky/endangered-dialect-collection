// 一次性移植脚本：复制后端业务模块到 functions/lib，并把 @/lib 别名改为 Deno 可解析的相对路径。
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BACKEND = path.join(ROOT, "backend");
const OUT = path.join(ROOT, "functions", "lib");

const FILES = [
  "types.ts",
  "constants.ts",
  "db/types.ts",
  "db/memory/constraints.ts",
  "http/errors.ts",
  "services/admin-service.ts",
  "services/auth-service.ts",
  "services/museum-service.ts",
  "services/projections.ts",
  "services/public-service.ts",
  "services/review-service.ts",
  "services/state-machine.ts",
  "services/submission-service.ts",
  "storage/media-rules.ts",
  "storage/publish.ts",
  "storage/signed.ts",
  "storage/types.ts",
];

const DEST = {
  "db/memory/constraints.ts": "db/constraints.ts",
};

function resolveAlias(spec, fromDest) {
  const target = spec.replace(/^@\/lib\//, "");
  const destTarget = DEST[`${target}.ts`] ?? `${target}.ts`;
  const absTarget = path.join(OUT, destTarget);
  let rel = path.relative(path.dirname(path.join(OUT, fromDest)), absTarget).split(path.sep).join("/");
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

for (const file of FILES) {
  const src = path.join(BACKEND, "lib", file);
  const destRel = DEST[file] ?? file;
  const dest = path.join(OUT, destRel);
  let text = fs.readFileSync(src, "utf8");
  text = text.replace(/(["'])@\/lib\/([A-Za-z0-9_./-]+)\1/g, (full, quote, target) => {
    const spec = resolveAlias(`@/lib/${target}`, destRel);
    return `${quote}${spec}${quote}`;
  });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
  console.log(`ported ${file} -> ${destRel}`);
}
