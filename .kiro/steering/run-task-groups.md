---

inclusion: manual

---

# Run task groups

The user names a spec and the task groups to run (for example "controller 5-8"), and optionally "then review".

- Run the tasks of those groups in order, including checkpoints. Skip optional tasks (marked `*`).

- For each task, start a sub-agent that runs only that one task. Wait for it to finish before starting the next. Never run two at once.

- Each sub-agent must mark its task done only with the task_update tool, never by editing tasks.md. The hook commit only fires on task_update. Say this in every sub-agent brief. Sub-agents have no task_update tool: the sub-agent does the work, does not touch tasks.md and reports; you mark the task done with task_update.

- Keep your own context small: you only hand out tasks and check results. Do not read code yourself.

- After each task, wait up to 30 s for the hook commit, then check that the task is ticked in tasks.md and that `git log` shows a commit with that task's name. If not, stop and tell the user.

- A checkpoint changes no code. If no hook commit appears after a checkpoint, commit tasks.md and tasks.meta.json yourself with the checkpoint's task name.

- When all required sub-tasks of a group are ticked, tick the group's parent too, even if optional sub-tasks are open.

- If a task is unclear or conflicts with the requirements, stop and ask. Do not guess.

- After the last group: if the user said "then review", follow #review-task-group for those groups and report the result. Then stop.

- End with a short report: tasks done, commits, test count, anything that needs the user.
