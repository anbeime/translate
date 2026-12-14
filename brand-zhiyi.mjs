#!/usr/bin/env node
/**
 * 知易品牌化：把构建产物改成与上游「简约翻译」可区分的标识。
 *
 * 为什么需要这一步：
 * 本机/商店同时存在上游版与自建版时，两者名称、版本、图标完全一致，
 * 扩展管理页无法分辨。本脚本在构建后统一改写产物标识。
 *
 * 设计约束：
 * 1. 只改 build/ 产物，不动 public/ 下的上游源文件（保持可干净 merge 上游）
 * 2. 不改版本号 —— 上游 AGENTS.md 红线 2 要求版本只能经 pnpm version:* 变更
 * 3. 名称走 _locales（manifest 用 __MSG_app_name__ 占位），需覆盖全部语言包
 * 4. 图标只改「品牌蓝色」像素的色相，保留白色图案与抗锯齿层次
 */
import fs from "node:fs/promises";
import path from "node:path";

const BUILD_DIR = path.resolve("build/chrome");
const SRC_IMAGES = path.resolve("public/images");

/** 知易品牌名：中英文分列，避免覆盖上游名称后无法回溯来源 */
const BRAND = {
  "zh_CN": "知易翻译（自建）",
  "zh_TW": "知易翻譯（自建）",
  "en": "ZhiYi Translate",
  "ja": "ZhiYi Translate",
  "ko": "ZhiYi Translate",
};

/** 上游品牌蓝 → 知易青紫 */
const SRC_RGB = [0, 157, 241];
const DST_RGB = [124, 58, 237];

const ICONS = [
  "logo16.png", "logo16_active.png",
  "logo32.png", "logo32_active.png",
  "logo48.png", "logo48_active.png",
  "logo128.png", "logo128_active.png",
  "logo192.png", "logo192_active.png",
];

async function rewriteLocales() {
  const localesDir = path.join(BUILD_DIR, "_locales");
  let entries;
  try {
    entries = await fs.readdir(localesDir);
  } catch {
    console.warn("[brand] 未找到 _locales，跳过名称改写");
    return;
  }
  for (const loc of entries) {
    const file = path.join(localesDir, loc, "messages.json");
    let raw;
    try {
      raw = await fs.readFile(file, "utf8");
    } catch {
      continue;
    }
    const data = JSON.parse(raw);
    const name = BRAND[loc] || BRAND.en;
    if (data.app_name) data.app_name.message = name;
    // 描述里标注这是衍生作品，符合 GPL-3.0 署名要求
    if (data.app_description) {
      const orig = data.app_description.message || "";
      if (!orig.includes("知易") && !orig.includes("ZhiYi")) {
        data.app_description.message = `${orig}（知易自建版 · 基于 KISS Translator）`;
      }
    }
    await fs.writeFile(file, JSON.stringify(data, null, 2) + "\n");
    console.log(`[brand] 名称 ${loc} -> ${name}`);
  }
}

/**
 * 图标改色。
 *
 * 优先使用 public/images-zhiyi/ 下预生成好的图标（由 gen-zhiyi-icons.py 用 PIL 产出，
 * 能正确处理调色板模式 PNG）；若不存在，则退回内置的纯 JS RGBA 改色实现。
 *
 * 为什么不全部用纯 JS：上游 10 个 logo 中有 5 个是调色板(P)模式，
 * 纯 JS 解析需要额外实现 PLTE/tRNS 分块处理，性价比低。
 */
async function recolorIcons() {
  const zlib = await import("node:zlib");
  const outDir = path.join(BUILD_DIR, "images");
  await fs.mkdir(outDir, { recursive: true });

  const preDir = path.resolve("public/images-zhiyi");
  let preExists = true;
  try {
    await fs.access(preDir);
  } catch {
    preExists = false;
  }

  let done = 0;
  for (const name of ICONS) {
    const dst = path.join(outDir, name);

    if (preExists) {
      try {
        await fs.copyFile(path.join(preDir, name), dst);
        done++;
        continue;
      } catch {
        /* 落到下面的 JS 兜底 */
      }
    }

    const src = path.join(SRC_IMAGES, name);
    let buf;
    try {
      buf = await fs.readFile(src);
    } catch {
      continue;
    }
    const out = recolorPng(buf, zlib);
    await fs.writeFile(dst, out || buf);
    if (out) done++;
  }

  console.log(
    `[brand] 图标改色 ${done}/${ICONS.length}（#009DF1 -> #7C3AED）` +
      (preExists ? " [预生成]" : " [JS 兜底]")
  );
}

/** 解析 PNG 并重映射品牌蓝像素。返回 null 表示格式不受支持。 */
function recolorPng(buf, zlib) {
  // 校验 PNG 签名
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== SIG[i]) return null;

  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) return null;
    } else if (type === "IDAT") {
      idat.push(Buffer.from(data));
    } else if (type === "IEND") {
      break;
    }
    pos += 12 + len;
  }
  if (!width || !height) return null;

  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);

  // 反 PNG 滤波（逐行），再对品牌蓝做色相重映射
  const prior = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.from(line);

    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0;
      const b = prior[i];
      const c = i >= channels ? prior[i - channels] : 0;
      let v = cur[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 0xff;
    }

    // 色相重映射
    for (let x = 0; x < width; x++) {
      const o = x * channels;
      const r = cur[o], g = cur[o + 1], bl = cur[o + 2];
      if (bl > 120 && bl - r > 40 && g > 60) {
        const t = Math.min(1, Math.max(0, (r + g + bl) / 765));
        const k = 0.72 + 0.42 * Math.min(1, Math.max(0, (t - 0.25) / 0.45));
        cur[o] = Math.min(255, Math.round(DST_RGB[0] * k));
        cur[o + 1] = Math.min(255, Math.round(DST_RGB[1] * k));
        cur[o + 2] = Math.min(255, Math.round(DST_RGB[2] * k));
      }
    }

    cur.copy(out, y * stride);
    cur.copy(prior);
  }

  return encodePng(out, width, height, channels, zlib);
}

/** 用 filter=0 重新编码 PNG（体积略大但实现简单且无损）。 */
function encodePng(pixels, width, height, channels, zlib) {
  const stride = width * channels;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const body = zlib.deflateSync(raw, { level: 9 });

  const chunks = [];
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  chunks.push(sig);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = channels === 4 ? 6 : 2;
  chunks.push(chunk("IHDR", ihdr, zlib));
  chunks.push(chunk("IDAT", body, zlib));
  chunks.push(chunk("IEND", Buffer.alloc(0), zlib));
  return Buffer.concat(chunks);
}

function chunk(type, data, zlib) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

let CRC_TABLE = null;
function crc32(buf) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ 0xffffffff;
}

async function main() {
  try {
    await fs.access(BUILD_DIR);
  } catch {
    console.error("[brand] 未找到 build/chrome，请先执行 pnpm build:chrome");
    process.exit(1);
  }
  console.log("[brand] 开始品牌化（知易自建版）...");
  await rewriteLocales();
  await recolorIcons();
  console.log("[brand] 完成。重新加载扩展即可看到新名称与图标。");
}

main();
