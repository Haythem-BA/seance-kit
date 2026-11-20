#!/usr/bin/env bash
# Check that games/<Game_Id>/ has every required entry (plain mode).
# Usage: new-game-check.sh <game-id>. Prints one PASS or FAIL line per entry.
# Exits 0 when all ten entries exist, 1 otherwise. NEW_GAME_ROOT overrides the repo root.
id=${1:-}
if ! [[ $id =~ ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ ]]; then
  echo "usage: new-game-check.sh <game-id> (kebab-case, starts with a letter)" >&2
  exit 1
fi
root=${NEW_GAME_ROOT:-$(cd "$(dirname "$0")/../.." && pwd)}
dir="$root/games/$id"
status=0
for entry in game.yaml constants.ts theme.ts screen.ts phone.ts; do
  if test -f "$dir/$entry"; then echo "PASS $entry"; else echo "FAIL $entry"; status=1; fi
done
for entry in rules/ host/ screen/ phone/ look/; do
  if test -d "$dir/$entry"; then echo "PASS $entry"; else echo "FAIL $entry"; status=1; fi
done
exit $status
