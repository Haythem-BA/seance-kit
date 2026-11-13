---
inclusion: manual
---

# Review task group

Review the last finished task group in `.kiro/specs/*/tasks.md`. Read only:

- the group's tasks,
- the requirement ids they cite in `requirements.md` and `design.md`,
- the code and tests those commits changed (`git log`, `git diff`).

Do not edit any file. Report in plain short English:

1. Verdict: OK for the next group, or fix first.
2. Bugs ranked by severity: file:line, concrete failure scenario, requirement id.
3. Spec gaps: real-world cases the spec does not cover (phones drop, lock, switch apps, slow network, sockets that hang, timers that never fire, old socket events after a new one opens).
4. Missing tests that matter, and any todo/skipped tests.

Only report what you verified in the code.
