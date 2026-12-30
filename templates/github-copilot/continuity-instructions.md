# Cross-Agent Continuity

When working in a repository containing `.continuity/`, follow this protocol. Use only CAC commands that exist; do not imply that CAC restores code, synchronizes machines, or provides distributed locks.

## Shared context model

- `.continuity/PROJECT.md`: durable project architecture, constraints, conventions, and decisions.
- `.continuity/features/<feature-id>.json`: current aggregate Feature state, owner, acceptance criteria, task assignments/statuses, next action, and handoff history.
- `.continuity/checkpoints/*.md`: historical contributor checkpoints.
- `~/.cross-agent-continuity/`: machine-local technical metadata, not a code backup.

Feature State is the current aggregate view; a checkpoint is a historical record. Do not treat the latest checkpoint as the complete state of a multi-contributor Feature.

## Resume

1. Run `cac resume`, `cac status`, and `git status --short --branch`.
2. Read PROJECT.md, STATE.md, the latest checkpoint, and relevant Feature files.
3. Run `cac feature list`, then `cac feature show --id FEATURE_ID` for the relevant Feature.
4. Verify actual code and Git history. Continuity records are context, not proof that code exists.
5. Identify Feature Owner, assigned Task Owner, acceptance criteria, dependencies, changed files, and next action. Inspect only relevant files; do not rescan the repository by default.

## Work

- Confirm the Feature goal and acceptance criteria.
- Keep one Feature Owner accountable for integration; assign each independently changing task one Task Owner.
- Agree on task IDs and file ownership before parallel work. Avoid simultaneous edits to the same files. CAC does not provide distributed locks or automatic conflict resolution.
- Use `cac task add|update` to maintain task records. Task statuses: `todo`, `in_progress`, `blocked`, `done`.
- Use `cac feature update` for Feature status: `planned`, `active`, `blocked`, `completed`, `cancelled`.
- Run relevant tests and record exact results. Do not mark work complete until acceptance criteria are verified.

Examples:

```bash
cac feature create --id FEATURE_ID --title "..." --owner "..." --goal "..." --acceptance "Criterion one
Criterion two" --next "First action"
cac feature update --id FEATURE_ID --status active --next "..."
cac task add --feature FEATURE_ID --id TASK_ID --title "..." --owner "..." --files "src/a.js,tests/a.test.js"
cac task update --feature FEATURE_ID --id TASK_ID --status in_progress --next "..."
```

## Checkpoint

At milestones, before context compaction/session end, and before handoff, proactively generate a checkpoint from the current conversation and verified project state. Users should not need to write checkpoint fields themselves.

1. Review the current conversation, `git status --short --branch`, relevant diffs, recent commits, observed test results, `.continuity/STATE.md`, and relevant Feature records. Do not rescan the whole repository.
2. Generate concise **Summary**, **Done**, **Next**, and **Blocker** fields. Include contributor/agent, Feature and Task IDs, changed files, exact test outcomes, decisions, dependencies, and risks when applicable. Never invent missing IDs, results, or facts; use `None` for blockers only when none are known.
3. Run the CLI with the generated values:

```bash
cac save --summary "AI-generated summary" --done "AI-generated completed work" --next "AI-generated next action" --blocker "None or actual blockers"
```

When the user asks to save progress, create a checkpoint, wrap up, or end the session, perform this workflow without asking them to compose the fields. Explicit user-provided wording takes precedence. The active AI agent summarizes; CAC CLI only persists the supplied content and does not call an AI model. Manual CLI arguments remain supported. Confirm the save succeeded. `cac save` stores Markdown context plus local Git metadata; it does not capture full source files or conversation history. Never include secrets, tokens, private keys, or `.env` values.

## Handoff

Save a checkpoint, then run:

```bash
cac handoff --feature FEATURE_ID --task TASK_ID --to "Person or Agent" --summary "..." --done "..." --next "..." --blocker "..."
```

This records the handoff, changes the task owner to the target, and records current Git metadata. It does not transfer files, uncommitted changes, or synchronize Git. Tell the receiver whether changes are committed or need separate transfer. The receiver must resume and independently verify code, Git state, tests, and acceptance criteria.

## Shared-state and safety

- Feature files are separate per Feature. Keep STATE.md as a project-wide summary, not the sole store for multiple Features.
- CAC serializes same-Feature updates only on the same filesystem. A lock error means verify no CAC process is active before manual cleanup. Different machines can still create Git conflicts.
- `cac save` and Feature commands never commit/pull/push. Run `cac sync status`; sync only when the user explicitly asks.
- `cac recover` is read-only metadata inspection, not source restoration.
- Never use destructive Git operations to fake recovery. Never overwrite existing project memory. Do not claim tests passed unless actually run.
