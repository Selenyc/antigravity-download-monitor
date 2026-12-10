#Requires -Version 7.0
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (-not $IsWindows) { throw '此安装脚本适用于 Windows。' }

$project = Split-Path -Parent $PSScriptRoot
$profileRoot = [Environment]::GetFolderPath('UserProfile')
$config = Join-Path $profileRoot '.gemini/config'
$plugins = Join-Path $config 'plugins'
$target = Join-Path $plugins 'download-monitor'
$cliRoot = Join-Path $profileRoot '.local/bin'
$cli = Join-Path $cliRoot 'agydl.cmd'
$shim = Join-Path $project 'bin/agydl.cmd'

if ($project -eq $target -or $project.StartsWith($target + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw '请从解压后的发布包或仓库目录运行安装脚本。'
}
if (-not (Get-Command agy -ErrorAction SilentlyContinue)) {
    throw '未找到 agy。请安装 Antigravity，并将宿主 CLI 加入 PATH。'
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw '未找到 node。请安装 Node.js 22 或更新版本。'
}

# A launcher this plugin wrote may be replaced on upgrade; anything else stops the install.
$cliExisted = Test-Path -LiteralPath $cli -PathType Leaf
$cliPrevious = $null
if ($cliExisted) {
    $cliPrevious = [IO.File]::ReadAllBytes($cli)
    $existing = [Text.Encoding]::UTF8.GetString($cliPrevious)
    $owned = $existing -match 'download-monitor-plugin-shim' -or
             $existing -match 'AGYDL_INSTALLED_ROOT' -or
             $existing -match 'plugins[\\/]download-monitor'
    if (-not $owned -and (Get-FileHash -LiteralPath $cli).Hash -ne (Get-FileHash -LiteralPath $shim).Hash) {
        throw "已有其他 agydl 启动脚本，安装已暂停：$cli"
    }
}

$ariaPath = if ($env:ARIA2C_PATH -and (Test-Path -LiteralPath $env:ARIA2C_PATH.Trim('"') -PathType Leaf)) {
    (Get-Item -LiteralPath $env:ARIA2C_PATH.Trim('"')).FullName
} else {
    (Get-Command aria2c.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
}
if (-not $ariaPath) {
    throw '未找到 aria2c.exe。请运行 winget install --id aria2.aria2 -e 后重开终端，或将 ARIA2C_PATH 设为 aria2c.exe 的完整路径。'
}
Write-Host "aria2c $ariaPath"

$app = Get-Item -LiteralPath (Join-Path $project 'dist/app.html') -ErrorAction SilentlyContinue
if (-not $app -or $app.PSIsContainer -or $app.Length -eq 0) {
    if (Test-Path -LiteralPath (Join-Path $project 'ui/build.mjs') -PathType Leaf) {
        throw '源码目录缺少有效的 dist/app.html。请先运行 npm ci 和 npm run build，再运行安装脚本。'
    }
    throw '发布包缺少有效的 dist/app.html。请重新下载并完整解压 Releases 中的插件 ZIP。'
}
if (-not (Test-Path -LiteralPath (Join-Path $project 'node_modules/@modelcontextprotocol/sdk/package.json') -PathType Leaf)) {
    if (Test-Path -LiteralPath (Join-Path $project 'ui/build.mjs') -PathType Leaf) {
        throw '源码目录缺少生产依赖。请先运行 npm ci，再运行安装脚本。'
    }
    throw '发布包缺少生产依赖。请重新下载并完整解压 Releases 中的插件 ZIP。'
}

$old = Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
if ($old -and (-not $old.PSIsContainer -or ($old.Attributes -band [IO.FileAttributes]::ReparsePoint))) {
    throw "目标应为普通目录：$target"
}

New-Item -ItemType Directory -Path $plugins -Force | Out-Null
$work = (New-Item -ItemType Directory -Path (Join-Path $config ('.download-monitor-' + [guid]::NewGuid()))).FullName
$stage = Join-Path $work 'stage'
$backup = Join-Path $work 'backup'
$oldMoved = $false
$dataMoved = $false
$installedNew = $false
$cliWritten = $false
$pathWritten = $false
$keepBackup = $false
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
try {
    & node (Join-Path $project 'scripts/runtime-files.mjs') $stage
    & agy plugin validate --strict $stage
    if ($old) {
        [IO.Directory]::Move($target, $backup)
        $oldMoved = $true
        # Keep data from installs that used the plugin-local fallback.
        $oldData = Join-Path $backup 'data'
        if (Test-Path -LiteralPath $oldData -PathType Container) {
            [IO.Directory]::Move($oldData, (Join-Path $stage 'data'))
            $dataMoved = $true
        }
    }
    [IO.Directory]::Move($stage, $target)
    $installedNew = $true
    & agy plugin validate --strict $target
    & agy plugin enable download-monitor
    $installed = @(& agy plugin list --json | ConvertFrom-Json | Where-Object { $_.name -eq 'download-monitor' })
    if ($installed.Count -ne 1 -or -not $installed[0].enabled) {
        throw 'Antigravity 未发现启用的 download-monitor 插件。'
    }

    # The old backup is only discarded once the CLI and the user PATH are in place too.
    New-Item -ItemType Directory -Path $cliRoot -Force | Out-Null
    Copy-Item -LiteralPath $shim -Destination $cli -Force
    $cliWritten = $true
    $normalized = @($userPath -split ';' | ForEach-Object { [Environment]::ExpandEnvironmentVariables($_.Trim('"')).TrimEnd('\') })
    if ($normalized -notcontains $cliRoot) {
        [Environment]::SetEnvironmentVariable('Path', ((@($userPath, $cliRoot) | Where-Object { $_ }) -join ';'), 'User')
        $pathWritten = $true
    }
    if (($env:Path -split ';') -notcontains $cliRoot) { $env:Path += ";$cliRoot" }
} catch {
    $keepBackup = $oldMoved
    if ($pathWritten) { [Environment]::SetEnvironmentVariable('Path', $userPath, 'User') }
    if ($cliWritten) {
        if ($cliExisted) { [IO.File]::WriteAllBytes($cli, $cliPrevious) }
        else { Remove-Item -LiteralPath $cli -Force }
    }
    if ($installedNew) { [IO.Directory]::Move($target, $stage) }
    if ($dataMoved) { [IO.Directory]::Move((Join-Path $stage 'data'), $oldData) }
    if ($oldMoved) { [IO.Directory]::Move($backup, $target) }
    $keepBackup = $false
    throw
} finally {
    if ($keepBackup) {
        Write-Warning "自动恢复未完成，原安装备份位于 $backup"
    } else {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
Write-Host "已安装 $target"
Write-Host "CLI $cli"
