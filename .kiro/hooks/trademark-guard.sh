#!/usr/bin/env bash
# Pre Tool Use hook: block a file write whose new content contains a name from
# .kiro/trademarks.txt (case-insensitive, whole words). Files inside .kiro/ are
# allowed. Blocks with exit 2 and the reason on stderr. Any other case exits 0.
cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || exit 0
list=.kiro/trademarks.txt
[ -f "$list" ] || exit 0

payload=""
IFS= read -r -d '' -t 5 payload
[ -n "$payload" ] || exit 0

printf '%s' "$payload" | node -e '
  const fs = require("fs");
  const path = require("path");
  let d;
  try { d = JSON.parse(fs.readFileSync(0, "utf8")); } catch { process.exit(0); }
  const ti = d.tool_input || d.toolArgs || {};

  // Files inside .kiro/ are allowed.
  const file = String(ti.path ?? ti.file_path ?? ti.targetFile ?? "");
  if (file) {
    // Resolve symlinks on both sides (macOS /tmp -> /private/tmp) before comparing.
    const root = fs.realpathSync(process.cwd());
    let abs = path.resolve(root, file);
    try { abs = path.join(fs.realpathSync(path.dirname(abs)), path.basename(abs)); } catch {}
    const rel = path.relative(root, abs);
    if (rel === ".kiro" || rel.startsWith(".kiro" + path.sep)) process.exit(0);
  }

  // Collect the new content. Skip paths and the old text of a replace,
  // so removing a trademarked name is not blocked.
  const skipKeys = new Set(["path", "file_path", "targetFile", "oldStr", "old_str", "explanation"]);
  const parts = [];
  const walk = (v, key) => {
    if (skipKeys.has(key)) return;
    if (typeof v === "string") parts.push(v);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(ti, "");
  const content = parts.join("\n");
  if (!content) process.exit(0);

  // Whole-word, case-insensitive match: the name must not touch a letter, digit or "_".
  const names = fs.readFileSync(".kiro/trademarks.txt", "utf8")
    .split("\n").map((s) => s.trim()).filter(Boolean);
  for (const n of names) {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp("(?<![\\p{L}\\p{N}_])" + esc + "(?![\\p{L}\\p{N}_])", "iu").test(content)) {
      console.error("Trademarked name \"" + n + "\" \u2014 use our own words (e.g. \"spirit board\").");
      process.exit(2);
    }
  }
'
