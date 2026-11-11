#!/usr/bin/env bash
# Post Task Execution hook: if there are changes, run the checks, then commit
# and push to origin. If a check fails, nothing is committed.
cd "$(git rev-parse --show-toplevel)" || exit 1

payload=""
[ -t 0 ] || IFS= read -r -d '' -t 5 payload || true

# 1. No changes: do nothing.
if [ -z "$(git status --porcelain)" ]; then
  echo "auto-commit: no changes, nothing to do."
  exit 0
fi

# 2. Checks first. On failure, do not commit and show which check failed.
if ! out=$(bash .kiro/hooks/check.sh 2>&1); then
  echo "auto-commit: NOT committed because a check failed." >&2
  printf '%s\n' "$out" >&2
  exit 1
fi

# 3. Commit message: task name/number from the hook's stdin JSON, else fallback.
info=$(printf '%s' "$payload" | node -e '
  let d = {};
  try { d = JSON.parse(require("fs").readFileSync(0, "utf8")); } catch {}
  const t = d.task && typeof d.task === "object" ? d.task : {};
  const pick = (...v) => v.find((x) => (typeof x === "string" || typeof x === "number") && String(x).trim());
  const name = pick(d.task_name, d.taskName, d.task_title, d.taskTitle, typeof d.task === "string" ? d.task : undefined, t.name, t.title);
  const num = pick(d.task_number, d.taskNumber, d.task_id, d.taskId, t.number, t.id);
  const clean = (x) => String(x).split("\n")[0].trim().slice(0, 100);
  let msg = "";
  if (name && num) msg = "Task " + clean(num) + ": " + clean(name);
  else if (name) msg = clean(name);
  else if (num) msg = "Complete spec task " + clean(num);
  console.log(msg);
  console.log(msg ? "from the hook stdin JSON" : "fallback, no task name or number in stdin (stdin keys: " + (Object.keys(d).join(", ") || "none") + ")");
' 2>/dev/null)
msg=$(printf '%s\n' "$info" | sed -n 1p)
src=$(printf '%s\n' "$info" | sed -n 2p)
[ -n "$msg" ] || msg="Complete spec task"
[ -n "$src" ] || src="fallback, could not read stdin"

# 4. Commit and push.
git add -A
if ! git commit -q -m "$msg"; then
  echo "auto-commit: git commit failed." >&2
  exit 1
fi
hash=$(git rev-parse --short HEAD)
if ! git push -q origin HEAD; then
  echo "auto-commit: committed $hash but git push failed." >&2
  exit 1
fi
echo "auto-commit: committed and pushed $hash"
echo "auto-commit: message \"$msg\" (source: $src)"
