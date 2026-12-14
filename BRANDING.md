# 品牌化与去上游化说明

> 本文档记录本项目相对上游 KISS Translator 做的**标识改造**，
> 目的是让自建版与商店版可区分，并把所有上游链接指向本项目。

---

## 为什么要做这些

本机同时安装商店版「简约翻译」与自建版时，两者**名称、版本、图标完全一致**，
扩展管理页无法分辨。更严重的是：上游的版本检查会提示「有新版 2.2.9」，
诱导用户点「下载更新」去装**上游版本**，把知易改造覆盖掉。

---

## 改了什么

### 1. 名称

` .env`：

```ini
REACT_APP_NAME=ZhiYi Translate
REACT_APP_NAME_CN=知易翻译（自建）
```

`brand-zhiyi.mjs` 会把这个名称写进**全部 11 个语言包**
（`build/chrome/_locales/*/messages.json` 的 `app_name`）。

> 名称走 `_locales` 是因为 `manifest.json` 用的是 `__MSG_app_name__` 占位符。

### 2. 图标

把上游品牌蓝 `#009DF1` 换成知易青紫 `#7C3AED`，保留白色图案与抗锯齿层次。

- `gen-zhiyi-icons.py` —— 用 PIL 生成紫色图标到 `public/images-zhiyi/`
- `brand-zhiyi.mjs` —— 构建后拷贝到 `build/chrome/images/`

> **为什么用 Python 生成**：上游 10 个 logo 里有 5 个是**调色板模式(P)** PNG，
> 纯 JS 解析需要额外实现 PLTE/tRNS 分块处理。`brand-zhiyi.mjs` 保留了
> 纯 JS 兜底实现（支持 RGBA/RGB），但优先用预生成的文件。

### 3. 版本检查改为本地

```ini
REACT_APP_VERSION_URL=version.txt
REACT_APP_VERSION_URL_GITHUB=version.txt
REACT_APP_VERSION_URL_DEV=version.txt
```

配套文件：`public/version.txt`（内容 = 当前版本号）。

**效果**：不再提示「有新版 2.2.9」，不再诱导下载上游版本。

### 4. 网站适配规则改为本地

```ini
REACT_APP_RULESURL=rules/kiss-rules_v2.json
REACT_APP_RULESURL_ON=rules/kiss-rules-on_v2.json
REACT_APP_RULESURL_OFF=rules/kiss-rules-off_v2.json
```

配套文件：`public/rules/*.json`（三个规则库，共 21KB，各 19 条规则）。

**这些规则是什么**：网站适配 CSS 选择器，让翻译框在 YouTube/知乎等站点定位更准。
**不是必需**——上游代码本身是缓存优先（`subRules.js:92`），只在首次运行才联网。

### 5. 图标 URL 改为本地

```ini
REACT_APP_LOGOURL=images/logo192.png
```

上游指向 `https://kiss-translator.rayjar.com/images/logo192.png`——
那是**上游服务器上的蓝色图标**，改本地文件没用。改本地路径后设置页才显示紫色图标。

> 上游自己在 `src/homepage/App.js:74` 就用相对路径 `images/logo192.png`，
> 说明扩展端用本地路径才是正确做法。远程 URL 是给网页版用的。

### 6. 品牌链接指向本项目

```ini
REACT_APP_HOMEPAGE=https://github.com/anbeime/translate
REACT_APP_RELEASES_URL=https://github.com/anbeime/translate/releases
SITE_ORIGIN_MASTER=https://github.com/anbeime/translate
SITE_ORIGIN_GITHUB=https://github.com/anbeime/translate
SITE_ORIGIN_DEV=https://github.com/anbeime/translate
```

影响「关于」页链接、「下载更新」按钮、popup 里的官网跳转。

### 7. 聚合网关来源标识

`src/builtin-plugins/routers.js` 里三处（OpenRouter / OrcaRouter / Requesty）：

```diff
- "HTTP-Referer": "https://fishjar.github.io/kiss-translator/",
- "X-OpenRouter-Title": "KISS Translator",
+ "HTTP-Referer": "https://github.com/anbeime/translate",
+ "X-OpenRouter-Title": "ZhiYi Translate",
```

这是调这些平台时带的来源标识（用于对方统计用量），改成知易标识。

### 8. 全站链接去上游化

上游在 UI、README、EPUB 页脚等处散布了大量指向 `fishjar/*` 与
`kiss-translator.rayjar.com` 的链接。本项目已系统性替换：

| 位置 | 上游 | 现在 |
|---|---|---|
| `src/config/url.js` | `fishjar/kiss-worker` 等 4 个仓库 | `anbeime/*` |
| `src/homepage/content.js` | 32 处仓库/商店/社群链接 | 知易仓库 + Discussions |
| `src/views/Popup/supportLinks.js` | 商店评价页 + 上游赞赏页 | 知易仓库 |
| `src/providers/pluginDirectory.js` | `fishjar/kiss-translator-plugins` | `anbeime/skill` |
| `src/views/Options/Apis.js` | 上游 `custom-api_v2.md` | 知易仓库 |
| `src/libs/epub/epubPacker.js` | EPUB 页脚署名 | 知易仓库 + 新品牌名 |
| `public/404.html` | 硬编码 `/kiss-translator/` 子路径 | 改为 `/translate/` |

> `404.html` 的改动是**功能性**的：它硬编码了仓库名用于 GitHub Pages
> 子路径推断，不改的话知易部署到 Pages 后 404 页会跳错路径。

### 9. 移除赞助商推广位

上游把 `ePhoneAI` / `APIMart` 标为「官方推荐赞助商」：

```js
// src/config/apiConstants.js
sponsors: new Set([]),   // 原为 new Set([OPT_TRANS_EPHONEAI, OPT_TRANS_APIMART])
```

**两个服务本身仍保留可用**，只是不再被标为赞助商推荐位。

### 10. 社群二维码替换

上游的赞赏二维码（`sponsorship_wx.jpg`）替换为知易自己的
**微信群 + 公众号**双二维码：

- `public/images/wechat-qr.jpg` —— 微信群
- `public/images/gzh-qr-topgo.jpg` —— 公众号

同时把 10 个语言包的 `donationTitle` / `donationSubtitle` 从「赞赏支持」
改为「加入社群」。

### 11. 「关于」页改为读本地文档

上游「关于」页通过 `URL_RAW_PREFIX` **联网拉取 GitHub 上的 README.md** 渲染。
本项目改为**优先读扩展包内的本地文档**：

```
public/docs/README.md       # 中文
public/docs/README.en.md    # 英文
```

`src/hooks/I18n.js` 的 `useI18nMd` 改为：本地命中即用本地，
本地失败才回退远程（两个 `useGet` 都无条件调用，避免违反 Hooks 规则）。

**效果**：打开「关于」页不再发出网请求，断网也能看到完整说明。

---

## 刻意**没有**改的地方

### `src/config/fileTranslationSites.json`

这是**文件翻译网页版**的站点白名单，`isFileBridgePage()` 用 `new URL(url)` 严格解析：

```js
FILE_WEB_PAGES.some((url) => {
  const production = new URL(url);   // ← 通配符会抛异常
  return page.origin === production.origin && page.pathname === production.pathname;
});
```

**不能**改成 `chrome-extension://*/file-translate.html`——通配符会让 `new URL()` 抛异常，
被 catch 吞掉后导致 file-bridge **完全不工作**。

扩展端的文件翻译走的是**本地页面**，本来就不经过这个白名单。保留原样无害。

### `REACT_APP_OPTIONSPAGE`

扩展端「打开设置页」走的是 Chrome 原生 API：

```js
// background.js:140
await browser.runtime.openOptionsPage();
```

与这个变量无关。它只在 Web/油猴端才用。保留原样。

### `src/scripts/build-safari.js`

Safari 包标识符 `com.fishjar.kiss-translator` 未改——它只是打包元数据，
不影响扩展运行；改动反而可能影响已签名版本。按需再改。

---

## 构建命令

```bash
pnpm build:zhiyi    # 构建 + 自动品牌化
```

等价于：

```bash
pnpm build:chrome && node brand-zhiyi.mjs
```

> `pnpm build:chrome` 保持原样未改，方便日后 merge 上游更新。

### Windows 上的额外步骤

改了源码或 `.env` 后，Local AI 缓存指纹会失效并触发重建，
而上游 `local-ai-cache.mjs:58` 的 `fs.rename` 在 Windows 上会抛 `EPERM(-4048)`。

绕过办法：

```bash
# 1) 清理旧缓存
rm -rf .local-ai-build tmp/local-ai-build-*

# 2) 让 Vite 直接输出到默认 outDir
node node_modules/vite/bin/vite.js build --config vite.config.local-ai.ts

# 3) 补写缓存指纹
node seal-local-ai-cache.mjs

# 4) 正常构建（此时走缓存快路径）
pnpm build:zhiyi
```

**macOS/Linux 不会遇到这个问题**（POSIX 的 rename 语义支持覆盖）。

---

## 验证改动是否生效

重新加载扩展后：

1. **图标** —— `chrome://extensions/` 里应是**紫色**图标
2. **名称** —— 应显示「知易翻译（自建）」
3. **无更新提示** —— 设置页顶部不应再出现「有新版 2.2.9」
4. **设置页 logo** —— 应是紫色，不是蓝色
5. **日志无上游请求** —— 设置 → 日志与诊断，不应再有 `fishjar.github.io` 请求

如果设置页还是旧样子，说明 Chrome 缓存了旧 manifest——
在 `chrome://extensions/` 点刷新按钮，或移除后重新加载。
