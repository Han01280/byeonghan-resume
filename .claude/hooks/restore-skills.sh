#!/bin/bash
# Restore project skills (HyperFrames, impeccable, hallmark) from skills-lock.json.
# Skill files are not committed (see .gitignore); this re-installs them each session.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
[ -f skills-lock.json ] || exit 0
command -v npx >/dev/null 2>&1 || { echo "restore-skills: npx not found, skipping" >&2; exit 0; }

# Skip if every skill in the lock file is already present.
missing=0
for name in $(node -e 'console.log(Object.keys(require("./skills-lock.json").skills).join(" "))' 2>/dev/null); do
  [ -e ".claude/skills/$name/SKILL.md" ] || missing=1
done
[ "$missing" = 0 ] && exit 0

npx -y skills experimental_install --agent claude-code -y >/dev/null 2>&1 \
  && echo "restore-skills: skills restored from skills-lock.json" \
  || echo "restore-skills: restore failed (network?); run: npx -y skills experimental_install --agent claude-code -y" >&2
exit 0
