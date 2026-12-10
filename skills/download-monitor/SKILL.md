---
name: download-monitor
description: 使用 aria2c 下载 GitHub Release、安装包、压缩包、模型权重或普通 URL，并查看进度、保存路径、暂停、继续、取消或重试下载。
---

# 下载监控

- 用 `open_download_monitor` 打开面板，也可以粘贴 URL 在面板中启动下载。未指定路径时保存到默认下载目录（`AGYDL_DEFAULT_DIR`，未设置时为用户主目录下的 `Downloads`）。
- 用 `start_download` 提交 URL，可传 `output_path`、`filename`、`headers`、`proxy`。一般直接入队，后续步骤需要文件时传 `wait: true`。
- 终端用 `agydl <url> -o <路径> --wait` 等待落盘，或用 `--no-wait` 立即取得 GID。`--json` 让 stdout 只输出 JSON，进度走 stderr。需要请求头时可重复传 `--header "K: V"`。
- 用 `list_downloads` 或 `agydl status --json` 查看队列。面板和 `control_download` 支持暂停、继续、取消和失败重试，CLI 支持 `agydl pause|resume|cancel <gid>`。
- 默认只能保存到默认下载目录及其子目录，默认拒绝 `localhost`、回环地址和常见内网网段；越界路径和内网地址会被直接拒绝，不要反复重试同一参数，先让用户确认目录或地址。
- `list_downloads`、`open_download_monitor` 只读，aria2c 没运行时返回离线状态和空列表，不会启动引擎；需要真正开跑时用 `start_download` 或 `agydl`。
- 带 `headers`、`proxy` 或签名地址的任务不会保存凭据，失败后不能自动重试，需要用户重新提供下载地址。
