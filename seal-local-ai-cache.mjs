// 用上游自身的 fingerprint()/assertBundle() 为已生成的 .local-ai-build 补齐 manifest。
//
// 背景（Windows 专用 workaround）：
// 上游 local-ai-cache.mjs 的 replaceCache() 用 fs.rename(cache -> tmp/xxx-previous)
// 做原子替换，但 Node 在 win32 上 rename 目录到「已存在的同级子目录」会抛
// EPERM(-4048)，导致每次源码/环境变化触发缓存重建时构建直接失败。
//
// 本脚本的用法：
//   1. node node_modules/vite/bin/vite.js build --config vite.config.local-ai.ts
//      （让 Vite 直接输出到默认 outDir = .local-ai-build，绕开 replaceCache）
//   2. node seal-local-ai-cache.mjs
//      （补写 .build-manifest.json，使后续 pnpm build:chrome 走缓存快路径）
//
// 这样只在源码变化后手动跑一次，之后构建稳定走 "Local AI cache verified; skipping build."
import fs from "node:fs/promises";
import path from "node:path";
import { fingerprint } from "./src/scripts/local-ai-cache.mjs";
import { assertBundle } from "./src/scripts/bundle-audit.mjs";

const root = process.cwd();
const cache = path.resolve(".local-ai-build");

// 清理上次失败留下的 tmp 残骸，避免磁盘堆积
const tmpRoot = path.resolve("tmp");
try {
  const entries = await fs.readdir(tmpRoot);
  for (const name of entries) {
    if (name.startsWith("local-ai-build-")) {
      await fs.rm(path.join(tmpRoot, name), { recursive: true, force: true });
      console.log("[seal] 清理残骸 tmp/" + name);
    }
  }
} catch {
  /* tmp 不存在则忽略 */
}

const hash = await fingerprint(root);
const report = await assertBundle(cache, { runtime: true });
await fs.writeFile(
  path.join(cache, ".build-manifest.json"),
  JSON.stringify({ fingerprint: hash, files: report.files })
);
console.log("[seal] fingerprint:", hash.slice(0, 16), "...");
console.log("[seal] files:", report.files.length);
console.log("[seal] manifest written to", path.join(cache, ".build-manifest.json"));
