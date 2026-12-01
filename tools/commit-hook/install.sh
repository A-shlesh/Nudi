#!/usr/bin/env bash
# Turns on the commit message hook for this clone. Run once from anywhere inside the repository.
set -e
root="$(git rev-parse --show-toplevel)"
chmod +x "$root/tools/commit-hook/hooks/prepare-commit-msg"
git -C "$root" config core.hooksPath tools/commit-hook/hooks
echo "Commit hook is on. Turn it off with: git config --unset core.hooksPath"
