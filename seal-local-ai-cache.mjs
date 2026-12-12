// 用上游自身的 fingerprint()/assertBundle() 为已生成的 .local-ai-build 补齐 manifest。
// 目的：绕开 Windows 上 fs.rename(stage -> cache) 的 EPERM（Node 24 / win32），
// 改为让 Vite 直接输出到默认 outDir，再用本脚本补写缓存指纹，使后续构建走缓存快路径。
import fs from "node:fs/promises";
import path from "node:path";
import { fingerprint } from "./src/scripts/local-ai-cache.mjs";
import { assertBundle } from "./src/scripts/bundle-audit.mjs";

const root = process.cwd();
const cache = path.resolve(".local-ai-build");

const hash = await fingerprint(root);
const report = await assertBundle(cache, { runtime: true });
await fs.writeFile(
  path.join(cache, ".build-manifest.json"),
  JSON.stringify({ fingerprint: hash, files: report.files })
);
console.log("[seal] fingerprint:", hash.slice(0, 16), "...");
console.log("[seal] files:", report.files.length);
console.log("[seal] manifest written to", path.join(cache, ".build-manifest.json"));
