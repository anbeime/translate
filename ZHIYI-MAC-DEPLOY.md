# 知易双语字幕插件 · Mac 部署 runbook

> 基于上游 [fishjar/kiss-translator](https://github.com/fishjar/kiss-translator) v2.2.8（GPL-3.0）本地化改造。
> 本文档面向 **macOS 部署**，含构建、安装、知易接入、语音配置与回流验证。

---

## 0. 前置结论（先读这段）

| 项 | 状态 | 说明 |
|---|---|---|
| 上游 License | **GPL-3.0** | fork 改造合规；分发改造版需同样以 GPL-3.0 开源 |
| 上游版本 | v2.2.8（dev 分支） | clone 时的 HEAD |
| 构建工具链 | Node ≥20 + **pnpm 9.14.4** | 上游 `.pnpm-version` 锁定；用 pnpm 11 会报 `LOCKFILE_CONFIG_MISMATCH` |
| 本地 TTS | **开箱可用，无需配置** | `SystemTTS` 默认 `isDisabled:false`；macOS 的 `speechSynthesis` 音色优质 |
| 知易翻译 | 已接入，需填 API Key | 端点已预设在 `presets.js`，只需在设置页粘贴 Key |
| 知易回流 | 已实装，默认关闭 | 仅用户显式点击才发请求（§3 出域铁律） |

---

## 1. 环境准备（macOS）

```bash
# Node 20+（建议 22 LTS）
brew install node@22

# 启用 corepack 并锁定上游要求的 pnpm 版本
corepack enable
corepack prepare pnpm@9.14.4 --activate
pnpm --version   # 应输出 9.14.4
```

> **为什么必须 9.14.4**：上游 `pnpm-lock.yaml` 由 pnpm 9 生成，且 `overrides` 配置写在 `package.json`
> （pnpm 10+ 已把该字段迁到 `pnpm-workspace.yaml`）。用新版 pnpm 会直接报
> `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH` 拒绝安装。

---

## 2. 构建

```bash
cd kiss-translator

# 安装依赖（约 1600 个包，首次 1-2 分钟）
pnpm install --frozen-lockfile

# 构建 Chrome 扩展
pnpm build:chrome
```

成功标志：

```
Local AI cache verified; skipping build.
✅ Build task for [chrome] completed successfully!
```

产物在 `build/chrome/`（约 52 MB，含端侧 AI 的 wasm/onnx 运行时）。

### 2.1 ⚠️ macOS 上若遇到 `EPERM: rename` 报错

**这是 Windows 特有的问题，macOS 不会遇到。** 记录在此仅供跨平台参考：

上游 `src/scripts/local-ai-cache.mjs:66` 用 `fs.rename(stage, cache)` 原子替换 Local AI 构建缓存。
Windows 上 Node 24 的 `fs.rename` 覆盖已存在目录会抛 `EPERM (-4048)`（POSIX 语义差异）。
**绕过办法**（已在 Windows 侧验证有效）：

```bash
# 1) 让 Vite 直接输出到默认 outDir（vite.config.local-ai.ts:49 已指向 .local-ai-build）
node node_modules/vite/bin/vite.js build --config vite.config.local-ai.ts

# 2) 补写缓存指纹，使后续构建走缓存快路径
node seal-local-ai-cache.mjs
```

之后 `pnpm build:chrome` 会打印 `Local AI cache verified; skipping build.` 并正常完成。

---

## 3. 安装到 Chrome / Edge

1. 打开 `chrome://extensions/`
2. 右上角开启 **开发者模式**
3. 点 **加载已解压的扩展程序**，选择 `build/chrome` 目录
4. 建议固定到工具栏（扩展图标 → 图钉）

> **macOS 权限提示**：首次在 YouTube 使用语音朗读时，若系统弹出麦克风/语音权限请求，
> 那是 `speechSynthesis` 调用系统语音服务所致，**允许即可**（不涉及录音上传）。

---

## 4. 接入知易 FreeSwitch（翻译）

### 4.1 在插件里配置

1. 点扩展图标 → **设置** → 左侧 **翻译服务**
2. 找到 **ZhiYi**（知易 FreeSwitch 网关），点击启用
3. 填入 API Key（见下节获取方式）
4. 保存

插件已预设的端点（`src/builtin-plugins/presets.js`）：

```
URL:      http://39.108.254.228:9000/v1/chat/completions
模型列表:  http://39.108.254.228:9000/v1/models
模型:     auto
```

> **模型固定 `auto`**：知易网关聚合 427 个模型，`auto` 由网关侧智能路由，
> 可规避单模型配额 429（见知易知识卡 #8277）。

### 4.2 获取 API Key

Key 存在知易主库 `llm_providers` 表（name=`freellm`），Base64 编码：

```bash
cd /path/to/zhiyi
python3 -c "
import sqlite3, base64
c = sqlite3.connect('backend/data/antinet.db')
r = c.execute(\"SELECT base_url, api_key_enc FROM llm_providers WHERE name='freellm' AND enabled=1\").fetchone()
print('base_url:', r[0])
print('api_key :', base64.b64decode(r[1]).decode())
"
```

把输出的 `api_key` 粘贴到插件设置页即可。

> **本地网关**：若在 Mac 上自建了 FreeSwitch（`localhost:9000`），
> 把插件 URL 改成 `http://localhost:9000/v1/chat/completions` 即可，零出域。

### 4.3 验证翻译

打开任意 YouTube 英文视频 → 开启字幕 → 插件应显示中英双语。

若译文为空，检查：
- 设置页里 ZhiYi 是否**已启用**且 Key 正确
- 打开 `chrome://extensions/` → ZhiYi 插件的 **Service Worker** 检查视图，看 Console 报错

---

## 5. 语音（本地 TTS，Mac 预设）

### 5.1 为什么 Mac 上音色好

插件用 `SystemTTS` provider，链路为：

```
speakNative (src/builtin-plugins/system-speech.js)
  └→ libs/speech.js
       ├─ 优先 chrome.tts  （走 macOS 原生 speech 服务）
       └─ 回退 speechSynthesis
```

macOS 系统自带高质量中文语音，无需下载任何模型。

### 5.2 确认/安装中文语音

```bash
# 查看已安装的中文语音
say -v '?' | grep zh

# 若没有中文语音：系统设置 → 辅助功能 → 朗读内容 → 系统声音 → 管理声音
# 选择「中文（中国大陆）」下载 Tingting / Meijia / Sinji
```

### 5.3 在插件里启用

1. 设置 → 找到 **SystemTTS**（系统朗读），**默认已启用**
2. 进入 YouTube 字幕设置，开启朗读 / 自动朗读
3. 语速、音色可在 `chrome://extensions/` 的扩展选项里调整

> **完全离线**：`SystemTTS` 不发起任何网络请求，符合知易 §3 出域铁律。

---

## 6. 知易回流（生词 / 字幕 → 太史阁）

### 6.1 机制

模块：`src/subtitle/zhiyiWriteback.js`

- **生词回流**：把 YouTube 字幕里收藏的生词批量写成**事实蓝卡**
- **字幕回流**：把当前中英对照字幕段写成事实蓝卡
- **溯源铁律**：每张卡**强制**携带视频 URL（含时间戳 `&t=42s`），
  满足知易后端 `knowledge_routes.py:567-579` 的机检（蓝卡必须有 `url`/`source`/`source_file_id`）
- **出域铁律**：只有用户**显式点击**才发请求，无后台/定时/预加载上传

### 6.2 配置知易地址

回流默认指向 `http://127.0.0.1:8000`（知易后端默认端口）。
若知易跑在别的地址，在插件设置里改，或：

```js
// 在扩展的 Service Worker 检查视图 Console 里执行
chrome.storage.local.set({ zhiyiBaseUrl: 'http://127.0.0.1:8000' })
```

### 6.3 验证回流

1. 确保知易后端已启动：`curl http://127.0.0.1:8000/api/knowledge/cards?page=1&page_size=1`
2. 在 YouTube 视频里收藏几个生词
3. 点击插件的「回流到知易」
4. 到知易知识库查看，应出现 `[生词] xxx` 标题的蓝卡，`url` 字段指向该视频

---

## 7. 改造清单（相对上游的差异）

| 文件 | 改动 | 用途 |
|---|---|---|
| `src/config/apiConstants.js` | 新增 `OPT_TRANS_ZHIYI` 常量；加入 6 个能力集合 | provider 注册 |
| `src/builtin-plugins/presets.js` | 新增 `[OPT_TRANS_ZHIYI]` 端点预设 | 默认 URL/model |
| `src/builtin-plugins/definitions.js` | 新增 `ZhiYi` 能力契约 | 声明 translate/chat/… |
| `src/builtin-plugins/requests.js` | `[OPT_TRANS_ZHIYI]: genOpenAI` | 请求构造（复用 OpenAI 兼容） |
| `src/builtin-plugins/responses.js` | `parseEphoneaiResponse` | 响应解析 |
| `src/builtin-plugins/textResponses.js` | 3 处 `case` 分支 | 词典/摘要/字幕解析 |
| `src/builtin-plugins/streamResponses.js` | 1 处 `case` 分支 | 流式 delta |
| `src/builtin-plugins/languageMappings.js` | 语言名映射 | `OPT_LANGS_SPEC_NAME` |
| `src/builtin-plugins/thinkingCapabilities.js` | 思考能力映射 | `adapter: "openai"` |
| `src/components/ApiProviderIcon.js` | 图标映射 | `ZhiYi.svg` |
| `public/api/ZhiYi.svg` | **新增**图标 | 24×24 simple-icons 风格 |
| `src/subtitle/zhiyiWriteback.js` | **新增**回流模块 | 生词/字幕 → 蓝卡 |
| `seal-local-ai-cache.mjs` | **新增**（Windows 专用） | 绕过 rename EPERM |

**未改上游核心逻辑**——所有改动都是数据声明式接线，符合上游 `AGENTS.md` 的工程红线。

---

## 8. 常见问题

**Q: 构建报 `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`**
A: pnpm 版本不对。`corepack prepare pnpm@9.14.4 --activate`。

**Q: 译文不显示 / 状态栏提示"翻译服务受限"**
A: 检查 ZhiYi 是否启用 + Key 是否正确 + 网络能到达 `39.108.254.228:9000`。

**Q: 朗读没声音**
A: macOS 系统设置 → 辅助功能 → 朗读内容，确认语音包已下载；或 `say -v '?' | grep zh` 检查。

**Q: 回流报 422**
A: 知易溯源铁律机检拒绝。确认卡片带 `url` 字段（本模块已强制携带，若手动改过请检查）。

**Q: 回流报连接失败**
A: 知易后端没启动，或地址不对。先 `curl` 测通再试。

---

## 9. 分发注意事项（GPL-3.0）

改造版若对外分发：

1. **必须**以 GPL-3.0 开源完整源码
2. 保留上游 `LICENSE` 与作者署名
3. 说明这是 `fishjar/kiss-translator` 的衍生作品
4. 不得使用上游的扩展商店 ID / 商标

自用（自己 Mac 上加载）不受分发条款约束。
