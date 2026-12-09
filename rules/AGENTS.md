# 大文件下载

需要下载 GitHub Release、安装包、压缩包或模型权重时，优先调用下载监控的 `start_download` 工具，或在终端使用 `agydl <url> -o <路径> --wait`。告知外派子代理使用同一入口，便于用户在 Antigravity 侧边栏查看实际进度和速度。未指定路径时保存到默认下载目录（`AGYDL_DEFAULT_DIR`，未设置时为用户主目录下的 `Downloads`）。后台入队后可用 `agydl status` 查看结果，需等文件落盘时使用 `--wait`。
