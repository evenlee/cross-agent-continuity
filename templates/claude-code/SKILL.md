---
name: cross-agent-continuity
description: Maintain project-wide knowledge and session continuity across AI coding agents using CAC.
---

# Cross-Agent Continuity (CAC)

When working in a repository containing `.continuity/`, follow this protocol. CAC is local-first and model-independent: the AI agent reasons about project knowledge; the CLI validates and persists it.

## Core principle: Local Development, Global Knowledge

Work may be scoped to one folder or module, but project knowledge is global. A Feature is a coherent unit of work and may span multiple folders. Do not create a separate `.continuity/` directory inside a subfolder.

## Context model

- `.continuity/STATE.md` is required and contains the concise project-wide current state.
- `.continuity/PROJECT.md` is optional. Reuse existing `README.md`, `AGENTS.md`, `CLAUDE.md`, architecture docs, and manifests. Create or update `PROJECT.md` only when durable project context is missing from canonical docs.
- `.continuity/features/<id>.md` contains durable Feature knowledge: scope, related modules, dependencies, impacts, decisions, status, and current progress.
- `.continuity/checkpoints/*.md` are append-only session handoffs, not the sole source of Feature knowledge.
- Local technical snapshots live outside the repository.
- There is no required index or archive. Discover Features by scanning `.continuity/features/`; completed Features remain there.

## Resume

1. Run `cac resume` and `cac status`.
2. Read `STATE.md`, the latest checkpoint, and relevant Feature documents. Read only related canonical project docs as needed.
3. Run `cac feature list`, then `cac feature show --id FEATURE_ID` for relevant Features.
4. Verify actual code, Git state, and tests. Continuity records are context, not proof that code exists.
5. Inspect only files relevant to the next action; do not rescan the whole repository by default.

## Feature lifecycle — agent-managed

The user should not have to run Feature lifecycle commands or manually manage Feature records. The AI agent decides when a coherent, independently trackable deliverable deserves a Feature, finds an existing Feature to update, and maintains its content. Do not create a Feature for every small task, bug fix, or ordinary checkpoint.

- Create a Feature when work is independently trackable or the user asks for Feature tracking.
- Reuse an existing Feature when the work belongs to it; avoid duplicates.
- Update the Feature when scope, related modules, dependencies, impacts, decisions, progress, blockers, or status materially change.
- A Feature can span multiple folders. `scope` is the actual implementation scope; `related_modules` records connected modules.
- Separate impacts into **Confirmed**, **Potential**, and **Unverified**. Never present inferred impact as confirmed fact.
- Valid statuses: `planned`, `active`, `blocked`, `completed`, `cancelled`. Do not mark completed until acceptance criteria are verified.
- Completed Features stay in `features/`; do not archive or move them.

### When to maintain Feature knowledge

Feature maintenance is proactive. Do not wait for the user to say "update the Feature".

1. **Before implementation:** identify the relevant Feature. Reuse an existing Feature when possible. Create one only for a distinct, independently trackable deliverable.
2. **During implementation:** update the Feature when scope, related modules, dependencies, impacts, important decisions, progress, blockers, or status materially change. Do not defer known important updates until session end.
3. **At meaningful milestones:** record completed work and verified test evidence. Do not mark acceptance criteria complete without verification.
4. **Before ending or handing off a session:** review the work and check whether durable Feature knowledge is missing. Update the Feature if needed, then save the checkpoint separately.

Do not update a Feature for every file edit, trivial refactor, or routine checkpoint. Keep session handoff details in checkpoints and durable implementation knowledge in Features. A bug fix normally updates the affected existing Feature; create a separate Feature only when it is a distinct deliverable.

These are event-driven checks while the agent is working, not background monitoring. If the agent was not present for a change, inspect available evidence instead of assuming what changed.

### Persisting a Feature

1. Draft the complete Feature Markdown in a temporary file. The frontmatter must contain `id`, `title`, and `status`; arrays use JSON-style YAML values. Include the remaining metadata fields shown below.
2. Run `cac feature save --file /absolute/or/project-relative/path/to/draft.md`. The CLI validates the document and atomically creates or updates `.continuity/features/<id>.md`, preserving the original `created` date and incrementing `revision`.
3. Confirm the CLI reports success. Never claim a Feature was saved if validation or persistence failed.

Example Feature document:

```markdown
---
id: FEAT-001
title: Payment API Refactor
status: active
scope: ["backend/payments/"]
related_modules: ["frontend/checkout/", "backend/orders/"]
dependencies: ["FEAT-002"]
impacts: ["Confirmed: payment response contract changes", "Potential: checkout mapping may need updates", "Unverified: order transition compatibility"]
decisions: ["Keep the existing authentication mechanism"]
progress: "Payment endpoint refactor implemented; tests pending."
blockers: "None"
next_action: "Update checkout response mapping."
---

# Summary
Refactor the payment API while preserving compatibility where required.

## Scope
- `backend/payments/`

## Related Modules
- `frontend/checkout/`
- `backend/orders/`

## Dependencies
- FEAT-002

## Impacts
### Confirmed
- Payment response contract changes.
### Potential
- Checkout mapping may need updates.
### Unverified
- Order transition compatibility.

## Decisions
- Keep the existing authentication mechanism.

## Acceptance Criteria
- [ ] ...

## Completed
- ...

## Next Steps
- Update checkout response mapping.

## Blockers
- None
```

`cac feature list` and `cac feature show --id FEATURE_ID` are read-only discovery commands. Do not use legacy `feature create/update` for new Markdown Features. Existing v0.1 JSON Features remain readable for backward compatibility. They can continue to use the legacy JSON update/task/handoff commands; do not silently rewrite or delete them. New Features must use Markdown.

## Save — AI context management

When the user says “save progress”, “checkpoint”, “wrap up”, or asks to end the session, proactively perform this workflow. The user should not have to compose checkpoint fields.

1. Review the current conversation and verified evidence: relevant diffs, `git status --short --branch`, tests actually run, `STATE.md`, and relevant Feature knowledge. Inspect only files needed.
2. Decide whether Feature knowledge materially changed. If so, create/update the complete Feature Markdown using the workflow above.
3. Generate concise checkpoint fields from verified facts: Summary, Done, Next, Blocker. Include relevant changed paths, decisions, Feature IDs, exact tests, and risks. Never invent facts.
4. Save the checkpoint:

```bash
cac save --summary "AI-generated summary" --done "AI-generated completed work" --next "AI-generated next action" --blocker "None or actual blockers" --feature FEATURE_ID
```

Omit `--feature` when no Feature applies. `cac save` refreshes `STATE.md` from the latest checkpoint and active Feature summaries. It does not reason about or rewrite Feature records.
5. Update optional `PROJECT.md` only when durable project context materially changed and no canonical project doc already owns that information.
6. Confirm all commands succeeded. Never claim success if a command failed.

## Handoff and safety

Before handing work to another contributor, save a checkpoint and record a handoff only for a legacy v0.1 JSON Feature if needed. Feature Markdown is the current v0.2 knowledge format; handoff details can be recorded in its body and checkpoint.

- Never store credentials, tokens, private keys, or `.env` values.
- `cac save` and Feature persistence do not commit, pull, or push.
- Only run `cac sync commit|pull|push` when the user explicitly asks.
- `cac recover` is read-only metadata inspection, not source restoration.
- Never overwrite user-authored project docs or perform destructive Git operations.
