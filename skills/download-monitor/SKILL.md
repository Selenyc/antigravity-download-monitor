---
name: download-monitor
description: 使用 aria2c 下载 GitHub Release、安装包、压缩包、模型权重或普通 URL，并查看进度、保存路径、暂停、继续、取消或重试下载。
---

# 下载监控

- 用 `open_download_monitor` 打开面板，也可以粘贴 URL 在面板中启动下载。未指定路径时保存到默认下载目录（`AGYDL_DEFAULT_DIR`，未设置时为用户主目录下的 `Downloads`）。
- 用 `start_download` 提交 URL，可传 `output_path`、`filename`、`headers`、`proxy`。一般直接入队，后续步骤需要文件时传 `wait: true`。
- 终端用 `agydl <url> -o <路径> --wait` 等待落盘，或用 `--no-wait` 立即取得 GID。`--json` 让 stdout 只输出 JSON，进度走 stderr。需要请求头时可重复传 `--header "K: V"`。
- 用 `list_downloads` 或 `agydl status --json` 查看队列。面板和 `control_download` 支持暂停、继续、取消和失败重试，CLI 支持 `agydl pause|resume|cancel <gid>`。
