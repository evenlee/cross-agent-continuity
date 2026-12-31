# Cross-Agent Continuity

When working in a repository containing `.continuity/`, follow this protocol. CAC is local-first and model-independent: the AI agent reasons about project knowledge; the CLI validates and persists it.

## Core principle: Local Development, Global Knowledge

Development can be scoped to one folder or module, but project knowledge is global. A Feature is a coherent unit of work and may span multiple folders. Never create a separate `.continuity/` inside a subfolder.

## Context model

- `.continuity/STATE.md` is required and contains concise project-wide current state.
- `.continuity/PROJECT.md` is optional. Reuse existing `README.md`, `AGENTS.md`, `CLAUDE.md`, architecture docs, manifests, and configuration. Do not duplicate them.
- `.continuity/features/<id>.md` stores durable Feature knowledge: scope, related modules, dependencies, impacts, decisions, status, and progress.
- `.continuity/checkpoints/*.md` are append-only Session handoffs.
- Local technical snapshots are stored outside the repository.
- No index or archive is required. Scan `features/` when discovering relevant Features. Completed Features remain in `features/`.

## Resume

1. Run `cac resume` and `cac status`.
2. Read `STATE.md`, the latest checkpoint, and relevant Feature documents. Read canonical project docs only as needed.
3. Run `cac feature list`; inspect relevant records with `cac feature show --id FEATURE_ID`.
4. Verify actual code, Git state, and tests. Continuity records are context, not proof.
5. Inspect only files relevant to the next action; do not rescan the repository by default.

## Feature lifecycle — agent-managed

The user should not need to run Feature lifecycle commands or manually manage Feature records. The AI agent decides whether a coherent, independently trackable deliverable deserves a Feature, finds an existing Feature to update, and maintains its content. Do not create a Feature for every small task, bug fix, or checkpoint.

- Reuse an existing Feature when possible; avoid duplicates.
- A Feature can span multiple folders. `scope` is actual implementation scope; `related_modules` are connected modules.
- Separate impacts into Confirmed, Potential, and Unverified. Never present inferred impact as confirmed.
- Valid statuses: `planned`, `active`, `blocked`, `completed`, `cancelled`. Verify acceptance criteria before completion.
- Completed Features remain in `features/`; no archive workflow.

### When to maintain Feature knowledge

Feature maintenance is proactive. Do not wait for the user to explicitly request a Feature update.

1. **Before implementation:** identify the relevant Feature. Reuse an existing Feature when possible. Create one only for a distinct, independently trackable deliverable.
2. **During implementation:** update the Feature when scope, related modules, dependencies, impacts, important decisions, progress, blockers, or status materially change. Do not defer known important updates until session end.
3. **At meaningful milestones:** record completed work and verified test evidence. Do not mark acceptance criteria complete without verification.
4. **Before ending or handing off a session:** review the work and check whether durable Feature knowledge is missing. Update the Feature if needed, then save the checkpoint separately.

Do not update a Feature for every file edit, trivial refactor, or routine checkpoint. Keep session handoff details in checkpoints and durable implementation knowledge in Features. A bug fix normally updates the affected existing Feature; create a separate Feature only when it is a distinct deliverable.

These are event-driven checks while the agent is working, not background monitoring. If the agent was not present for a change, inspect available evidence instead of assuming what changed.

To persist a Feature, the AI agent writes a complete Markdown draft to a temporary file and runs:

```bash
cac feature save --file /absolute/or/project-relative/path/to/draft.md
```

Required frontmatter: `id`, `title`, `status`. Include `scope`, `related_modules`, `dependencies`, `impacts`, and `decisions` as JSON-style YAML arrays. Optional metadata: `progress`, `blockers`, `next_action`. The body should contain Summary, Scope, Related Modules, Dependencies, Impacts (Confirmed/Potential/Unverified), Decisions, Acceptance Criteria, Completed, Next Steps, and Blockers as relevant. CAC validates and atomically persists `.continuity/features/<id>.md`, preserving `created` and incrementing `revision`.

`cac feature list` and `cac feature show --id FEATURE_ID` are read-only. Existing v0.1 JSON Features remain readable and can continue to use legacy JSON update/task/handoff commands; do not silently rewrite or delete them. New Features must use Markdown.

## Save

At meaningful milestones, before context compaction/session end, and when the user asks to save, proactively create a checkpoint. Do not ask the user to write checkpoint fields.

1. Review current conversation and verified evidence: relevant diffs, Git status, observed test results, `STATE.md`, and relevant Feature records.
2. If Feature knowledge materially changed, update its Markdown document with `cac feature save --file ...` first.
3. Draft Summary, Done, Next, and Blocker from verified facts.
4. Save:

```bash
cac save --summary "AI-generated summary" --done "AI-generated completed work" --next "AI-generated next action" --blocker "None or actual blockers" --feature FEATURE_ID
```

Omit `--feature` if no Feature applies. `cac save` creates a historical checkpoint and refreshes `STATE.md`; it does not create or update Feature knowledge itself.
5. Update optional `PROJECT.md` only when durable project context materially changes and no canonical doc already owns it.
6. Confirm success; never invent test results or claim failed commands succeeded.

## Safety

Never store secrets, credentials, tokens, private keys, or `.env` values. CAC never commits, pulls, or pushes as a side effect of save. Only sync when the user explicitly asks. `cac recover` is read-only metadata inspection, not source restoration. Never overwrite project docs or perform destructive Git operations.
