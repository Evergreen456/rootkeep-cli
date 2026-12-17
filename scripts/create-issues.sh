#!/usr/bin/env bash
# Create GitHub issues from docs/wave-issues.md. Safe to re-run: issues whose title already exists are skipped.
# Usage: scripts/create-issues.sh [--repo owner/name] [--dry-run]
# Needs the GitHub CLI (`gh auth login`) unless --dry-run is given.
set -euo pipefail

repo=""
dry_run=false
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:?--repo needs owner/name}"; shift 2 ;;
    --dry-run) dry_run=true; shift ;;
    -h | --help) sed -n '2,4p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

source_file="$(cd "$(dirname "$0")/.." && pwd)/docs/wave-issues.md"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Split the file: one <n>.title, <n>.labels and <n>.body per "## " section.
awk -v dir="$work" '
  { sub(/\r$/, "") }
  /^## / { n++; title = substr($0, 4); sub(/^[0-9]+\. /, "", title); print title > (dir "/" n ".title"); next }
  !n { next }
  /^- Complexity: / { print "complexity:" $3 > (dir "/" n ".labels"); next }
  /^- Type: / { print "type:" $3 > (dir "/" n ".labels"); next }
  /^### / { started = n }
  started == n { print > (dir "/" n ".body") }
' "$source_file"

gh_repo=()
[ -n "$repo" ] && gh_repo=(--repo "$repo")

existing="$work/existing"
: >"$existing"
if [ "$dry_run" = false ]; then
  for level in trivial medium high; do
    gh label create "complexity:$level" --color 5319e7 --force "${gh_repo[@]}"
  done
  for kind in feature bug test docs ci; do
    gh label create "type:$kind" --color 0e8a16 --force "${gh_repo[@]}"
  done
  gh issue list --state all --limit 1000 --json title --jq '.[].title' "${gh_repo[@]}" >"$existing"
fi

i=1
while [ -f "$work/$i.title" ]; do
  title="$(cat "$work/$i.title")"
  labels="$(paste -sd, "$work/$i.labels")"
  if grep -qxF -- "$title" "$existing"; then
    echo "skip (exists): $title"
  elif [ "$dry_run" = true ]; then
    echo "would create: $title [$labels]"
    sed 's/^/    /' "$work/$i.body"
  else
    gh issue create --title "$title" --label "$labels" --body-file "$work/$i.body" "${gh_repo[@]}"
  fi
  i=$((i + 1))
done
echo "$((i - 1)) issues processed"
