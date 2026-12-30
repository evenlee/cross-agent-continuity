---
name: continuity
description: Preserve and coordinate project work across Claude Code, GitHub Copilot, sessions, and human contributors using Cross-Agent Continuity.
---

# Cross-Agent Continuity

Use the installed `cac` command. Do not invent commands or imply CAC restores source files, synchronizes machines, or provides distributed locks.

## Context model

- **Existing project documentation** is authoritative for durable project context. Reuse `AGENTS.md`, `CLAUDE.md`, `README.md`, architecture docs, package manifests, and relevant configuration. Do not copy their contents into CAC files.
- **`.continuity/PROJECT.md` is optional.** Use it only for durable project facts not adequately documented elsewhere. Do not require it, recreate it, or rewrite it on every save. Update it only when a verified long-lived project goal, architecture, technology choice, or global constraint materially changes. Preserve unrelated user-authored content.
- **`.continuity/STATE.md`** is the concise project-wide current-work view. `cac save` refreshes it from the checkpoint and active Feature records.
- **`.continuity/features/<feature-id>.json`** is the aggregate state of a Feature: goal, owner, status, acceptance criteria, tasks, progress, blockers, decisions, changed files, and handoffs.
- **`.continuity/checkpoints/*.md`** is append-only Session history. Each save creates a new checkpoint.
- Machine-local snapshots under `~/.cross-agent-continuity/` are metadata, not code backups.

Principle: reuse existing context; do not duplicate it. AI understands and drafts context; CAC CLI validates and persists it.

## Resume

1. Run `cac resume`, `cac status`, and `git status --short --branch`.
2. Read `STATE.md`, the latest checkpoint, and only relevant Feature records. Read existing project docs (and optional `PROJECT.md`, if present) only as needed for the task.
3. Run `cac feature list`; inspect relevant records with `cac feature show --id FEATURE_ID`.
4. Verify actual code and Git state. Continuity records are context, not proof that code exists.
5. Do not rescan the repository by default. Follow references and inspect only relevant code/tests.

## Work and Feature maintenance

- Reuse an existing Feature when the work clearly belongs to it. Do not create a Feature for every small task or ordinary checkpoint. Create one only when the user requests feature tracking or the work is a coherent, independently trackable deliverable.
- Keep Feature and Task owners explicit. Do not mark a Feature completed until acceptance criteria are verified.
- Update Feature records as work changes, not only at session end. Use `cac task add|update` for task state and `cac feature update` for aggregate Feature state.
- Valid Feature statuses: `planned`, `active`, `blocked`, `completed`, `cancelled`. Task statuses: `todo`, `in_progress`, `blocked`, `done`.

Useful commands:

```bash
cac feature list
cac feature show --id FEATURE_ID
cac feature create --id FEATURE_ID --title "..." --owner "..." --goal "..." --acceptance "Criterion one\nCriterion two" --next "First action"
cac feature update --id FEATURE_ID --status active --progress "Verified progress" --blocker "None" --decision "Decision and rationale" --files "src/a.js,tests/a.test.js" --next "Next action"
cac task add --feature FEATURE_ID --id TASK_ID --title "..." --owner "..." --files "src/a.js,tests/a.test.js"
cac task update --feature FEATURE_ID --id TASK_ID --status in_progress --next "..."
```

## Save — AI context management

When the user says “save progress”, “checkpoint”, “wrap up”, or asks to end the session, proactively perform this workflow. The user should not have to compose checkpoint fields.

1. Review the current conversation and verified evidence: relevant diffs, `git status --short --branch`, tests actually run, `STATE.md`, and the relevant Feature. Inspect only files needed; do not rescan the repository.
2. Generate concise checkpoint fields:
   - **Summary:** current goal and meaningful progress.
   - **Done:** verifiable completed work, changed paths, and exact test results.
   - **Next:** the most useful concrete next action.
   - **Blocker:** actual blockers/risks, or `None` when none are known.
3. If the work belongs to an existing Feature, update that Feature before saving. Include only verified information. Example:

```bash
cac feature update --id FEATURE_ID --status active --progress "Verified progress" --blocker "None" --files "src/a.js,tests/a.test.js" --next "Next concrete action"
```

Append a `--decision "..."` only for a durable decision. Update relevant task statuses with `cac task update`; do not mark tasks done without verification. Do not create a Feature silently. If no Feature applies, save a normal project checkpoint.
4. Save the checkpoint, associating the Feature when applicable:

```bash
cac save --summary "AI-generated summary" --done "AI-generated completed work" --next "AI-generated next action" --blocker "None or actual blockers" --feature FEATURE_ID
```

Omit `--feature` when no Feature applies. Manual CLI arguments remain supported. `cac save` writes a new historical checkpoint and refreshes `STATE.md`, including active Feature summaries. It does not rewrite Feature records itself; the AI agent updates them using Feature commands first.
5. Update optional `PROJECT.md` only if durable project context materially changed. Prefer the existing canonical docs; do not duplicate. Never change project-wide architecture or technology facts based on speculation.
6. Confirm the save and any Feature updates succeeded. Never claim success if a command failed.

The CLI is model-independent; the active AI agent performs reasoning and drafting. Never store credentials, tokens, private keys, or `.env` values.

## Handoff

Before handing work to another contributor, save a checkpoint and record the handoff:

```bash
cac handoff --feature FEATURE_ID --task TASK_ID --to "Person or Agent" --summary "..." --done "..." --next "..." --blocker "..."
```

This records ownership and Git metadata; it does not transfer files or uncommitted changes. Tell the receiver what must be transferred or synchronized separately.

## Shared-state and safety

- Feature files are per Feature. `STATE.md` is a concise project-wide summary, not a replacement for Feature records.
- Feature updates are serialized on the same filesystem only. Different machines can still create Git conflicts.
- `cac save` and Feature updates do not commit, pull, or push. Only run `cac sync commit|pull|push` when the user explicitly asks.
- `cac recover` is read-only metadata inspection, not source restoration.
- Never overwrite user-authored project docs or perform destructive Git operations to manufacture a checkpoint.
