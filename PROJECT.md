# Translate · 知易双语字幕翻译

> 浏览器双语对照翻译扩展，接入**知易 FreeSwitch** 翻译引擎与 **Chrome 端侧 AI** 降级链。
>
> 本项目是 [fishjar/kiss-translator](https://github.com/fishjar/kiss-translator)（KISS Translator 简约翻译）的
> **衍生作品**，遵循 **GPL-3.0**。上游完整功能与文档见 [`README.md`](README.md)。

---

## 它解决什么问题

看英文视频时，你需要的不是「把整页翻译成中文」，而是：

1. **双语对照** —— 原文和译文同时可见，边看边学
2. **生词可沉淀** —— 遇到的生词能一键进知识库，而不是看完就忘
3. **能朗读** —— 跟读练发音，且**完全本地**，语音不出机器
4. **翻译引擎可切换** —— 简单句子用浏览器自带的（快、免费、离线），复杂内容用更强的模型

这个项目就是把这四件事串起来。

---

## 双引擎设计

```
                     ┌─────────────────────────────┐
   翻译请求  ──────▶  │  主引擎：Chrome 端侧 AI       │
                     │  (Gemini Nano / Translator)  │
                     │  · 完全本地，零 API Key        │
                     │  · 零费用，离线可用            │
                     └──────────┬──────────────────┘
                                │ 失败 / 零产出
                                ▼
                     ┌─────────────────────────────┐
                     │  备用：知易 FreeSwitch        │
                     │  (OpenAI 兼容网关)            │
                     │  · 复杂内容质量更高            │
                     └─────────────────────────────┘
```

**主引擎**用 Chrome 138+ 内置的 `Translator` / `LanguageDetector` API（底层是 Gemini Nano 端侧模型），
首次使用自动下载模型，之后完全离线。

**备用引擎**是知易 FreeSwitch 网关，OpenAI 兼容协议，复用上游的 `genOpenAI` 请求构造与
`parseEphoneaiResponse` 解析，零核心逻辑改动。

降级是自动的：主引擎抛错或非流式零产出时，静默切到备用引擎，用户无感知。
可在设置里关闭（`zhiyiFallbackEnabled`），关闭后行为与上游完全一致。

> **设计说明**：上游 v2.2.8 只保留「流式→非流式」降级，已移除 `apiSlugs` 多级 fallback
> （见 `serviceSelection.test.js` 的「ignores leftover fallback lists」断言）。
> 本项目的跨 provider 兜底是新增能力，实装在 `src/apis/zhiyiFallback.js`。

---

## 核心特性

### 双语字幕

YouTube 视频字幕双语对照显示，支持 AI 断句与合并。

### 本地语音朗读

走 `SystemTTS` → `chrome.tts` → 系统语音（macOS 上是原生语音服务）。

- **完全离线**，不发起任何网络请求
- macOS 自带高质量中文语音（Tingting / Meijia / Sinji）
- 零配置：`SystemTTS` 默认启用（`defaultServices.js` 中 `isDisabled: false`）

### 知识库回流

把字幕生词、字幕片段写成知易知识库的**事实蓝卡**（`src/subtitle/zhiyiWriteback.js`）。

- 每张卡**强制携带视频 URL**（含 `&t=42s` 时间戳），可回溯到原视频位置
- **仅用户显式点击才发请求**，无后台/定时/预加载上传
- 串行发送，避免本地数据库锁等待

### 全功能保留

上游的划词翻译、输入框翻译、PDF/EPUB/TXT 文件翻译、端侧 AI 模型（Local AI）、
术语库、规则订阅等能力全部保留。

---

## 快速开始

### 环境要求

- Node.js >= 20
- **pnpm 9.14.4**（版本锁定）

```bash
corepack enable
corepack prepare pnpm@9.14.4 --activate
pnpm --version   # 应输出 9.14.4
```

> **为什么必须 9.14.4**：上游 `pnpm-lock.yaml` 由 pnpm 9 生成，且 `overrides` 配置写在
> `package.json`（pnpm 10+ 已迁移到 `pnpm-workspace.yaml`）。
> 用新版 pnpm 会直接报 `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH` 拒绝安装。

### 构建

```bash
pnpm install --frozen-lockfile
pnpm build:chrome
```

成功标志：

```
Local AI cache verified; skipping build.
✅ Build task for [chrome] completed successfully!
```

产物在 `build/chrome/`（约 52 MB，含端侧 AI 运行时）。

### 安装

1. 打开 `chrome://extensions/`
2. 开启右上角**开发者模式**
3. 点**加载已解压的扩展程序**，选择 `build/chrome` 目录

### 配置

**设置 → 翻译服务**：

- **BuiltinAI**（Chrome 端侧）—— 默认启用，无需配置
- **ZhiYi**（知易 FreeSwitch）—— 填入 API Key 即可，端点已预设
- **SystemTTS**（本地朗读）—— 默认启用，无需配置

**详细部署指引**见 [`ZHIYI-MAC-DEPLOY.md`](ZHIYI-MAC-DEPLOY.md)，
含 macOS 语音配置、知易 Key 获取、回流验证与常见问题。

---

## 相对上游的改动

全部为**数据声明式接线**，未改动上游核心逻辑：

| 文件 | 改动 |
|---|---|
| `src/config/apiConstants.js` | 新增 `OPT_TRANS_ZHIYI` 常量与能力集合 |
| `src/builtin-plugins/presets.js` | 知易端点预设（`model: auto`） |
| `src/builtin-plugins/definitions.js` | 能力契约声明 |
| `src/builtin-plugins/{requests,responses,textResponses,streamResponses}.js` | 复用 OpenAI 兼容路径 |
| `src/builtin-plugins/{languageMappings,thinkingCapabilities}.js` | 语言与思考能力映射 |
| `src/components/ApiProviderIcon.js` + `public/api/ZhiYi.svg` | 服务图标 |
| `src/apis/zhiyiFallback.js` | **新增** 跨引擎降级模块 |
| `src/apis/trans.js` | 接入降级链 |
| `src/subtitle/zhiyiWriteback.js` | **新增** 知识库回流模块 |

> `model` 固定为 `auto`：由网关侧智能路由，可规避单模型配额 429。

---

## 测试

```bash
CI=true npx react-app-rewired test --watchAll=false
```

相关套件 **194/194 通过**。全量测试中剩余失败项经 `git stash` 对照实验确认为
上游既存问题（环境相关），与本改造无关。

---

## 许可证

**GPL-3.0** —— 继承自上游 [fishjar/kiss-translator](https://github.com/fishjar/kiss-translator)。

这是衍生作品，保留上游 LICENSE 与署名。若对外分发，需同样以 GPL-3.0 开源完整源码。
自用不受分发条款约束。

---

## 上游同步

```bash
git remote add upstream https://github.com/fishjar/kiss-translator.git
git fetch upstream
git merge upstream/dev
```
