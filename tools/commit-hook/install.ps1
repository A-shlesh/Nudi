# Turns on the commit message hook. No argument: this repository. With a path: any other repository on this computer.
param([string]$Repo = ".")
$ErrorActionPreference = "Stop"
$hooks = Join-Path $PSScriptRoot "hooks"
$target = git -C $Repo rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0) { Write-Host "Not a git repository: $Repo"; exit 1 }
$own = git -C $hooks rev-parse --show-toplevel
if ($target -eq $own) { git -C $target config core.hooksPath tools/commit-hook/hooks }
else { git -C $target config core.hooksPath ($hooks -replace "\\", "/") }
Write-Host "Commit hook is on for $target. Turn it off there with: git config --unset core.hooksPath"
