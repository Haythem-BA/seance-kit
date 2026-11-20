#!/usr/bin/env bash
# Check that games/<Game_Id>/ has every required entry.
# Plain mode: new-game-check.sh <game-id>. Prints one PASS or FAIL line per entry.
# Exits 0 when all ten entries exist, 1 otherwise. NEW_GAME_ROOT overrides the repo root.
# Hook mode: new-game-check.sh --hook reads one JSON object on stdin. If the path is
# exactly games/<Game_Id>/game.yaml, it runs the same check. Any other path prints
# nothing. Hook mode always exits 0.
root=${NEW_GAME_ROOT:-$(cd "$(dirname "$0")/../.." && pwd)}
idre='^[a-z][a-z0-9]*(-[a-z0-9]+)*$'
hookre='^games/([a-z][a-z0-9]*(-[a-z0-9]+)*)/game\.yaml$'

check() {
  local dir="$root/games/$1" status=0 entry
  for entry in game.yaml constants.ts theme.ts screen.ts phone.ts; do
    if test -f "$dir/$entry"; then echo "PASS $entry"; else echo "FAIL $entry"; status=1; fi
  done
  for entry in rules/ host/ screen/ phone/ look/; do
    if test -d "$dir/$entry"; then echo "PASS $entry"; else echo "FAIL $entry"; status=1; fi
  done
  return $status
}

if [ "${1:-}" = "--hook" ] && [ $# -eq 1 ]; then
  payload=""
  IFS= read -r -d '' -t 5 payload
  # Same fields as trademark-guard.sh: tool_input (or toolArgs), then the first non-empty path field.
  path=$(printf '%s' "$payload" | node -e '
    let d;
    try { d = JSON.parse(require("fs").readFileSync(0, "utf8")); } catch { process.exit(0); }
    const ti = (d && (d.tool_input || d.toolArgs)) || {};
    const vals = [ti.path, ti.file_path, ti.targetFile].map((v) => (v == null ? "" : String(v)));
    process.stdout.write(vals.find((v) => v !== "") ?? "");
  ' 2>/dev/null)
  path=${path#"$root"/} # the tool may pass an absolute path
  if [[ $path =~ $hookre ]]; then
    check "${BASH_REMATCH[1]}"
  fi
  exit 0
fi

id=${1:-}
if ! [[ $id =~ $idre ]]; then
  echo "usage: new-game-check.sh <game-id> (kebab-case, starts with a letter)" >&2
  exit 1
fi
check "$id"
exit $?
