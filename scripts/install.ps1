#Requires -Version 7.0
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$project = Split-Path -Parent $PSScriptRoot
$profileRoot = [Environment]::GetFolderPath('UserProfile')
$target = Join-Path $profileRoot '.gemini/config/plugins/download-monitor'
$cliRoot = Join-Path $profileRoot '.local/bin'
$cli = Join-Path $cliRoot 'agydl.cmd'
$shim = Join-Path $project 'bin/agydl.cmd'
$npmOptions = @('--registry=https://registry.npmjs.org', '--fetch-timeout=20000', '--fetch-retries=1', '--no-audit', '--no-fund')
$downloadDir = if ($env:AGYDL_DEFAULT_DIR) { $env:AGYDL_DEFAULT_DIR } else { Join-Path $profileRoot 'Downloads' }

if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw '此安装脚本适用于 Windows。' }
if (-not (Get-Command agy -ErrorAction SilentlyContinue)) {
    throw '未找到 agy。安装脚本需要 Antigravity 自带的宿主 CLI（agy）来校验和启用插件；装好 Antigravity 后重新运行，或先手工启用插件。'
}
if ((Test-Path -LiteralPath $cli) -and (Get-FileHash -LiteralPath $cli).Hash -ne (Get-FileHash -LiteralPath $shim).Hash) {
    throw "已有其他 agydl 启动脚本，安装已暂停：$cli"
}
Push-Location -LiteralPath $project
try { & npm.cmd ci @npmOptions } finally { Pop-Location }

# Fetch only aria2's official portable release when no suitable executable is present.
$portable = Join-Path $project 'bin/aria2c.exe'
$manager = Join-Path $project 'src/aria2-manager.mjs'
$ariaPath = & node --input-type=module -e 'import { pathToFileURL } from "node:url"; const { findAria2 } = await import(pathToFileURL(process.argv[1]).href); try { console.log(await findAria2()); } catch {}' $manager
if (-not $ariaPath) {
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/aria2/aria2/releases/latest' -TimeoutSec 20
    $asset = $release.assets | Where-Object { $_.name -match '^aria2-.*-win-64bit-build\d+\.zip$' } | Select-Object -First 1
    if (-not $asset) { throw '当前 aria2 官方发布中没有 Windows x64 便携包。' }
    $archive = Join-Path ([IO.Path]::GetTempPath()) ('download-monitor-' + [guid]::NewGuid() + '.zip')
    try {
        Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $archive -TimeoutSec 60
        if ($asset.digest -match '^sha256:(?<hash>[a-f0-9]{64})$') {
            $expectedHash = $Matches.hash
            if ((Get-FileHash -LiteralPath $archive).Hash -ne $expectedHash) { throw 'aria2 压缩包校验失败。' }
        } else {
            Write-Warning "GitHub API 未返回 $asset.name 的 SHA-256 摘要，本次跳过完整性校验。请确认下载来自 aria2 官方发布页，必要时自行核对哈希。"
        }
        $zip = [IO.Compression.ZipFile]::OpenRead($archive)
        try {
            $entry = $zip.Entries | Where-Object { $_.Name -eq 'aria2c.exe' } | Select-Object -First 1
            if (-not $entry) { throw '官方压缩包缺少 aria2c.exe。' }
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $portable, $false)
        } finally { $zip.Dispose() }
    } finally {
        if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
    }
    $ariaPath = $portable
}

Write-Host "aria2c $ariaPath"
New-Item -ItemType Directory -Force -Path $downloadDir | Out-Null
Write-Host "默认下载目录 $downloadDir"
Push-Location -LiteralPath $project
try {
    & npm.cmd run build
    & agy plugin validate --strict .
} finally { Pop-Location }

New-Item -ItemType Directory -Path $target -Force | Out-Null
if ($target -ne $project) {
    $components = @('assets', 'bin', 'dist', 'rules', 'scripts', 'skills', 'src', 'test', 'ui', 'mcp_config.json', 'package.json', 'package-lock.json', 'README.md', 'README.zh-CN.md', 'LICENSE')
    foreach ($component in $components) {
        Copy-Item -LiteralPath (Join-Path $project $component) -Destination $target -Recurse -Force
    }
}
Push-Location -LiteralPath $target
try {
    & npm.cmd ci --omit=dev @npmOptions
} finally { Pop-Location }
if ($target -ne $project) {
    Copy-Item -LiteralPath (Join-Path $project 'plugin.json') -Destination $target -Force
}
& agy plugin validate --strict $target
& agy plugin enable download-monitor
$installed = @(& agy plugin list --json | ConvertFrom-Json | Where-Object { $_.name -eq 'download-monitor' })
if ($installed.Count -ne 1 -or -not $installed[0].enabled) { throw 'Antigravity 未发现启用的 download-monitor 插件。' }

New-Item -ItemType Directory -Path $cliRoot -Force | Out-Null
Copy-Item -LiteralPath $shim -Destination $cli
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$normalized = @($userPath -split ';' | ForEach-Object { [Environment]::ExpandEnvironmentVariables($_.Trim('"')).TrimEnd('\') })
if ($normalized -notcontains $cliRoot) {
    [Environment]::SetEnvironmentVariable('Path', ((@($userPath, $cliRoot) | Where-Object { $_ }) -join ';'), 'User')
}
if (($env:Path -split ';') -notcontains $cliRoot) { $env:Path += ";$cliRoot" }
Write-Host "已安装 $target"
Write-Host "CLI $cli"
