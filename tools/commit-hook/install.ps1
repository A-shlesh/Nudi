# Turns on the commit message hook for this clone. Run once from anywhere inside the repository.
$ErrorActionPreference = "Stop"
$root = git rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0) { Write-Host "Run this inside the repository folder."; exit 1 }
git -C $root config core.hooksPath tools/commit-hook/hooks
Write-Host "Commit hook is on. Turn it off with: git config --unset core.hooksPath"
