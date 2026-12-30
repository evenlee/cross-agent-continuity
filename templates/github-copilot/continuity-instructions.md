# Cross-Agent Continuity

When working in a repository containing `.continuity/`, follow this protocol. Use only CAC commands that exist; do not imply CAC restores source files, synchronizes machines, or provides distributed locks.

## Context model

- Reuse existing `AGENTS.md`, `CLAUDE.md`, `README.md`, architecture docs, manifests, and configuration as the canonical durable project context. Do not duplicate them into CAC.
- `.continuity/PROJECT.md` is optional. Use it only for durable project facts missing from canonical docs. Update it only when verified project goals, architecture, technology choices, or global constraints materially change. Never rewrite it on every save.
- `.continuity/STATE.md` is the concise project-wide current-work summary. `cac save` refreshes it, including active Feature summaries.
- `.continuity/features/<id>.json` is the aggregate Feature record: ownership, acceptance criteria, tasks, progress, blockers, decisions, changed files, and handoffs.
- `.continuity/checkpoints/*.md` contains append-only historical Session checkpoints.
- Machine-local snapshots are metadata, not source backups.

Principle: AI understands and drafts context; CAC CLI validates and persists it. Reuse existing context; do not duplicate it.

## Resume

1. Run `cac resume`, `cac status`, and `git status --short --branch`.
2. Read `STATE.md`, the latest checkpoint, and relevant Feature records. Read canonical project docs and optional `PROJECT.md` only as needed.
3. Run `cac feature list`; inspect relevant records with `cac feature show --id FEATURE_ID`.
4. Verify actual code, Git state, and tests. Continuity records are context, not proof that code exists.
5. Inspect only files relevant to the next action; do not rescan the whole repository by default.

## Work and Feature maintenance

Reuse an existing Feature when work belongs to it. Do not create a Feature for every small task or checkpoint. Create one only when the user requests tracking or the work is a coherent independently trackable deliverable. Update task records with `cac task add|update` and Feature aggregate state with `cac feature update`.

```bash
cac feature list
cac feature show --id FEATURE_ID
cac feature create --id FEATURE_ID --title "..." --owner "..." --goal "..." --acceptance "Criterion one\nCriterion two" --next "First action"
cac feature update --id FEATURE_ID --status active --progress "Verified progress" --blocker "None" --decision "Decision and rationale" --files "src/a.js,tests/a.test.js" --next "Next action"
cac task add --feature FEATURE_ID --id TASK_ID --title "..." --owner "..." --files "src/a.js,tests/a.test.js"
cac task update --feature FEATURE_ID --id TASK_ID --status in_progress --next "..."
```

Feature statuses: `planned`, `active`, `blocked`, `completed`, `cancelled`. Task statuses: `todo`, `in_progress`, `blocked`, `done`. Do not mark work complete until acceptance criteria are verified.

## Save — AI context management

At meaningful milestones, before context compaction/session end, and when the user asks to save, proactively create a checkpoint. Do not ask the user to write checkpoint fields.

1. Review current conversation and verified evidence: relevant diffs, `git status --short --branch`, observed test results, `STATE.md`, and relevant Feature records. Do not rescan the repository.
2. Draft **Summary**, **Done**, **Next**, and **Blocker** from verified facts. Include relevant changed files, decisions, task/Feature IDs, exact tests, and risks. Never invent facts.
3. If the work belongs to an existing Feature, update it before saving. For example:

```bash
cac feature update --id FEATURE_ID --status active --progress "Verified progress" --blocker "None" --files "src/a.js,tests/a.test.js" --next "Next concrete action"
```

Use `--decision "..."` only for durable decisions. Update task statuses with `cac task update` only when verified. Do not create a Feature silently. If no Feature applies, save a normal checkpoint.
4. Save with AI-generated fields and optional Feature association:

```bash
cac save --summary "AI-generated summary" --done "AI-generated completed work" --next "AI-generated next action" --blocker "None or actual blockers" --feature FEATURE_ID
```

Omit `--feature` if no Feature applies. The CLI creates a new historical checkpoint and refreshes `STATE.md`; it does not reason about or update Feature records itself. Manual CLI arguments remain supported.
5. Update optional `PROJECT.md` only when durable project context materially changes and no canonical project doc already owns that information. Preserve existing user-authored content.
6. Confirm commands succeeded. Never claim a save or update succeeded if it failed.

The active AI agent performs reasoning; CAC CLI remains model-independent. Never store secrets, credentials, tokens, private keys, or `.env` values.

## Handoff and safety

Save a checkpoint, then record a handoff when transferring a tracked task:

```bash
cac handoff --feature FEATURE_ID --task TASK_ID --to "Person or Agent" --summary "..." --done "..." --next "..." --blocker "..."
```

A handoff records ownership and Git metadata; it does not transfer files or uncommitted changes. Feature locks are local to one filesystem. `cac save` and Feature commands never commit/pull/push. Only sync when the user explicitly asks. `cac recover` is read-only. Never overwrite project docs or perform destructive Git operations.
