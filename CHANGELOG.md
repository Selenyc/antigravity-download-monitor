# Changelog

## v1.0.2

- aria2 no longer saves or loads raw session files. When reconnecting to an older engine, the plugin disables its session saving before adding new jobs.
- Job records mask query values and omit fragments. Pause and resume continue to work while the engine is running. After an engine restart, resubmit the original link to resume any partial file.

## v1.0.1

Security and wording fixes before the first public announcement.

- Downloads may only be written inside the default download directory (`AGYDL_DEFAULT_DIR`) and its subdirectories. Absolute paths elsewhere, `..` traversal, and symlink or junction escapes are refused before any directory is created. Set `AGYDL_ALLOW_ANY_DIR=1` to opt out.
- URLs that point at `localhost`, loopback, link-local or the usual private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `100.64.0.0/10` and the matching IPv6 ranges) are refused by default, including host names that resolve there. Set `AGYDL_ALLOW_PRIVATE_NET=1` to opt out. The restriction covers the download URL only: aria2c's RPC stays on loopback, and magnet or BitTorrent downloads still open peer and DHT connections to the internet.
- `list_downloads`, `open_download_monitor` and `app_poll_status` are truly read-only. They report an offline engine with empty lists instead of creating directories or starting aria2c.
- `jobs/<gid>.json` no longer stores request headers or the proxy, and sensitive query parameters plus URL user info are replaced with `REDACTED`. Jobs that used credentials are not retried automatically; submit the download again instead. Records written by v1.0.0 are scrubbed the first time they are touched.
- Added `THIRD_PARTY_NOTICES.md` and included it in the plugin ZIP. `scripts/pack-release.mjs` now fails if the notices do not cover every shipped dependency.
- `scripts/install.ps1` keeps the previous installation until the `agydl.cmd` copy and the user `PATH` update have both succeeded, and restores the plugin directory, the launcher and the `PATH` when a step fails. It now replaces an `agydl.cmd` that this plugin wrote instead of refusing to upgrade.
- The panel uses plainer wording and separates paused tasks from the running ones: 下载中, 排队中, 已暂停 and 已结束.

## v1.0.0

- Initial open-source release of the Antigravity download panel and `agydl` CLI.
- Both interfaces share a local aria2c queue with progress, speed, pause, resume, cancel, and retry.
- The Windows x64 plugin ZIP includes the built panel and production dependencies. Install aria2 separately.
- The release includes `SHA256SUMS.txt` for verifying the ZIP before installation.
