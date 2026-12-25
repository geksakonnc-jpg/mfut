<#
.SYNOPSIS
    H4b-script: two-player Roblox Studio session helper + [Metrics] collector.
.DESCRIPTION
    Builds/verifies build/game.rbxl (unless -SkipBuild), locates RobloxStudioBeta.exe
    and opens the place, then prints the exact two-client test procedure
    (Test tab -> Clients and Servers -> 2 players -> Start) with the H4b checklist:
    late-join full packet, 30 s grace rejoin, HUD clock sync, Network panel numbers.

    This script NEVER starts the Studio test session itself (agent must not click UI;
    the human runs the session). After you stop the session, press Enter here: the
    script scans %LOCALAPPDATA%\Roblox\logs for fresh *.log files, extracts every
    "[Metrics]" line (client/server, 5 s period per roblox/shared/Metrics.ts) and
    saves the harvest to build\h4b_metrics.log. If nothing is found, it falls back
    to manual-copy instructions from Studio's Output window.
.PARAMETER SkipBuild
    Do not run "npm run build:roblox" when the place is missing/stale.
.PARAMETER SinceHours
    Only consider Studio logs modified within the last N hours (default 4).
#>
param(
    [switch]$SkipBuild,
    [int]$SinceHours = 4
)

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$placePath = Join-Path $repoRoot 'build\game.rbxl'
$robloxDir = Join-Path $repoRoot 'roblox'
$outLog = Join-Path $repoRoot 'build\h4b_metrics.log'

function Write-Step {
    param([string]$Message)
    Write-Host "[H4b-script] $Message"
}

function Test-BuildNeeded {
    if (-not (Test-Path -LiteralPath $placePath)) { return $true }
    if (-not (Test-Path -LiteralPath $robloxDir)) { return $false }
    $placeTime = (Get-Item -LiteralPath $placePath).LastWriteTimeUtc
    $newestSource = Get-ChildItem -LiteralPath $robloxDir -Recurse -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1
    if ($null -eq $newestSource) { return $false }
    return ($newestSource.LastWriteTimeUtc -gt $placeTime)
}

# ── 1. Place build ──
if (Test-BuildNeeded) {
    Write-Step 'build/game.rbxl is missing or older than roblox/ sources.'
    if ($SkipBuild) {
        Write-Step 'Skipping rebuild (-SkipBuild). Run "npm run build:roblox" manually.'
        if (-not (Test-Path -LiteralPath $placePath)) {
            Write-Step 'ERROR: build/game.rbxl does not exist. Cannot open Studio.'
            exit 1
        }
    }
    else {
        Write-Step 'Running "npm run build:roblox"...'
        Push-Location -LiteralPath $repoRoot
        try {
            & npm run build:roblox
            if ($LASTEXITCODE -ne 0) {
                Write-Step "ERROR: npm run build:roblox failed with exit code $LASTEXITCODE."
                exit 1
            }
        }
        finally {
            Pop-Location
        }
        if (-not (Test-Path -LiteralPath $placePath)) {
            Write-Step 'ERROR: build/game.rbxl still missing after build.'
            exit 1
        }
    }
}
else {
    Write-Step 'build/game.rbxl is up to date.'
}

# ── 2. Locate Studio ──
$searchPaths = @(
    (Join-Path $env:LOCALAPPDATA 'Roblox\Versions'),
    (Join-Path $env:PROGRAMFILES 'Roblox'),
    (Join-Path ${env:PROGRAMFILES(x86)} 'Roblox')
)

$studioCandidates = @()
foreach ($base in $searchPaths) {
    if ([string]::IsNullOrWhiteSpace($base)) { continue }
    if (-not (Test-Path -LiteralPath $base)) { continue }
    $versionDirs = Get-ChildItem -LiteralPath $base -Directory -ErrorAction SilentlyContinue
    foreach ($dir in $versionDirs) {
        $exe = Join-Path $dir.FullName 'RobloxStudioBeta.exe'
        if (Test-Path -LiteralPath $exe) { $studioCandidates += Get-Item -LiteralPath $exe }
    }
}

$studioExe = $studioCandidates |
    Sort-Object LastWriteTimeUtc -Descending |
    Select-Object -First 1

if ($null -eq $studioExe) {
    Write-Step 'WARNING: RobloxStudioBeta.exe not found. Open the place manually:'
    Write-Step "  $placePath"
}
else {
    Write-Step "Opening place with $($studioExe.FullName)..."
    Start-Process -FilePath $studioExe.FullName -ArgumentList "`"$placePath`""
}

# ── 3. Human runs the two-client session (this script does NOT click UI) ──
Write-Host ''
Write-Host '===== H4b-script: TWO-CLIENT SESSION PROCEDURE ====='
Write-Host 'In Studio:'
Write-Host '  1. Test tab -> Clients and Servers -> Players: 2 -> Start.'
Write-Host '  2. Client 1 loads first; join client 2 AFTER that (late-join):'
Write-Host '     verify the full state packet arrives before rendering (D8/D13).'
Write-Host '  3. Check HUD clocks/timers in sync on both clients.'
Write-Host '  4. Disconnect and rejoin WITHIN the 30 s grace window -> slot restored;'
Write-Host '     rejoin AFTER 30 s -> grace expired, clean re-entry.'
Write-Host '  5. Watch the Network panel: ping (ms), bandwidth (KB/s), snaps/s;'
Write-Host '     [Metrics] lines are printed to Output every 5 s (client + server).'
Write-Host '  6. Stop the session; note Output errors/warnings.'
Write-Host '===================================================='
Write-Host ''
Write-Host 'Press Enter AFTER the session has stopped to harvest [Metrics] logs...'
[void][System.Console]::ReadLine()

# ── 4. Harvest [Metrics] from fresh Studio logs ──
$logRoot = Join-Path $env:LOCALAPPDATA 'Roblox\logs'
$found = $false
if (Test-Path -LiteralPath $logRoot) {
    $cutoff = (Get-Date).AddHours(-$SinceHours)
    $freshLogs = Get-ChildItem -LiteralPath $logRoot -File -Filter '*.log' -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime -ge $cutoff }
    $hits = @()
    foreach ($f in $freshLogs) {
        $lines = Select-String -LiteralPath $f.FullName -Pattern '\[Metrics\]' -SimpleMatch -ErrorAction SilentlyContinue
        foreach ($m in $lines) { $hits += $m.Line }
    }
    if ($hits.Count -gt 0) {
        $found = $true
        $dir = Split-Path -Parent $outLog
        if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
        $header = @(
            "# H4b-script harvest: $($hits.Count) [Metrics] lines from $($freshLogs.Count) log(s), $(Get-Date -Format o)"
        )
        ($header + $hits) | Set-Content -LiteralPath $outLog -Encoding UTF8
        Write-Step "Harvested $($hits.Count) [Metrics] lines -> build\h4b_metrics.log"
        Write-Step 'First lines:'
        $hits | Select-Object -First 6 | ForEach-Object { Write-Host "  $_" }
        Write-Step 'Record for the H4b ticket: ping, KB/s, snaps/s, HOL alerts, p95 (ms).'
    }
}
if (-not $found) {
    Write-Step 'No fresh [Metrics] lines found in %LOCALAPPDATA%\Roblox\logs.'
    Write-Step 'Fallback: copy the [Metrics] block manually from Studio Output'
    Write-Step "  and paste it into $outLog (create build\ if needed)."
    Write-Step 'Expected format: [Metrics] server|client,5s period (roblox/shared/Metrics.ts).'
    exit 2
}
exit 0
