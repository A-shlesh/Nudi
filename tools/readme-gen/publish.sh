#!/usr/bin/env bash
# Saves the refreshed README: as a pull request (default) or as a commit on the current branch.
set -euo pipefail

git add --intent-to-add -- "$README_PATH"
if git diff --quiet -- "$README_PATH"; then
  echo "README section is already up to date. Nothing to do."
  exit 0
fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
message="scribble: refresh the generated README section"
base="${GITHUB_REF_NAME:-main}"

if [ "$MODE" = "commit" ]; then
  git commit --quiet -m "$message" -- "$README_PATH"
  git push --quiet origin "HEAD:$base"
  echo "Committed the README section to $base."
  exit 0
fi

git switch --quiet -C "$BRANCH"
git commit --quiet -m "$message" -- "$README_PATH"
git push --quiet --force origin "$BRANCH"

if [ "$(gh pr view "$BRANCH" --json state --jq .state 2>/dev/null)" = "OPEN" ]; then
  echo "Updated the open pull request from $BRANCH."
  exit 0
fi

body="The code changed, so the generated **Project overview** in the README was refreshed. Only the text between the readme-gen markers changed."
if gh pr create --base "$base" --head "$BRANCH" --title "Refresh the generated README section" --body "$body"; then
  exit 0
fi
echo "::warning::Pushed $BRANCH but could not open a pull request. Turn on 'Allow GitHub Actions to create and approve pull requests' (Settings > Actions > General), or open it by hand."
