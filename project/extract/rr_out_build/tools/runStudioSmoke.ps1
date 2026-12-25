<#
.SYNOPSIS
    Launcher for the manual Roblox Studio smoke test (H4b).
.DESCRIPTION
    Verifies build/game.rbxl, builds it when missing or stale, locates
    RobloxStudioBeta.exe and opens the place file. Never modifies game code.
#>
param(
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$placePath = Join-Path $repoRoot 'build\game.rbxl'
$robloxDir = Join-Path $repoRoot 'roblox'

function Write-Step {
    param([string]$Message)
    Write-Host "[H4b] $Message"
}

function Test-BuildNeeded {
    if (-not (Test-Path -LiteralPath $placePath)) {
        return $true
    }
    if (-not (Test-Path -LiteralPath $robloxDir)) {
        return $false
    }
    $placeTime = (Get-Item -LiteralPath $placePath).LastWriteTimeUtc
    $newestSource = Get-ChildItem -LiteralPath $robloxDir -Recurse -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1
    if ($null -eq $newestSource) {
        return $false
    }
    return ($newestSource.LastWriteTimeUtc -gt $placeTime)
}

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

$searchPaths = @(
    (Join-Path $env:LOCALAPPDATA 'Roblox\Versions'),
    (Join-Path $env:PROGRAMFILES 'Roblox'),
    (Join-Path ${env:PROGRAMFILES(x86)} 'Roblox')
)

$studioCandidates = @()
foreach ($base in $searchPaths) {
    if ([string]::IsNullOrWhiteSpace($base)) {
        continue
    }
    if (-not (Test-Path -LiteralPath $base)) {
        continue
    }
    $versionDirs = Get-ChildItem -LiteralPath $base -Directory -ErrorAction SilentlyContinue
    foreach ($dir in $versionDirs) {
        $exe = Join-Path $dir.FullName 'RobloxStudioBeta.exe'
        if (Test-Path -LiteralPath $exe) {
            $studioCandidates += Get-Item -LiteralPath $exe
        }
    }
}

$studioExe = $studioCandidates |
    Sort-Object LastWriteTimeUtc -Descending |
    Select-Object -First 1

function Write-SmokeChecklist {
    Write-Host ''
    Write-Host '===== H4b MANUAL SMOKE TEST CHECKLIST ====='
    Write-Host '1. In Studio open the Test tab, choose Clients and Servers, set 2 players, press Start.'
    Write-Host '2. Join as player 2 AFTER player 1 has loaded (late-join): verify full state packet arrives.'
    Write-Host '3. Verify HUD clocks/match timers are in sync on both clients.'
    Write-Host '4. Disconnect and rejoin within the 30 s grace window: player slots and state are restored.'
    Write-Host '   Rejoin after 30 s: grace expired, clean re-entry is expected.'
    Write-Host '5. Observe the Stats/Network panel while moving and kicking:'
    Write-Host '   record ping (ms), bandwidth (KB/s), snapshot rate (snaps/s).'
    Write-Host '6. Stop the session and note any errors or warnings in the Output window.'
    Write-Host '==========================================='
    Write-Host ''
}

if ($null -ne $studioExe) {
    $studioPath = $studioExe.FullName
    Write-Step "Found Roblox Studio: $studioPath"
    Write-Step "Opening place: $placePath"
    Start-Process -FilePath $studioPath -ArgumentList ('"' + $placePath + '"')
    Write-SmokeChecklist
    exit 0
}

Write-Step 'Roblox Studio (RobloxStudioBeta.exe) was not found.'
Write-Host ''
Write-Host 'Searched locations:'
foreach ($base in $searchPaths) {
    if (-not [string]::IsNullOrWhiteSpace($base)) {
        Write-Host "  - $base\*\RobloxStudioBeta.exe"
    }
}
Write-Host ''
Write-Host 'Manual fallback:'
Write-Host '  Open build/game.rbxl in Roblox Studio -> Test tab -> Clients and Servers -> 2 Players -> Start'
Write-Host ''
Write-SmokeChecklist
exit 1
