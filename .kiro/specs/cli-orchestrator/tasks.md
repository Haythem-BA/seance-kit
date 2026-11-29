# Implementation Plan: cli-orchestrator

## Overview

Three tasks: write Run_Spec, add the README section, checkpoint. `requirements.md` and `design.md` are not changed by this plan. No task changes game code, kit code, tests or `.kiro/hooks/auto-commit.json`.

## Tasks

- [ ] 1. Write the Run_Spec steering file
  - Create `.kiro/steering/run-spec.md` with the front-matter `inclusion: manual`, following the outline in design section 1, at most 80 lines.
  - Copy the Task_Session command and prompt from design section 2 exactly, with `<spec>`, `<id>` and `<title>` as the only placeholders.
  - Read `.kiro/steering/run-task-groups.md` first and keep its style (short bullet lines).
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 4.1, 4.2, 5.1_

- [x] 2. Add the "Run a whole spec from the Kiro CLI" section to `README.md`
  - Add it right after the `Build your own game` section, as in design section 3.
  - One fenced code block with `/run-spec my-game`, then 2 to 5 short sentences.
  - _Requirements: 6.1, 6.2_

- [ ] 3. Checkpoint - Check the files, ask the user if questions arise.
  - Check that `.kiro/steering/run-spec.md` starts with `inclusion: manual` and is at most 80 lines.
  - Check that the README has exactly one heading `Run a whole spec from the Kiro CLI`, after `Build your own game`.
  - Check both files against each term in `.kiro/trademarks.txt`, case-insensitively, and confirm no match.
  - Run `git diff -- .kiro/hooks/auto-commit.json` and confirm it is empty.
  - _Requirements: 1.1, 6.1, 6.2, 6.3_

## Task graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] }
  ]
}
```
