#!/usr/bin/env bash
# Link every skill in skills/ into ~/.claude/skills, so Claude Code loads them
# in every project. Re-run after adding a skill. A real folder of the same name
# in ~/.claude/skills is left alone (reported), never overwritten.
set -euo pipefail
cd "$(dirname "$0")"
DEST="${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}"
mkdir -p "$DEST"
for dir in skills/*/; do
  name=$(basename "$dir")
  src="$PWD/skills/$name"
  dst="$DEST/$name"
  if [ -L "$dst" ]; then
    ln -sfn "$src" "$dst"; echo "updated  $name"
  elif [ -e "$dst" ]; then
    echo "skipped  $name - $dst exists and is not a link"
  else
    ln -s "$src" "$dst"; echo "linked   $name"
  fi
done
