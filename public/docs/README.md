# 知易翻译（自建版）

> 基于 [KISS Translator](https://github.com/fishjar/kiss-translator)（GPL-3.0）的衍生作品。

一个简约、开源的双语对照翻译扩展，接入**知易 FreeSwitch** 与 **Chrome 端侧翻译**。

---

## 与上游的区别

| 能力 | 说明 |
|---|---|
| **知易 FreeSwitch** | 内置翻译引擎，OpenAI 兼容协议，支持 291+ 模型自动路由 |
| **Chrome 端侧翻译** | 默认主引擎，基于 Gemini Nano 本地推理，**无需联网、无需 API Key** |
| **跨引擎降级** | 端侧翻译失败时自动切到知易 FreeSwitch，翻译不中断 |
| **知识回流** | 生词与字幕可回流到知易知识库 |
| **完全本地化** | 版本检查、网站规则、图标全部内置，启动零联网请求 |

---

## 安装

### 从源码构建

```bash
git clone https://github.com/anbeime/translate.git
cd translate

corepack enable
corepack prepare pnpm@9.14.4 --activate
pnpm install --frozen-lockfile

pnpm build:zhiyi        # 构建 + 品牌化，输出到 build/chrome
```

然后在浏览器中加载：

1. 打开 `chrome://extensions`
2. 开启右上角「开发者模式」
3. 点「加载已解压的扩展程序」，选择 `build/chrome` 目录

> macOS / Linux 用户可直接使用上述命令。Windows 上若遇到 Local AI 缓存
> 重建报 `EPERM`，请参考 [BRANDING.md](BRANDING.md) 的构建说明。

---

## 翻译引擎

### 1. Chrome 端侧翻译（默认，推荐）

基于 Chrome 内置的 `Translator` / `LanguageDetector` API（Gemini Nano 端侧模型）。

- **完全本地**：文本不出设备
- **无需配置**：开箱即用
- **首次使用**：Chrome 会自动下载语言模型（约 100MB）

### 2. 知易 FreeSwitch

OpenAI 兼容网关，支持 291+ 模型：

```
http://39.108.254.228:9000/v1
```

在「设置 → 翻译服务」中新增服务，选择 `知易 FreeSwitch` 即可。
`model` 填 `auto` 可自动路由，避免单模型限流。

### 3. 其他

上游支持的全部引擎（OpenAI / DeepSeek / Gemini / Claude / Ollama 等）均保留可用。

---

## 语音朗读

内置 `SystemTTS` 服务，调用系统语音合成：

- **macOS**：使用系统「朗读内容」的语音（推荐在系统设置里装中文语音）
- **Windows**：使用 SAPI 语音
- **无需联网、无需 API Key**

在「设置 → 翻译服务」中启用 `SystemTTS`，翻译结果旁会出现朗读按钮。

---

## 主要功能

- **网页双语对照翻译** —— 保留原文，译文并排显示
- **划词翻译** —— 选中即译，支持词典释义
- **输入框翻译** —— 在任意输入框内直接翻译
- **YouTube 字幕** —— 双语字幕、AI 断句、生词本
- **文件翻译** —— TXT / MD / PDF / EPUB / 图片
- **图片翻译** —— OCR + 翻译
- **多端同步** —— WebDAV / GitHub Gist / 自建 Worker

---

## 加入社群

扫码加入微信群，或关注公众号获取更新与使用帮助：

| 微信群 | 公众号 |
|---|---|
| ![微信群](images/wechat-qr.jpg) | ![公众号](images/gzh-qr-topgo.jpg) |

也欢迎在 [Discussions](https://github.com/anbeime/translate/discussions) 提问交流，
或访问知易站点 [translate.miyucaicai.cn](https://translate.miyucaicai.cn/)。

---

## 相关项目

- [anbeime/skill](https://github.com/anbeime/skill) —— 知易技能仓库 · [站点](https://translate.miyucaicai.cn/)
- [anbeime/kiss-rules](https://github.com/anbeime/kiss-rules) —— 网站适配规则库
- [anbeime/kiss-worker](https://github.com/anbeime/kiss-worker) —— 自建同步服务

---

## 许可证

本项目基于 [KISS Translator](https://github.com/fishjar/kiss-translator) 修改，
遵循 **GPL-3.0** 许可证。详见 [LICENSE](LICENSE)。

原项目版权归原作者所有，感谢上游的杰出工作。
