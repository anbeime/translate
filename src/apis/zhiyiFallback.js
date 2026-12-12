/**
 * 知易跨引擎降级（ZhiYi fallback chain）
 *
 * 设计意图：
 * 上游 v2.2.8 已移除 `apiSlugs` 多级 fallback（见 serviceSelection.test.js:138
 * 「single selection ignores leftover fallback lists」），只保留「流式→非流式」降级。
 * 本模块补回**跨 provider** 降级能力，服务于「BuiltinAI 主 + ZhiYi 备」场景：
 * Chrome 端侧 Gemini Nano 快、免费、离线，但偶发不可用（模型未下载 / 底层崩溃 /
 * 语种对不支持）；此时自动切到知易 FreeSwitch，用户无感知。
 *
 * 边界约束：
 * 1. 只在**主引擎抛错或产出空译文**时降级，不改变正常路径行为。
 * 2. 降级是**同一次请求内**的兜底，不写 storage、不改场景配置（避免污染用户设置）。
 * 3. 用户可显式关闭（`zhiyiFallbackEnabled`），关闭后行为与上游完全一致。
 */

/** 判定一个 provider 是否「无产出」，需要触发降级。 */
export function isEmptyTranslation(chunk) {
  if (!chunk) return true;
  const text = chunk.result ?? chunk.translatedText ?? chunk.text;
  if (typeof text !== "string") return false;
  // 仅当译文为纯空白时视为无产出；不要误判合法短译文（如 "OK"）
  return text.trim().length === 0;
}

/**
 * 从已保存的服务实例列表里挑出知易备用实例。
 *
 * @param {Array} apis - DEFAULT_API_LIST / defaultServices 投影出的实例
 * @param {string} primarySlug - 主引擎的 apiSlug（用于排除自身，避免自我降级死循环）
 */
export function pickZhiYiFallback(apis, primarySlug) {
  if (!Array.isArray(apis)) return undefined;
  return apis.find(
    (api) =>
      api &&
      api.apiType === "ZhiYi" &&
      api.apiSlug !== primarySlug &&
      !api.isDisabled
  );
}

/**
 * 读取用户的降级开关。默认开启（符合「主 + 备」的产品预期）。
 */
export async function isFallbackEnabled() {
  try {
    const data = await globalThis.chrome?.storage?.local?.get([
      "zhiyiFallbackEnabled",
    ]);
    return data?.zhiyiFallbackEnabled !== false;
  } catch {
    return true;
  }
}

export async function setFallbackEnabled(enabled) {
  try {
    await globalThis.chrome?.storage?.local?.set({
      zhiyiFallbackEnabled: Boolean(enabled),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * 包一层 generator：先跑主引擎，失败/空产出时用备用引擎重跑一次。
 *
 * 为什么用 generator 包装而不是改 handleTranslate 内部：
 * handleTranslate 是所有 provider 的统一收口，且被批量队列、划词、字幕等多场景复用；
 * 直接改它会把降级语义扩散到全部调用点。这里用高阶函数包装，只在调用方显式启用时生效。
 *
 * @param {Function} run - 形如 (texts, options) => AsyncGenerator 的执行体
 * @param {Function} resolveFallback - () => apiSetting | undefined，惰性解析备用实例
 */
export function withProviderFallback(run, resolveFallback) {
  return async function* fallbackTranslate(texts, options) {
    let fallbackUsed = false;
    try {
      let produced = false;
      for await (const chunk of run(texts, options)) {
        produced = true;
        yield chunk;
      }
      // 主引擎跑完但没有任何产出（例如 BuiltinAI 静默返回空）→ 视为失败
      if (!produced) throw new Error("EMPTY_TRANSLATION");
      return;
    } catch (error) {
      const fallback = await resolveFallback();
      if (!fallback) throw error;

      // 避免主引擎本身就是知易时再降级到知易（无意义且可能死循环）
      if (fallback.apiSlug === options?.apiSetting?.apiSlug) throw error;

      fallbackUsed = true;
      const fallbackOptions = {
        ...options,
        apiSetting: fallback,
        // 备用引擎一律关流式：BuiltinAI 崩溃后的场景下，非流式更稳且便于整段校验
        useStream: false,
        fallbackFrom: options?.apiSetting?.apiSlug,
      };
      yield* run(texts, fallbackOptions);
    } finally {
      if (fallbackUsed) {
        // 仅作诊断标记，供日志排查；不写 storage
        try {
          options?.diagnostic?.mark?.("zhiyi.fallback.used");
        } catch {
          /* diagnostic 可选 */
        }
      }
    }
  };
}
