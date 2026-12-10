# download-monitor

[![CI](https://github.com/Selenyc/antigravity-download-monitor/actions/workflows/ci.yml/badge.svg)](https://github.com/Selenyc/antigravity-download-monitor/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Selenyc/antigravity-download-monitor)](https://github.com/Selenyc/antigravity-download-monitor/releases)

[English](README.md) | [简体中文](README.zh-CN.md)

An Antigravity plugin that keeps one local download queue in view: an MCP App panel in the sidebar and an `agydl` command line tool, both driving the same aria2c instance over its JSON-RPC interface.

## How it works

`src/aria2-manager.mjs` owns the engine. On first use it looks for aria2c, starts it detached with RPC bound to `127.0.0.1` on a free port between 16800 and 16999, and writes the port, a random 48-character secret and the PID to `rpc-state.json` in the data directory. Later callers read that file, check that the daemon still answers, and reuse it. A lock file keeps concurrent starts from racing.

The MCP server (`src/server.mjs`) and the CLI (`bin/agydl.mjs`) talk to that one daemon, so a download queued from the terminal shows up in the panel and the other way round. When the CLI runs with the desktop plugin's data directory, or with the installed plugin's `data/`, the manager points it at the desktop data directory so both entry points share a single queue.

The panel is one HTML file, `dist/app.html`, built from `ui/` and served as the MCP resource `ui://download-monitor/app.html`. JavaScript and CSS are inlined, and the page loads nothing from the network.

## Requirements

- Windows x64, PowerShell 7 and Node.js 22 or newer.
- Antigravity with the `agy` CLI on `PATH`.
- Install aria2 separately. The plugin ZIP does not include the aria2 executable. Run `winget install --id aria2.aria2 -e` and open a new terminal, or install an official build and set the user variable `ARIA2C_PATH` to the full path to `aria2c.exe`. Restart Antigravity after changing the user environment.

## Install from Releases (recommended)

1. From [Releases](https://github.com/Selenyc/antigravity-download-monitor/releases), download `antigravity-download-monitor-v<version>-windows-x64-plugin.zip` and `SHA256SUMS.txt` from the same release.
2. In PowerShell, replace the example filename below with the downloaded one. The archive already contains the built panel and production dependencies.

```powershell
$zip = 'antigravity-download-monitor-v1.0.1-windows-x64-plugin.zip'
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
if ("$hash  $zip" -cne (Get-Content -Raw -LiteralPath SHA256SUMS.txt).TrimEnd()) {
    throw 'Release checksum mismatch.'
}
Expand-Archive -LiteralPath $zip -DestinationPath .\download-monitor-release
pwsh -NoProfile -File .\download-monitor-release\scripts\install.ps1
```

The script validates the files with `agy plugin validate --strict`, installs to `%USERPROFILE%\.gemini\config\plugins\download-monitor`, enables the plugin and adds the `agydl.cmd` launcher at `%USERPROFILE%\.local\bin` to the user `PATH`. Restart Antigravity and open a new terminal after installation. An `agydl.cmd` that this plugin wrote earlier is replaced on upgrade; a launcher from anywhere else still stops the install. If a step fails, the previous plugin directory, launcher and user `PATH` are restored.

### Install from source

```powershell
git clone https://github.com/Selenyc/antigravity-download-monitor.git
cd antigravity-download-monitor
npm ci
npm run build
pwsh -NoProfile -File scripts/install.ps1
```

For local development, `npm ci` and `npm run build` prepare the MCP server without installing the plugin.

### Upgrade or uninstall

- To upgrade, close Antigravity, extract the new ZIP into a fresh folder and run its installer. The installer replaces the plugin files and preserves its local `data/` fallback. The host's data directory is separate.
- To uninstall, disable the plugin in Antigravity or run `agy plugin disable download-monitor`. Close Antigravity and remove `%USERPROFILE%\.gemini\config\plugins\download-monitor` and `%USERPROFILE%\.local\bin\agydl.cmd.` If you also want to remove stored jobs and session data, follow the cleanup steps below before deleting a plugin directory that contains fallback `data/`.

## CLI

```
agydl <url> [-o <path>] [--filename <name>] [--wait | --no-wait] [--header "K: V"] [--proxy <url>] [--json]
agydl status [--json]
agydl pause|resume|cancel <gid> [--json]
```

A download waits for completion unless you pass `--no-wait`, which queues it and prints the GID. HTTP, HTTPS, FTP and magnet links are accepted. `--header` can be repeated, `--proxy` takes an HTTP proxy address.

`-o` decides between a file and a directory:

- an existing directory, a path ending in a slash, or any path combined with `--filename` is treated as a directory;
- a path with an extension, or whose parent directory exists, is treated as a file;
- anything else is created as a directory.

With `--json`, JSON goes to stdout and progress lines go to stderr, so `agydl status --json | ConvertFrom-Json` works while a download is still running. The exit code is 1 when the download ends in error or is removed. Cancelling keeps the part already downloaded, and resuming continues from it when the server supports ranges.

The panel groups tasks into four sections: downloading, queued, paused and finished. Paused tasks are kept out of the running sections. The finished section lists the 100 most recent records; the counters in the header come from the engine and cover everything. aria2c saves active downloads periodically, and stopped records disappear when the aria2c process exits.

The CLI writes only inside `AGYDL_DEFAULT_DIR` by default and refuses loopback and private-network URLs by default, the same way the MCP tools do. `agydl status` still starts aria2c when it is not running, because you asked for the queue explicitly; use the MCP read-only tools if you want a query that never starts anything.

## MCP tools

The server registers 11 tools. The seven with an `app_` prefix are called by the panel itself.

| Tool | Purpose |
| --- | --- |
| `open_download_monitor` | Opens the panel in the sidebar or as a full page and returns the current queue. Read-only: it never starts aria2c. |
| `start_download` | Queues a URL. Takes `output_path`, `filename`, `headers`, `proxy` and `wait`. Called without a URL it only opens the panel. |
| `list_downloads` | Returns downloading, queued, paused and finished tasks with the global speed. Read-only: it never starts aria2c. |
| `control_download` | Pause, resume, cancel or retry one task by GID. |
| `app_poll_status` | Panel polling. Read-only: it never starts aria2c. |
| `app_add_download` | The panel's URL box: URL plus an optional directory. |
| `app_pause` | Pauses the task on a card. |
| `app_resume` | Resumes a paused task. |
| `app_cancel` | Cancels a task and keeps what is already on disk. |
| `app_retry` | Queues a failed or cancelled task again. |
| `app_clear_stopped` | Clears completed records and keeps failed ones and the files on disk. |

Retrying works on failed and cancelled tasks only, and only for jobs that carried no credentials. A job that used `headers`, a `proxy` or a signed URL cannot be retried automatically: the credentials were not saved, so submit the download again.

The three read-only tools report an offline engine with empty lists when aria2c is not running. They do not create directories, take the start lock or launch a process. Starting a download, pausing, resuming, cancelling, retrying and clearing records still start aria2c when it is not running.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `AGYDL_DEFAULT_DIR` | Where downloads go when no `-o` or `output_path` is given. Default: `Downloads` in your home directory. This directory is also the only place downloads may be written to by default. |
| `AGYDL_ALLOW_ANY_DIR` | Set to `1` to allow output paths outside `AGYDL_DEFAULT_DIR`. Off by default. |
| `AGYDL_ALLOW_PRIVATE_NET` | Set to `1` to allow loopback and private-network URLs. Off by default. |
| `ARIA2C_PATH` | Path to the aria2c binary. Checked before the plugin's `bin/`, `~/.local/bin/` and `PATH`. |
| `AGYDL_DATA_DIR` | Directory for engine state, the aria2 session and job records. Falls back to `PLUGIN_DATA`, then to `data/` inside the plugin. |
| `PLUGIN_DATA` | Data directory supplied by the host. Same role as `AGYDL_DATA_DIR`, lower priority. |
| `AGYDL_INSTALLED_ROOT` | Root of the installed plugin. `agydl.cmd` falls back to it when `agydl.mjs` is not next to it, and the manager uses it to decide whether the CLI shares the desktop engine. |
| `AGYDL_DESKTOP_DATA_DIR` | Overrides the desktop host data directory, `~/.gemini/antigravity/plugin_data/download-monitor`. |
| `AGYDL_CLI_DATA_DIR` | Overrides the CLI host data directory, `~/.gemini/antigravity-cli/plugin_data/download-monitor`. |

`src/server.mjs` also accepts `--data-dir`, which takes precedence over the variables above. `.env.example` lists the same set.

## Security and privacy

Everything runs with your user account. The defaults below limit what a model that can call the download tools is able to reach.

**Where files are written.** `start_download`, `app_add_download` and `agydl -o` only accept a target inside `AGYDL_DEFAULT_DIR` or one of its subdirectories. Absolute paths elsewhere, `..` traversal, and paths that leave the root through a symlink or a directory junction are refused before any directory is created. Set `AGYDL_ALLOW_ANY_DIR=1` to turn the restriction off.

**Which hosts are contacted.** By default the plugin refuses URLs whose host is `localhost`, a loopback or link-local address, or an address in `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `100.64.0.0/10` or the matching IPv6 ranges, and it also resolves host names and refuses the ones that point at such an address. Set `AGYDL_ALLOW_PRIVATE_NET=1` to allow them.

The loopback restriction on aria2c itself applies to its JSON-RPC listener only: `--rpc-listen-all=false` keeps the control port on `127.0.0.1`. It does not restrict download traffic. A magnet link or a torrent makes aria2c open BitTorrent peer and DHT connections to the public internet, exactly as it would without this plugin.

**What is written to disk.** Download jobs are recorded in `jobs/<gid>.json` under the engine data directory. The record keeps the output location, the file name, the split count and a display URL. Request headers and the proxy are never written, and sensitive query parameters (`token`, `sig`, `signature`, `X-Amz-Signature`, `key`, `auth`, `secret` and similar) plus any URL user info are replaced with `REDACTED`. Because the credentials are gone, such a job is not retried automatically after a failure.

The data directory also holds `aria2.session`, written by aria2c itself, and `rpc-state.json` with the PID and secret of the loopback-only RPC server. aria2c saves unfinished download URLs in its session file, so a signed URL can still be there while the download is unfinished. Treat the data directory as sensitive and remove it when you want the queue gone.

- The desktop and the standard `agydl` launcher use `%USERPROFILE%\.gemini\antigravity\plugin_data\download-monitor.` The default CLI host path, `%USERPROFILE%\.gemini\antigravity-cli\plugin_data\download-monitor`, shares the desktop engine.
- Standalone runs use the configured `--data-dir`, `AGYDL_DATA_DIR` or `PLUGIN_DATA`, or fall back to `data/` under the plugin root. See the environment variables above for overrides.
- To remove completed records, use the panel's clear action. To wipe all retained records and the saved queue, close Antigravity, stop `agydl` and the corresponding aria2c process, then remove the engine data directory and any separate CLI state directory. Use the PID in `rpc-state.json` to identify the process. Downloaded files live in the selected output directory and can be removed separately.

## Tests

```powershell
npm test          # unit + e2e
npm run test:unit # pure functions in downloads.mjs and aria2-manager.mjs
npm run test:e2e  # real aria2c, CLI and stdio MCP
```

The e2e test needs aria2c on `PATH` or in `ARIA2C_PATH`. It creates its own temporary data and download directories and shuts down the aria2c it starts, so it does not touch an engine that is already running. Point `AGYDL_INSTALLED_ROOT` at an installed copy to test that copy instead.

## License

MIT, see [LICENSE](LICENSE). The bundled and shipped third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), which is also included in the release ZIP.

Built on [aria2](https://github.com/aria2/aria2), the [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk), [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) and [proper-lockfile](https://github.com/moxystudio/node-proper-lockfile).
