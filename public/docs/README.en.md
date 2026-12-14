# ZhiYi Translate (Self-hosted)

> A derivative work based on [KISS Translator](https://github.com/fishjar/kiss-translator) (GPL-3.0).

A minimalist, open-source bilingual translation extension powered by
**ZhiYi FreeSwitch** and **Chrome's built-in on-device translation**.

---

## Differences from upstream

| Capability | Description |
|---|---|
| **ZhiYi FreeSwitch** | Built-in engine, OpenAI-compatible, 291+ models with auto-routing |
| **Chrome on-device translation** | Default primary engine, Gemini Nano local inference — **no network, no API key** |
| **Cross-engine fallback** | Falls back to ZhiYi FreeSwitch when on-device translation fails |
| **Knowledge writeback** | Favorite words and subtitles can flow back to the ZhiYi knowledge base |
| **Fully localized** | Version check, site rules and icons are bundled — zero network requests on startup |

---

## Installation

### Build from source

```bash
git clone https://github.com/anbeime/translate.git
cd translate

corepack enable
corepack prepare pnpm@9.14.4 --activate
pnpm install --frozen-lockfile

pnpm build:zhiyi        # build + branding, output to build/chrome
```

Then load it in your browser:

1. Open `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked" and select the `build/chrome` directory

> macOS / Linux users can use the commands above directly. On Windows, if the
> Local AI cache rebuild fails with `EPERM`, see the build notes in
> [BRANDING.md](BRANDING.md).

---

## Translation engines

### 1. Chrome on-device translation (default, recommended)

Based on Chrome's built-in `Translator` / `LanguageDetector` APIs (Gemini Nano).

- **Fully local**: text never leaves your device
- **Zero config**: works out of the box
- **First use**: Chrome downloads the language model automatically (~100MB)

### 2. ZhiYi FreeSwitch

OpenAI-compatible gateway with 291+ models:

```
http://39.108.254.228:9000/v1
```

Add a service under Settings → Translation Services and pick `ZhiYi FreeSwitch`.
Set `model` to `auto` for automatic routing to avoid per-model rate limits.

### 3. Others

All upstream engines (OpenAI / DeepSeek / Gemini / Claude / Ollama, etc.) remain available.

---

## Speech

The built-in `SystemTTS` service uses the operating system's speech synthesis:

- **macOS**: uses system voices (install Chinese voices in System Settings)
- **Windows**: uses SAPI voices
- **No network, no API key**

Enable `SystemTTS` under Settings → Translation Services; a speak button appears next to translations.

---

## Features

- **Bilingual webpage translation** — original text preserved alongside the translation
- **Selection translation** — select to translate, with dictionary definitions
- **Input box translation** — translate directly inside any input field
- **YouTube subtitles** — bilingual subtitles, AI segmentation, vocabulary book
- **File translation** — TXT / MD / PDF / EPUB / images
- **Image translation** — OCR + translation
- **Multi-device sync** — WebDAV / GitHub Gist / self-hosted Worker

---

## Join the community

Scan to join our WeChat group, or follow the official account for updates:

| WeChat group | Official account |
|---|---|
| ![WeChat group](images/wechat-qr.jpg) | ![Official account](images/gzh-qr-topgo.jpg) |

Questions are also welcome in [Discussions](https://github.com/anbeime/translate/discussions),
or visit the ZhiYi site at [translate.miyucaicai.cn](https://translate.miyucaicai.cn/).

---

## Related projects

- [anbeime/skill](https://github.com/anbeime/skill) — ZhiYi skill repository · [site](https://translate.miyucaicai.cn/)
- [anbeime/kiss-rules](https://github.com/anbeime/kiss-rules) — site adaptation rules
- [anbeime/kiss-worker](https://github.com/anbeime/kiss-worker) — self-hosted sync service

---

## License

This project is a modified version of
[KISS Translator](https://github.com/fishjar/kiss-translator), licensed under
**GPL-3.0**. See [LICENSE](LICENSE).

All original copyright belongs to the upstream authors — thanks for their excellent work.
