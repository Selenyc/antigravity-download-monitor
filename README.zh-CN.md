# download-monitor

[![CI](https://github.com/Selenyc/antigravity-download-monitor/actions/workflows/ci.yml/badge.svg)](https://github.com/Selenyc/antigravity-download-monitor/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Selenyc/antigravity-download-monitor)](https://github.com/Selenyc/antigravity-download-monitor/releases)

[English](README.md) | [简体中文](README.zh-CN.md)

一个 Antigravity 插件，把本机的下载队列摆在明面上：侧边栏里的 MCP App 面板，加上命令行工具 `agydl`，两者通过同一个 aria2c 实例的 JSON-RPC 接口工作。

## 工作方式

`src/aria2-manager.mjs` 负责引擎。第一次使用时，它找到 aria2c，以分离进程启动，RPC 只监听 `127.0.0.1`，端口取 16800 到 16999 之间空闲的一个，然后把端口、48 位随机密钥和 PID 写进数据目录下的 `rpc-state.json`。之后的调用先读这个文件，确认守护进程还在响应就直接复用。并发启动由锁文件协调。

MCP 服务（`src/server.mjs`）和 CLI（`bin/agydl.mjs`）连的是同一个守护进程，所以终端里排队的下载会出现在面板里，反过来也一样。CLI 用的是桌面端插件的数据目录，或者已安装插件的 `data/` 时，管理器会把它指向桌面端的数据目录，两个入口共用一个队列。

面板是一个 HTML 文件 `dist/app.html`，由 `ui/` 构建，作为 MCP 资源 `ui://download-monitor/app.html` 提供。JavaScript 和 CSS 都内联在文件里，页面不加载任何网络资源。

## 前置要求

- Windows x64、PowerShell 7 和 Node.js 22 或更新版本。
- 安装 Antigravity，并确保终端能找到 `agy`。
- aria2 需要单独安装，插件 ZIP 不含 aria2 可执行文件。运行 `winget install --id aria2.aria2 -e` 后重开终端，也可以手动安装官方版本，将用户环境变量 `ARIA2C_PATH` 设为 `aria2c.exe` 的完整路径。修改用户环境变量后重启 Antigravity。

## 从 Releases 下载安装（推荐）

1. 打开 [Releases](https://github.com/Selenyc/antigravity-download-monitor/releases)，下载同一版本的 `antigravity-download-monitor-v<version>-windows-x64-plugin.zip` 和 `SHA256SUMS.txt`。
2. 用 PowerShell 执行下面的命令，把示例文件名换成下载的文件名。ZIP 已包含构建好的面板和生产依赖。

```powershell
$checksum = (Get-Content -Raw -LiteralPath SHA256SUMS.txt).TrimEnd()
if ($checksum -cnotmatch '^([0-9a-f]{64})  (antigravity-download-monitor-v\d+\.\d+\.\d+-windows-x64-plugin\.zip)$') {
    throw 'SHA256SUMS.txt 格式无效。'
}
$zip = $Matches[2]
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant() -cne $Matches[1]) {
    throw '发布包 SHA-256 校验失败。'
}
Expand-Archive -LiteralPath $zip -DestinationPath .\download-monitor-release
pwsh -NoProfile -File .\download-monitor-release\scripts\install.ps1
```

脚本会用 `agy plugin validate --strict` 校验插件，安装到 `%USERPROFILE%\.gemini\config\plugins\download-monitor` 并启用。命令行入口 `agydl.cmd` 安装到 `%USERPROFILE%\.local\bin`，脚本会将这个目录加入用户 `PATH`。安装后重启 Antigravity，并在新终端里使用 `agydl`。升级时，之前由本插件写入的 `agydl.cmd` 会被直接覆盖；来自别处的同名启动脚本仍然会中止安装。中途失败时，旧的插件目录、启动脚本和用户 `PATH` 都会还原。

### 从源码安装

```powershell
git clone https://github.com/Selenyc/antigravity-download-monitor.git
cd antigravity-download-monitor
npm ci
npm run build
pwsh -NoProfile -File scripts/install.ps1
```

本地开发时，执行 `npm ci` 和 `npm run build` 后即可启动 MCP 服务。

### 升级与卸载

- 升级时先关闭 Antigravity，将新 ZIP 解压到新目录后运行安装脚本。脚本替换插件文件，保留插件目录内作为备用位置的 `data/`。宿主提供的数据目录独立存放。
- 卸载时先在 Antigravity 禁用插件，或运行 `agy plugin disable download-monitor`。关闭 Antigravity 后删除 `%USERPROFILE%\.gemini\config\plugins\download-monitor` 和 `%USERPROFILE%\.local\bin\agydl.cmd`。如果要删除任务记录和会话数据，请按下方步骤操作。插件目录内有备用 `data/` 时，先停止对应的 aria2c 进程再删除插件目录。

## CLI

```
agydl <url> [-o <路径>] [--filename <文件名>] [--wait | --no-wait] [--header "K: V"] [--proxy <url>] [--json]
agydl status [--json]
agydl pause|resume|cancel <gid> [--json]
```

下载默认等到结束。加 `--no-wait` 只入队并打印 GID。支持 HTTP、HTTPS、FTP 和磁力链接。`--header` 可以重复传，`--proxy` 填 HTTP 代理地址。

`-o` 怎么区分文件和目录：

- 已存在的目录、以斜杠结尾的路径、或者和 `--filename` 一起用的路径，按目录处理；
- 带扩展名，或者父目录已存在的路径，按文件处理；
- 其余情况创建为目录。

`--json` 时 JSON 走 stdout，进度行走 stderr，所以下载还没结束也能用 `agydl status --json | ConvertFrom-Json` 取结果。下载失败或被取消时退出码是 1。取消会保留已经下载的部分，服务器支持 Range 时继续下载会接着传。

面板把任务分成四组：下载中、排队中、已暂停、已结束。暂停的任务不会再混进进行中的分组里。已结束一组显示最近 100 条记录，顶部的计数来自引擎，统计的是全部任务。aria2c 会定期保存进行中的下载，已结束的记录随 aria2c 进程退出而清除。

命令行默认同样只能写进 `AGYDL_DEFAULT_DIR`，默认同样拒绝本机与内网地址。`agydl status` 是你明确要查队列，所以 aria2c 没运行时它仍会启动；想要完全不启动任何东西的查询，请用 MCP 的只读工具。

## MCP 工具

服务端一共注册 11 个工具，其中 7 个以 `app_` 开头的由面板自己调用。

| 工具 | 作用 |
| --- | --- |
| `open_download_monitor` | 在侧边栏或全页打开面板，并返回当前队列。只读，不会启动 aria2c。 |
| `start_download` | 提交 URL，可传 `output_path`、`filename`、`headers`、`proxy`、`wait`。不带 URL 调用时只打开面板。 |
| `list_downloads` | 返回下载中、排队中、已暂停和已结束的任务以及全局速度。只读，不会启动 aria2c。 |
| `control_download` | 按 GID 暂停、继续、取消或重试一个任务。 |
| `app_poll_status` | 面板轮询。只读，不会启动 aria2c。 |
| `app_add_download` | 面板里的地址框：URL 加可选目录。 |
| `app_pause` | 暂停卡片上的任务。 |
| `app_resume` | 继续已暂停的任务。 |
| `app_cancel` | 取消任务，磁盘上已有的部分保留。 |
| `app_retry` | 重新提交失败或已取消的任务。 |
| `app_clear_stopped` | 清空已完成记录，保留失败任务和磁盘上的文件。 |

只有失败和已取消的任务能重试，而且只对没有带凭据的任务有效。用了 `headers`、`proxy` 或带签名地址的任务不能自动重试，因为凭据没有保存，请重新提交下载地址。

三个只读工具在 aria2c 没运行时返回离线状态和空列表，不会建目录、不会抢启动锁、也不会拉起进程。提交下载、暂停、继续、取消、重试和清空记录仍然会在需要时启动 aria2c。

## 环境变量

| 变量 | 作用 |
| --- | --- |
| `AGYDL_DEFAULT_DIR` | 没给 `-o` 或 `output_path` 时的保存目录。默认是用户主目录下的 `Downloads`。默认情况下这也是唯一允许写入的位置。 |
| `AGYDL_ALLOW_ANY_DIR` | 设为 `1` 才允许保存到 `AGYDL_DEFAULT_DIR` 之外。默认关闭。 |
| `AGYDL_ALLOW_PRIVATE_NET` | 设为 `1` 才允许本机与内网地址。默认关闭。 |
| `ARIA2C_PATH` | aria2c 可执行文件的路径。优先于插件的 `bin/`、`~/.local/bin/` 和 `PATH`。 |
| `AGYDL_DATA_DIR` | 引擎状态和任务记录的目录。缺省时依次用 `PLUGIN_DATA`、插件目录下的 `data/`。 |
| `PLUGIN_DATA` | 宿主传进来的插件数据目录，作用同 `AGYDL_DATA_DIR`，优先级更低。 |
| `AGYDL_INSTALLED_ROOT` | 已安装插件的根目录。`agydl.cmd` 在同目录找不到 `agydl.mjs` 时回退到这里；管理器也用它判断 CLI 是否该共用桌面端引擎。 |
| `AGYDL_DESKTOP_DATA_DIR` | 覆盖桌面端宿主的数据目录，默认是 `~/.gemini/antigravity/plugin_data/download-monitor`。 |
| `AGYDL_CLI_DATA_DIR` | 覆盖 CLI 宿主的数据目录，默认是 `~/.gemini/antigravity-cli/plugin_data/download-monitor`。 |

`src/server.mjs` 还接受 `--data-dir`，它的优先级高于上面这些变量。`.env.example` 列的是同一组变量。

## 安全与隐私

所有操作都以你的账户权限运行。下面这些默认限制，决定了能调用下载工具的模型最多能碰到什么。

**文件写到哪里。** `start_download`、`app_add_download` 和 `agydl -o` 只接受 `AGYDL_DEFAULT_DIR` 及其子目录里的目标。指向别处的绝对路径、`..` 穿越，以及通过符号链接或目录联接跳出根目录的路径，都会在建目录之前被拒绝。确实需要写到别处时，设置 `AGYDL_ALLOW_ANY_DIR=1`。

**会连哪些主机。** 默认拒绝主机名是 `localhost`、回环地址、链路本地地址，或落在 `10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`、`169.254.0.0/16`、`100.64.0.0/10` 以及对应 IPv6 网段的地址；域名会先解析，解析到这些地址同样拒绝。确实需要时，设置 `AGYDL_ALLOW_PRIVATE_NET=1`。

aria2c 自身的回环限制只作用于 JSON-RPC：`--rpc-listen-all=false` 让控制端口只监听 `127.0.0.1`，它不限制下载流量。磁力链接和 BT 任务会让 aria2c 按 BitTorrent 的 P2P 和 DHT 机制连到公网，这一点和装不装本插件无关。

**哪些东西会落盘。** 下载任务记录在引擎数据目录的 `jobs/<gid>.json` 里，内容包括保存位置、文件名、分片数和脱敏后的显示 URL。请求头和代理设置留在内存中。显示 URL 会用 `REDACTED` 遮住参数值，去掉用户名、密码和片段，保留磁力链接的主题参数 `xt`。需要重试已脱敏的任务时，请重新提交原链接。

新版只在内存中保留运行队列，接入旧 aria2c 时会先关闭会话保存，再提交新任务。引擎运行期间可以正常暂停和继续。引擎退出后重新提交原链接即可尝试接着下载已有分片。旧版留下的 `aria2.session` 可能含敏感信息，请在旧引擎退出后单独清理。

- 桌面端和默认的 `agydl` 启动脚本使用 `%USERPROFILE%\.gemini\antigravity\plugin_data\download-monitor`。CLI 宿主默认目录 `%USERPROFILE%\.gemini\antigravity-cli\plugin_data\download-monitor` 也会共用桌面端引擎。
- 独立运行时按 `--data-dir`、`AGYDL_DATA_DIR`、`PLUGIN_DATA` 的设置选目录，最后回退到插件目录里的 `data/`。上面的环境变量表也列出了覆盖路径的选项。
- 只清已完成记录时，用面板里的清理功能。要清空保留的任务和队列，先关闭 Antigravity、退出 `agydl`，再用 `rpc-state.json` 的 PID 确认并停止对应的 aria2c 进程，然后删除引擎数据目录及单独的 CLI 状态目录。下载文件保存在指定的输出目录，可按需另行删除。

## 测试

```powershell
npm test          # 单元 + 端到端
npm run test:unit # downloads.mjs 和 aria2-manager.mjs 里的纯函数
npm run test:e2e  # 真实 aria2c、CLI 和 stdio MCP
```

端到端测试需要 `PATH` 里有 aria2c，或者用 `ARIA2C_PATH` 指明。它自己建临时的数据目录和下载目录，结束时关掉它启动的那个 aria2c，不会碰已经在跑的引擎。把 `AGYDL_INSTALLED_ROOT` 指向安装副本，就可以用同一套测试验证安装后的版本。

## 许可证

MIT，见 [LICENSE](LICENSE)。打进包里的第三方组件列在 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，发布 ZIP 里也带着这份文件。

依赖：[aria2](https://github.com/aria2/aria2)、[MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk)、[MCP Apps](https://github.com/modelcontextprotocol/ext-apps)、[proper-lockfile](https://github.com/moxystudio/node-proper-lockfile)。
