---
name: continuity
description: Coordinate and preserve feature work across Claude Code, GitHub Copilot, sessions, and human contributors using Cross-Agent Continuity.
---

# Cross-Agent Continuity

Use the installed `cac` command. Do not invent commands or imply that CAC restores files, synchronizes machines, or provides distributed locks.

## Core model

- **Project context** (`.continuity/PROJECT.md`): durable architecture, constraints, conventions, and decisions.
- **Feature state** (`.continuity/features/<feature-id>.json`): shared feature goal, owner, acceptance criteria, task owners/statuses, next action, and handoff history.
- **Contributor checkpoint** (`.continuity/checkpoints/*.md`): a dated record of what one contributor completed, tested, changed, and plans next.
- **Technical snapshot**: machine-local Git metadata under `~/.cross-agent-continuity/`; it is not a code backup.

Feature state is the current aggregate view. A checkpoint is a historical event. Never treat the newest checkpoint as the complete state of a multi-contributor Feature.

## Resume — take over existing work

1. Run `cac resume`, then `cac status` and `git status --short --branch`.
2. Read `PROJECT.md`, `STATE.md`, the latest checkpoint, and relevant files under `.continuity/features/`.
3. If a Feature ID is known, run `cac feature show --id FEATURE_ID`; otherwise run `cac feature list`.
4. Inspect the actual working tree and Git history before editing. The code and Git state are authoritative; continuity data is context, not proof that code exists.
5. Identify the Feature Owner, your assigned task, its current owner/status, acceptance criteria, dependencies, changed files, and next action.
6. Do not rescan the repository by default. Follow references and inspect only relevant code/tests.

If no feature record exists, do not invent one silently. Ask whether to create it, or create one only when the user's request clearly authorizes it.

## Work — execute and coordinate a task

1. Confirm the Feature goal and acceptance criteria before implementation.
2. Keep the Feature Owner responsible for overall scope and integration. Give each independently changing task one Task Owner.
3. Before parallel work, agree on task IDs and file ownership boundaries. Avoid simultaneous edits to the same files. CAC has no distributed task lock or conflict-free merge mechanism.
4. Create or update task records with `cac task add` / `cac task update`. Use statuses `todo`, `in_progress`, `blocked`, and `done`.
5. Update Feature status with `cac feature update`; valid values are `planned`, `active`, `blocked`, `completed`, and `cancelled`.
6. Make small, verifiable changes. Run relevant tests and report exact commands/results. Do not mark a task or Feature completed until its acceptance criteria are verified.
7. After pulling or receiving another contributor's changes, inspect Git status/diff and rerun relevant tests before continuing.

Useful commands:

```bash
cac feature list
cac feature show --id FEATURE_ID
cac feature create --id FEATURE_ID --title "..." --owner "..." --goal "..." --acceptance "Criterion one
Criterion two" --next "First action"
cac feature update --id FEATURE_ID --status active --owner "..." --next "..."
cac task add --feature FEATURE_ID --id TASK_ID --title "..." --owner "..." --files "src/a.js,tests/a.test.js"
cac task update --feature FEATURE_ID --id TASK_ID --status in_progress --next "..."
```

## Checkpoint — record verifiable progress

At a meaningful milestone, before context compaction, before ending a session, and before handing work off, proactively create a checkpoint. The user should not have to compose checkpoint fields manually.

### AI-generated checkpoint workflow

1. Summarize the work from the current conversation and verified project state. Use `git status --short --branch`, relevant diffs, recent commits, test output already observed, and the current `.continuity/STATE.md` / Feature state as evidence. Inspect only relevant files; do not rescan the repository.
2. Prepare four concise fields:
   - **Summary:** the current goal and meaningful progress.
   - **Done:** verifiable completed work, materially changed paths, and exact tests/results.
   - **Next:** the single most useful concrete next action, plus dependencies or ownership boundaries when relevant.
   - **Blocker:** actual blockers/risks, or `None` when none are known.
3. Include Feature ID, Task ID, contributor/agent, and current owner when applicable. Do not invent missing IDs, test results, decisions, or blockers. Say when something was not verified.
4. Save the AI-generated fields using the CLI:

```bash
cac save --summary "AI-generated summary" --done "AI-generated completed work" --next "AI-generated next action" --blocker "None or actual blockers"
```

5. Confirm the CLI reports that the checkpoint was saved. Never claim success if the command fails.

When the user says “save progress”, “checkpoint”, “wrap up”, or asks to end the session, follow this workflow without asking them to write the fields. Explicit user-provided wording takes precedence. The CLI remains deterministic and does not call an AI model; the active agent performs the summarization. Manual `cac save --summary ...` usage remains supported.

The command stores a semantic Markdown checkpoint and a local metadata snapshot. It does not capture full file contents or a full conversation transcript. Never include credentials, tokens, private keys, or `.env` values.

## Handoff — transfer task responsibility

Before handing work to another contributor:

1. Save a checkpoint.
2. Record the handoff, naming the target and task. Include completed work, next action, and blockers:

```bash
cac handoff --feature FEATURE_ID --task TASK_ID --to "Person or Agent" --summary "..." --done "..." --next "..." --blocker "..."
```

3. The handoff updates that task's owner to the target and appends a handoff event with the current branch, commit, and working-tree summary.
4. Tell the receiver whether changes are committed, uncommitted, or need to be transferred separately.

The receiver must run Resume steps and independently verify the code, Git state, tests, and acceptance criteria. A handoff record does not transfer files, sessions, or uncommitted changes.

## Shared-state and Git rules

- Feature files are per Feature under `.continuity/features/`; keep unrelated Features separate.
- `cac` serializes local updates to the same Feature file with a filesystem lock. If a lock error occurs, verify no CAC process is active before considering manual lock cleanup.
- This lock is local to one filesystem. It does not coordinate different machines or prevent Git merge conflicts. Resolve concurrent edits deliberately; never assume last-write-wins is safe.
- `STATE.md` remains the project-wide current-work summary. Do not use it as the only storage for multiple Feature records.
- `cac save` and Feature updates do not commit, pull, or push.
- Run `cac sync status` to inspect changes. Only run `cac sync commit`, `pull`, or `push` when the user explicitly asks.
- `cac recover` is read-only and displays local metadata; it does not restore source files.

## Safety

Never perform destructive Git operations to manufacture a checkpoint or handoff. Do not overwrite existing project memory during initialization. Never claim tests passed unless they were run.
