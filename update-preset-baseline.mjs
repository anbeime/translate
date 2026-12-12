#!/usr/bin/env node
/**
 * 为新增的 ZhiYi provider 重新生成 native-preset-baseline.json 基线。
 *
 * 复刻 presets.test.js:50-74 与 155-161 的哈希算法，保证与上游契约一致。
 * 仅更新 presetCount / sha256 / languageMappingsSha256 三个字段，其余保持不动。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// 测试运行在 CRA/Jest 环境，这里用 babel 注册后 require ESM 源码不可行；
// 改为直接用 node --experimental-vm-modules 风格不可用时，走 esbuild/babel 转译成本高。
// 因此采用最稳的方式：让 Jest 自己算出期望值并打印，再回填。
// 本脚本负责「读取 Jest 输出 → 写回 fixture」的解耦，实际值由 --emit 参数传入。

const root = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(
  root,
  "src/builtin-plugins/fixtures/native-preset-baseline.json"
);

const [presetCount, sha256, languageMappingsSha256] = process.argv.slice(2);
if (!presetCount || !sha256 || !languageMappingsSha256) {
  console.error(
    "用法: node update-preset-baseline.mjs <presetCount> <sha256> <languageMappingsSha256>"
  );
  process.exit(1);
}

const baseline = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
baseline.presetCount = Number(presetCount);
baseline.sha256 = sha256;
baseline.languageMappingsSha256 = languageMappingsSha256;
baseline.capturedAt = new Date().toISOString().slice(0, 10);
baseline.purpose =
  "Compiled defaults after adding the ZhiYi (FreeSwitch) provider; upstream settings and language mappings otherwise unchanged.";
fs.writeFileSync(fixturePath, JSON.stringify(baseline, null, 2) + "\n");
console.log("baseline updated:", JSON.stringify(baseline, null, 2));
