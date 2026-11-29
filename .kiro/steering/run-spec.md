---

inclusion: manual

---

# Run spec

Input: the spec name, for example `cli-orchestrator`.

- No spec name: ask for one line. Run nothing.
- No `.kiro/specs/<spec>/tasks.md`: stop and say so.

## Plan

- Take the open tasks from `.kiro/specs/<spec>/tasks.md` in file order.
- Open task: a line `- [ ]`. Skip optional tasks (`- [ ]*`).
- Run sub-tasks before their parent task.
- Show the list first, then start.

## Each task

Do these steps for one task at a time. Never run two at once.

- Write the start time.
- Run the command below, filled in with the spec, the task id and the task title. Wait for it to end.
- Write the end time.
- Read the last lines of the session output.
- Mark the task done in `tasks.md` with its full id and title.
- Wait up to 30 s for the auto-commit hook. Check `git log` for a commit with the task title.
- If no such commit appears, commit the changed files by name with the message `<id> <title>`. Never use `git add -A`. Note "hook did not commit".
- Run `npx vitest --run` after a task that changed code. A docs-only task needs no test run.
- Never push.

```bash
timeout 1800 kiro-cli chat --no-interactive --trust-workspace \
  --trust-tools=fs_read,fs_write,execute_bash \
  --model claude-haiku-5.5 --effort medium \
  "Spec <spec>. Do only task \"<id> <title>\" from .kiro/specs/<spec>/tasks.md, following requirements.md and design.md of that spec. Run only the tests the task names. Do not edit tasks.md. Do not commit or push. Do not start any other task. End with: what changed, test result, and any question."
```

## Stop

- Stop and report when a session exits with an error twice for the same task.
- Stop and report when `npx vitest --run` fails after a task.
- Stop and report when a session reports a question or a conflict with the requirements.
- Do not guess an answer. Ask the user.

## Report

After the last open task, give one line per task:

- Id and title, minutes, commit hash, and whether the hook or you committed.

Then list anything that needs the user.

Keep your own context small: you only start tasks and check results. Do not read code yourself.
