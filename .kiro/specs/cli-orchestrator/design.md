# Design Document: cli-orchestrator

## Overview

One new steering file and one README section. No code. The Orchestrator is a normal Kiro CLI chat that the user starts and then types `/run-spec <spec>`. It uses the shell to start each Task_Session, so each task gets a fresh context and the Orchestrator's own context stays small.

## 1. Run_Spec outline (`.kiro/steering/run-spec.md`, at most 80 lines)

1. Front-matter `inclusion: manual`. Title `# Run spec`.
2. Input: the spec name. Missing → ask one line. No `tasks.md` → stop (Requirement 1).
3. List the Open_Tasks in order (Requirement 2.1). Show the list first.
4. For each Open_Task: write the start time, run the command in section 2, write the end time (Requirements 2.2 to 2.4).
5. Check: read the Task_Session's last lines; mark the task done with its full id and title; wait up to 30 s for the hook commit; else commit by name (Requirement 3).
6. Run `npx vitest --run` after each task that changed code (Requirement 4.1). A docs-only task needs no test run.
7. Stop rules (Requirement 4). Report table (Requirement 5).
8. "Keep your own context small: do not read code yourself."

## 2. Task_Session command and prompt

```bash
timeout 1800 kiro-cli chat --no-interactive --trust-workspace \
  --trust-tools=fs_read,fs_write,execute_bash \
  --model claude-haiku-5.5 --effort medium \
  "Spec <spec>. Do only task \"<id> <title>\" from .kiro/specs/<spec>/tasks.md, following requirements.md and design.md of that spec. Run only the tests the task names. Do not edit tasks.md. Do not commit or push. Do not start any other task. End with: what changed, test result, and any question."
```

`--trust-tools` lists only file read, file write and shell, which a task needs to edit files and run tests. The session runs in the repo folder.

## 3. README section

Heading `Run a whole spec from the Kiro CLI`, after `Build your own game`. One fenced block:

```text
/run-spec my-game
```

Then 2 to 5 sentences (Requirement 6.2).

## Testing

No new tests: the change is one steering file and one README section. The checkpoint checks the files and the trademark list.
