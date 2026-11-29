# Requirements Document

## Introduction

Long spec runs happen in the Kiro CLI. Today a person starts one new chat per task by hand. This spec adds Run_Spec: a manual steering command that makes one Kiro chat the Orchestrator. The Orchestrator starts one new non-interactive Kiro CLI session (a Task_Session) for each open task of a spec, checks the result, and moves on. It also adds a short README section.

Not changed: game code, kit code, tests, `.kiro/hooks/auto-commit.json` and the other steering files.

## Glossary

- **Run_Spec**: the steering file `.kiro/steering/run-spec.md`, used as `/run-spec <spec>`.
- **Orchestrator**: the Kiro chat that follows Run_Spec. It hands out tasks and checks results; it writes no code.
- **Task_Session**: one `kiro-cli chat --no-interactive` run that does exactly one task.
- **Open_Task**: a task line `- [ ]` in the spec's `tasks.md` that is not optional (`- [ ]*`).

## Requirements

### Requirement 1: Start

1. Run_Spec SHALL have the front-matter `inclusion: manual`.
2. WHEN the user gives no spec name, THE Orchestrator SHALL ask for one line and run nothing.
3. WHEN `.kiro/specs/<spec>/tasks.md` does not exist, THE Orchestrator SHALL stop and say so.

### Requirement 2: One Task_Session per task

1. THE Orchestrator SHALL take the Open_Tasks in file order, sub-tasks before their parent, and skip optional tasks.
2. THE Orchestrator SHALL start one Task_Session per Open_Task, wait for it to end, and never run two at once.
3. Each Task_Session SHALL use the command and prompt in design section 2, with model `claude-haiku-5.5`, effort `medium`, and a time limit of 30 minutes.
4. THE Orchestrator SHALL write the start and end time of each Task_Session.

### Requirement 3: Check and commit

1. AFTER each Task_Session, THE Orchestrator SHALL mark the task done in `tasks.md` with its full id and title.
2. THE Orchestrator SHALL wait up to 30 seconds for the auto-commit hook to commit. WHEN no commit with the task's name appears, THE Orchestrator SHALL commit the changed files by name with the one-line message `<id> <title>`, never with `git add -A`, and note "hook did not commit".
3. THE Orchestrator SHALL not push.

### Requirement 4: Stop

1. THE Orchestrator SHALL stop and report WHEN a Task_Session exits with an error twice for the same task, WHEN `npx vitest --run` fails after a task, or WHEN a Task_Session reports a question or a conflict with the requirements.
2. THE Orchestrator SHALL not guess an answer to a question.

### Requirement 5: Report

1. AFTER the last Open_Task, THE Orchestrator SHALL report per task: id and title, minutes, commit hash, and whether the hook or the Orchestrator committed.

### Requirement 6: README

1. README.md SHALL have a section with the heading `Run a whole spec from the Kiro CLI`, placed after `Build your own game`.
2. The section SHALL have one fenced code block with `/run-spec <spec>` and 2 to 5 short sentences: what the Orchestrator does, and that each task runs in its own new Kiro session.
3. Run_Spec and the README section SHALL use no name from `.kiro/trademarks.txt`.
