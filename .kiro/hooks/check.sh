#!/usr/bin/env bash
# Shared checks for the Kiro hooks.
# Prints PASS / SKIP / FAIL per check. Exit 0 if nothing failed, 1 otherwise.
# A check is skipped (with a note) when its tool or folder does not exist yet.
set -u
cd "$(git rev-parse --show-toplevel)" || exit 1

failed=0
pass() { echo "PASS  $1"; }
skip() { echo "SKIP  $1 -- $2"; }
fail() {
  echo "FAIL  $1"
  if [ -n "${2:-}" ]; then printf '%s\n' "$2" | head -n 20 | sed 's/^/        /'; fi
  failed=1
}

# 1. package.json files use exact versions (no "^" or "~")
name="package.json uses exact versions"
pkgs=$(git ls-files -co --exclude-standard | grep -E '(^|/)package\.json$')
if [ -z "$pkgs" ]; then
  skip "$name" "no package.json yet"
elif ! command -v node >/dev/null 2>&1; then
  skip "$name" "node not found"
else
  bad=$(printf '%s\n' "$pkgs" | while IFS= read -r f; do
    [ -f "$f" ] || continue
    node -e '
      const f = process.argv[1];
      let p;
      try { p = JSON.parse(require("fs").readFileSync(f, "utf8")); }
      catch (e) { console.log(f + ": cannot parse (" + e.message + ")"); process.exit(0); }
      for (const k of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])
        for (const [n, v] of Object.entries(p[k] || {}))
          if (/[\^~]/.test(v)) console.log(f + ": " + k + "." + n + " = " + v);
    ' "$f"
  done)
  if [ -n "$bad" ]; then fail "$name" "$bad"; else pass "$name"; fi
fi

# 2. kit/ never imports from games/
name="kit/ does not import from games/"
if [ ! -d kit ]; then
  skip "$name" "no kit/ folder yet"
else
  hits=$(grep -rnI -E "(from|import|require)[[:space:]]*\(?[[:space:]]*['\"][^'\"]*games/" kit 2>/dev/null)
  if [ -n "$hits" ]; then fail "$name" "$hits"; else pass "$name"; fi
fi

# 3. no trademarked names outside .kiro/
name="no trademarked names outside .kiro/"
list=.kiro/trademarks.txt
if [ ! -f "$list" ]; then
  skip "$name" "no $list"
else
  names=$(sed 's/[[:space:]]*$//' "$list" | grep -v '^$')
  if [ -z "$names" ]; then
    skip "$name" "$list is empty"
  else
    hits=$(git ls-files -coz --exclude-standard -- . ':!.kiro' \
      | xargs -0 grep -nIiw -s -F -f <(printf '%s\n' "$names") 2>/dev/null)
    if [ -n "$hits" ]; then fail "$name" "$hits"; else pass "$name"; fi
  fi
fi

# 4. tsc --noEmit
name="tsc --noEmit"
if [ ! -f tsconfig.json ]; then
  skip "$name" "no tsconfig.json yet"
elif [ ! -x node_modules/.bin/tsc ]; then
  skip "$name" "typescript not installed (run npm install)"
else
  if out=$(node_modules/.bin/tsc --noEmit 2>&1); then pass "$name"; else fail "$name" "$out"; fi
fi

# 5. vitest --run
name="vitest --run"
if [ ! -x node_modules/.bin/vitest ]; then
  skip "$name" "vitest not installed yet"
else
  if out=$(node_modules/.bin/vitest --run --passWithNoTests 2>&1); then pass "$name"; else fail "$name" "$(printf '%s\n' "$out" | tail -n 20)"; fi
fi

if [ "$failed" -eq 0 ]; then echo "All checks passed."; else echo "Some checks FAILED."; fi
exit "$failed"
