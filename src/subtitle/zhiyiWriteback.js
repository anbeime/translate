/* global chrome */
/**
 * 知易回流模块（ZhiYi writeback）
 *
 * 设计意图：
 * 把 YouTube 双语字幕场景里用户真正沉淀下来的内容（收藏生词 + 当前字幕上下文）
 * 回写到知易 Antinet 知识库，满足 AGENTS.md「产出必须回流」的铁律。
 *
 * 边界约束（与知易后端契约严格对齐）：
 * 1. 知易后端 `POST /api/knowledge/cards` 有 §2 溯源铁律机检——蓝卡必须带
 *    url / source / source_file_id 之一，否则 422 拒绝。因此这里**始终**带上
 *    YouTube 视频 URL 作为 source，绝不构造无来源卡片。
 * 2. 出域铁律 §3：只有用户**显式点击**「回流到知易」才发请求；不做任何后台、
 *    定时或预加载式的自动上传。收藏生词只写本地 storage，不触网。
 * 3. 不写日志正文，不把 API Key 落到 storage 之外的地方。
 */

import { getWordsWithDefault } from "../libs/storage";
import { STOKEY_WORDS } from "../config";

/** 知易后端默认地址（Mac 本机部署）。用户可在设置里覆盖。 */
export const DEFAULT_ZHIYI_BASE_URL = "http://127.0.0.1:8000";

/** 回流请求超时（毫秒）。知易本地服务正常在百毫秒级。 */
const WRITEBACK_TIMEOUT = 20000;

/**
 * 生成 YouTube 观看页 URL。
 * 这是蓝卡溯源铁律要求的「原文出处」——没有它后端会直接 422。
 */
export function buildVideoUrl(videoId, atSeconds) {
  if (!videoId) return "";
  const base = `https://www.youtube.com/watch?v=${videoId}`;
  return Number.isFinite(atSeconds) && atSeconds > 0
    ? `${base}&t=${Math.floor(atSeconds)}s`
    : base;
}

/**
 * 把一条生词组装成「事实蓝卡」。
 *
 * 蓝卡语义 = 可验证的确定性事实，必须含原文出处。
 * 这里的事实 = 该视频中出现了这个词及其释义。
 */
export function buildWordCard({
  word,
  data = {},
  videoId,
  videoTitle,
  atSeconds,
}) {
  const url = buildVideoUrl(videoId, atSeconds);
  const phonetic = data.phonetic ? `/${data.phonetic}/` : "";
  const definition = data.definition || "";
  const examples = Array.isArray(data.examples) ? data.examples : [];

  const lines = [`生词：${word}${phonetic ? " " + phonetic : ""}`];
  if (definition) lines.push(`释义：${definition}`);
  if (examples.length) {
    lines.push("例句：");
    for (const item of examples.slice(0, 3)) {
      if (typeof item === "string") lines.push(`- ${item}`);
      else if (item && item.text) lines.push(`- ${item.text}`);
    }
  }
  if (videoTitle) lines.push(`出处视频：${videoTitle}`);
  lines.push(`来源：${url}`);

  return {
    card_type: "blue",
    title: `[生词] ${word}${definition ? " - " + String(definition).slice(0, 40) : ""}`,
    content: lines.join("\n"),
    url,
    source: "YouTube 双语字幕 · 生词收藏",
  };
}

/**
 * 把当前字幕上下文组装成「事实蓝卡」。
 *
 * 用于用户在看视频时把某段中英对照内容沉淀下来。
 */
export function buildSubtitleCard({ videoId, videoTitle, atSeconds, en, zh }) {
  const url = buildVideoUrl(videoId, atSeconds);
  const lines = [];
  if (en) lines.push(`原文：${en}`);
  if (zh) lines.push(`译文：${zh}`);
  if (videoTitle) lines.push(`出处视频：${videoTitle}`);
  lines.push(`来源：${url}`);

  return {
    card_type: "blue",
    title: `[字幕] ${String(zh || en || "").slice(0, 40)}`,
    content: lines.join("\n"),
    url,
    source: "YouTube 双语字幕 · 字幕摘录",
  };
}

/**
 * 读取知易服务地址。
 *
 * 从 chrome.storage.local 读取用户配置，缺省回落到本机 8000。
 * 失败不抛错——回流是增强能力，不能影响字幕主链路。
 */
export async function getZhiYiBaseUrl() {
  try {
    const data = await chrome.storage.local.get(["zhiyiBaseUrl"]);
    const url = (data && data.zhiyiBaseUrl) || "";
    return url.trim().replace(/\/+$/, "") || DEFAULT_ZHIYI_BASE_URL;
  } catch {
    return DEFAULT_ZHIYI_BASE_URL;
  }
}

export async function setZhiYiBaseUrl(url) {
  try {
    await chrome.storage.local.set({ zhiyiBaseUrl: String(url || "").trim() });
    return true;
  } catch {
    return false;
  }
}

/**
 * 单张卡片回写知易。
 *
 * @returns {{ok: boolean, id?: number, error?: string}}
 */
export async function writeCard(
  card,
  { baseUrl, timeout = WRITEBACK_TIMEOUT } = {}
) {
  const base = baseUrl || (await getZhiYiBaseUrl());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(`${base}/api/knowledge/cards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(card),
      signal: controller.signal,
    });
    const text = await res.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      /* 非 JSON 响应（如 502 HTML），下面按状态码报错 */
    }
    if (!res.ok) {
      // 422 = 溯源铁律机检拒绝，是最需要让用户看见的错误
      const detail =
        (payload && (payload.detail || payload.message)) ||
        `HTTP ${res.status}`;
      return { ok: false, error: String(detail) };
    }
    return { ok: true, id: payload && (payload.id ?? payload.card_id) };
  } catch (err) {
    const msg =
      err && err.name === "AbortError"
        ? `请求超时（${timeout}ms）`
        : String((err && err.message) || err);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 批量回流收藏生词。
 *
 * 串行发送：知易后端是本地 sqlite 写入，并发反而容易触发锁等待；
 * 且串行能让用户看到逐条进度。任意一条失败不中断整体（收集失败清单返回）。
 */
export async function writebackFavoriteWords({
  videoId,
  videoTitle,
  atSeconds,
  onProgress,
} = {}) {
  const words = await getWordsWithDefault();
  const entries = Object.entries(words || {});
  if (!entries.length) return { ok: true, total: 0, written: 0, failed: [] };

  const baseUrl = await getZhiYiBaseUrl();
  const failed = [];
  let written = 0;

  for (let i = 0; i < entries.length; i++) {
    const [word, data] = entries[i];
    onProgress?.({ index: i + 1, total: entries.length, word });
    const card = buildWordCard({ word, data, videoId, videoTitle, atSeconds });
    const result = await writeCard(card, { baseUrl });
    if (result.ok) written++;
    else failed.push({ word, error: result.error });
  }

  return { ok: failed.length === 0, total: entries.length, written, failed };
}

/**
 * 探测知易服务是否可达，供设置页「测试连接」使用。
 */
export async function pingZhiYi(baseUrl) {
  const base = baseUrl || (await getZhiYiBaseUrl());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${base}/api/knowledge/cards?page=1&page_size=1`, {
      method: "GET",
      signal: controller.signal,
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error:
        err && err.name === "AbortError"
          ? "超时"
          : String((err && err.message) || err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 便于外部构造 storage key（避免各处硬编码字符串）。 */
export { STOKEY_WORDS };
