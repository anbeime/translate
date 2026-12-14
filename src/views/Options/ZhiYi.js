import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import LinearProgress from "@mui/material/LinearProgress";
import {
  CloudSyncRoundedIcon,
  RefreshRoundedIcon,
  CloudUploadRoundedIcon,
} from "../../components/icons";
import { useI18n } from "../../hooks/I18n";
import {
  DEFAULT_ZHIYI_BASE_URL,
  getZhiYiBaseUrl,
  pingZhiYi,
  setZhiYiBaseUrl,
  writebackFavoriteWords,
} from "../../subtitle/zhiyiWriteback";

/**
 * 知易知识库设置页（知易自建版独有）
 *
 * 设计意图：
 * 承接「收藏生词 / 字幕摘录 → 回流到知易 Antinet 知识库」这条链路，
 * 让用户能直接在这里配置后端地址、验证可达性，并手动触发回流。
 *
 * 边界约束：
 * 1. 回流是**显式动作**——只有用户点按钮才发请求（AGENTS.md §3 出域铁律），
 *    不做任何后台 / 定时 / 预加载式上传。
 * 2. 回流失败不阻塞主流程：地址不可达时页面照常可用，只提示错误。
 * 3. 生词回流不带视频上下文时，卡片以 `source` 字段满足后端
 *    「蓝卡须带 url / source / source_file_id 之一」的溯源机检。
 */
export default function ZhiYi() {
  const i18n = useI18n();

  /**
   * 取文案并替换 {name} 占位符。
   *
   * i18n() 本身不做占位符替换（只回退到 defaultText），
   * 而连接状态、进度这类文案需要内联动态值，因此在此处统一处理，
   * 保证多语言文案仍可用、动态值也能正确插入。
   */
  const format = (key, params, fallback) => {
    const text = i18n(key, fallback ?? "");
    return String(text).replace(/\{(\w+)\}/g, (_m, name) =>
      params && params[name] !== undefined ? params[name] : ""
    );
  };

  const [baseUrl, setBaseUrl] = useState("");
  const [saved, setSaved] = useState("");
  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState(null);
  const [writing, setWriting] = useState(false);
  const [progress, setProgress] = useState(null);
  const [writeResult, setWriteResult] = useState(null);

  // 页面挂载时读出已配置地址（缺省回落到本机 8000）
  useEffect(() => {
    let alive = true;
    getZhiYiBaseUrl().then((url) => {
      if (alive) setBaseUrl(url);
    });
    return () => {
      alive = false;
    };
  }, []);

  const isValidHttpUrl = (value) => {
    try {
      const url = new URL(value.trim());
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  };

  const handleSave = async () => {
    const value = baseUrl.trim();
    if (!isValidHttpUrl(value)) {
      setSaved(i18n("zhiyi_url_invalid", "地址格式不正确"));
      setPingResult(null);
      return;
    }
    const ok = await setZhiYiBaseUrl(value);
    setSaved(
      ok
        ? i18n("zhiyi_saved", "已保存")
        : i18n("zhiyi_save_failed", "保存失败")
    );
    setPingResult(null);
    if (ok) setBaseUrl(value.replace(/\/+$/, ""));
  };

  const handleTest = async () => {
    if (!isValidHttpUrl(baseUrl)) {
      setPingResult({
        ok: false,
        error: i18n("zhiyi_url_invalid", "地址格式不正确"),
      });
      return;
    }
    // 先用输入框里的值试，未保存也允许直接测试，方便排查
    await setZhiYiBaseUrl(baseUrl.trim());
    setPinging(true);
    setPingResult(null);
    const result = await pingZhiYi(baseUrl.trim());
    setPinging(false);
    setPingResult(result);
  };

  // 回流需要带视频上下文才最完整，但设置页没有播放场景——
  // 这里只带来源标记（source 字段），仍满足后端溯源机检。
  const handleWriteback = async () => {
    setWriting(true);
    setWriteResult(null);
    setProgress({ index: 0, total: 0, word: "" });
    try {
      const result = await writebackFavoriteWords({
        onProgress: setProgress,
      });
      setWriteResult(result);
    } catch (err) {
      setWriteResult({
        ok: false,
        total: 0,
        written: 0,
        failed: [{ word: "", error: String((err && err.message) || err) }],
      });
    } finally {
      setWriting(false);
      setProgress(null);
    }
  };

  return (
    <Box>
      <Stack spacing={3}>
        {/* 后端地址配置 */}
        <Card>
          <CardContent>
            <Typography variant="subtitle1" sx={{ mb: 2 }}>
              <CloudSyncRoundedIcon fontSize="small" sx={{ verticalAlign: "-2px", mr: 1 }} />
              {i18n("zhiyi_backend_url", "知易后端地址")}
            </Typography>
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField
                size="small"
                fullWidth
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={DEFAULT_ZHIYI_BASE_URL}
                spellCheck={false}
                disabled={writing}
                helperText={i18n(
                  "zhiyi_backend_hint",
                  "知易 Antinet 知识库的服务地址，默认为本机 8000"
                )}
              />
              <Button
                variant="contained"
                size="small"
                onClick={handleSave}
                disabled={writing || pinging}
              >
                {i18n("zhiyi_save", "保存")}
              </Button>
              <Button
                variant="outlined"
                size="small"
                onClick={handleTest}
                disabled={writing || pinging}
                startIcon={<RefreshRoundedIcon />}
              >
                {pinging
                  ? i18n("zhiyi_testing", "测试中…")
                  : i18n("zhiyi_test_connection", "测试连接")}
              </Button>
            </Stack>
            {saved && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
                {saved}
              </Typography>
            )}
          </CardContent>
        </Card>

        {/* 连接测试结果 */}
        {pinging && <LinearProgress />}
        {pingResult && (
          <Alert
            severity={pingResult.ok ? "success" : "error"}
            onClose={() => setPingResult(null)}
          >
            {pingResult.ok
              ? format(
                  "zhiyi_connected",
                  { status: pingResult.status },
                  `连接成功（HTTP ${pingResult.status}）`
                )
              : format(
                  "zhiyi_connect_failed",
                  { error: pingResult.error || pingResult.status },
                  `连接失败：${pingResult.error || pingResult.status}`
                )}
          </Alert>
        )}

        <Divider />

        {/* 生词回流 */}
        <Card>
          <CardContent>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              <CloudUploadRoundedIcon fontSize="small" sx={{ verticalAlign: "-2px", mr: 1 }} />
              {i18n("zhiyi_writeback_title", "生词回流到知易")}
            </Typography>
            <Alert severity="info">
              {i18n(
                "zhiyi_writeback_desc",
                "把当前生词本里的词条作为「事实蓝卡」写入知易知识库。每条卡片都会带上「YouTube 双语字幕 · 生词收藏」的来源标记，满足知易的溯源铁律。只有点击下方按钮时才会发送请求，不会自动上传。"
              )}
            </Alert>

            <Stack direction="row" spacing={2} sx={{ mt: 2 }} alignItems="center">
              <Button
                variant="contained"
                size="small"
                onClick={handleWriteback}
                disabled={writing || pinging}
                startIcon={<CloudUploadRoundedIcon />}
              >
                {writing
                  ? i18n("zhiyi_writing", "回流中…")
                  : i18n("zhiyi_writeback_now", "回流收藏生词")}
              </Button>
            </Stack>

            {progress && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mt: 1 }}
              >
                {format(
                  "zhiyi_progress",
                  {
                    word: progress.word,
                    index: progress.index,
                    total: progress.total,
                  },
                  `${progress.word}（${progress.index}/${progress.total}）`
                )}
              </Typography>
            )}
            {writeResult && (
              <Alert
                severity={writeResult.ok ? "success" : "warning"}
                sx={{ mt: 2 }}
              >
                <AlertTitle>
                  {format(
                    "zhiyi_writeback_done",
                    { written: writeResult.written, total: writeResult.total },
                    `回流完成：成功 ${writeResult.written} / 共 ${writeResult.total}`
                  )}
                </AlertTitle>
                {writeResult.failed.length > 0 && (
                  <Box component="ul" sx={{ m: 0, pl: 2 }}>
                    {writeResult.failed.map((item, i) => (
                      <Typography
                        component="li"
                        variant="caption"
                        key={`${item.word}-${i}`}
                      >
                        {item.word || "-"}：{item.error}
                      </Typography>
                    ))}
                  </Box>
                )}
              </Alert>
            )}
          </CardContent>
        </Card>
      </Stack>
    </Box>
  );
}
