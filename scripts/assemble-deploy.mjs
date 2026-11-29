// 用压缩后的部署资源替换静态导出中的 public/mock，原始文件保留在 public/。
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const optimized = path.join(ROOT, ".deploy", "mock");
const out = path.join(ROOT, "out");
const target = path.join(out, "mock");

if (!fs.existsSync(optimized)) {
  console.error("缺少 .deploy/mock，请先运行 node scripts/optimize-media.mjs");
  process.exit(1);
}
if (!fs.existsSync(path.join(out, "index.html"))) {
  console.error("缺少 out/index.html，请先运行 next build");
  process.exit(1);
}

function copyTree(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else fs.copyFileSync(from, to);
  }
}

fs.rmSync(target, { recursive: true, force: true });
copyTree(optimized, target);

// Next 静态导出把预取负载放在 `__next.<route>/<segments>/__PAGE__.txt`，
// 浏览器请求的是点连接的 `__next.<route>.<segments>.__PAGE__.txt`，这里补齐即可消除 404。
function flatten(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const sub = path.join(dir, entry.name);
    if (entry.name.startsWith("__next.")) {
      const stack = [sub];
      while (stack.length) {
        const current = stack.pop();
        for (const child of fs.readdirSync(current, { withFileTypes: true })) {
          const cp = path.join(current, child.name);
          if (child.isDirectory()) stack.push(cp);
          else if (child.name === "__PAGE__.txt") {
            const rel = path.relative(dir, cp).split(path.sep).join(".");
            fs.copyFileSync(cp, path.join(dir, rel));
          }
        }
      }
      continue;
    }
    flatten(sub);
  }
}

flatten(out);

const rootPayload = path.join(out, "__next.__PAGE__.txt");
if (!fs.existsSync(rootPayload)) {
  fs.copyFileSync(path.join(out, "index.txt"), rootPayload);
}

function size(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? size(p) : fs.statSync(p).size;
  }
  return total;
}

console.log(`out/mock -> ${(size(target) / 1048576).toFixed(1)}MB, out total -> ${(size(out) / 1048576).toFixed(1)}MB`);
