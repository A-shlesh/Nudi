#!/usr/bin/env bash
# Turns on the commit message hook. No argument: this repository. With a path: any other repository on this computer.
set -e
hooks="$(cd "$(dirname "${BASH_SOURCE[0]}")/hooks" && pwd)"
target="$(git -C "${1:-.}" rev-parse --show-toplevel)"
chmod +x "$hooks/prepare-commit-msg"
if [ "$target" = "$(git -C "$hooks" rev-parse --show-toplevel)" ]; then
  git -C "$target" config core.hooksPath tools/commit-hook/hooks
else
  git -C "$target" config core.hooksPath "$hooks"
fi
echo "Commit hook is on for $target. Turn it off there with: git config --unset core.hooksPath"
