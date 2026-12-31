---
name: continuity
description: Maintain feature-based project knowledge and session continuity across AI coding agents using CAC.
---

# Cross-Agent Continuity (CAC)

When working in a repository containing `.continuity/`, follow this protocol. CAC is local-first and model-independent: the AI agent reasons about project knowledge; the CLI validates and persists it.

## Core principle: Feature is the unit of continuity

A Feature is the unit of development, durable knowledge, current development state, and resumption. Development may be scoped to folders or modules, while a Feature can span multiple folders. Never create a separate `.continuity/` directory inside a subfolder.

## Context model

- `.continuity/PROJECT.md` is optional. Reuse canonical project docs such as README, AGENTS.md, CLAUDE.md, and architecture docs. Do not create PROJECT.md unless durable project context is missing.
- `.continuity/features/INDEX.md` is a lightweight global discovery catalog. It contains Feature IDs, filenames, scope, keywords, status, and relationships—not full Feature knowledge or session history.
- `.continuity/features/<id>.md` is the source of truth for one Feature. It contains durable Feature Knowledge and that Feature's current Development State together.
- `.continuity/sessions/*.md` are append-only records of individual AI development conversations. They are historical references, not the authoritative current state.
- Technical snapshots live outside the repository under the CAC user directory.
- There is no global `STATE.md`, no `stream/` directory, and no migration workflow.

## Initialization modes

Initialization is lightweight by default. Do not scan the entire repository or pre-create Feature records just because CAC is being initialized.

### Default: lightweight initialization

When the user says to initialize CAC without requesting a global scan:

1. Run `cac init` to create the required `.continuity/` structure (`features/INDEX.md` and `sessions/`).
2. Do not perform a repository-wide source-code scan, inventory every module, or create placeholder Features.
3. Do not create Feature records until an actual development task provides a concrete Feature to track.
4. Do not create optional `PROJECT.md` unless the user requests it or durable project context is genuinely missing and useful.
5. Confirm initialization and explain that Feature Knowledge will be created and maintained as development work begins.

When the user starts a new Feature after lightweight initialization, inspect only the task-relevant documentation and code areas, check the existing Feature Index, then create or reuse the appropriate Feature and maintain its knowledge as work proceeds. Expand into related modules only when implementation evidence requires it.

### Optional: global project discovery

Perform a global scan only when the user explicitly requests it (for example, "initialize CAC and perform a global project discovery"). Keep this scan shallow and bounded:

- Map top-level directories, modules, and major components.
- Review canonical project documentation and existing architecture descriptions.
- Identify major dependencies and important entry points where readily apparent.
- Identify only Features clearly supported by documentation or code evidence; do not equate every module or folder with a Feature.
- Create concise initial Feature records only for coherent, clearly evidenced Features. Leave uncertain details as Unknown / Not specified.
- Do not deeply inspect every source file or load all implementation details. Detailed Feature Knowledge is developed on demand during actual work.

Global discovery is an overview, not an exhaustive code audit. It must not create speculative Features or invent historical decisions, owners, progress, blockers, or next steps.

If old v0.2 `STATE.md` or `checkpoints/` files exist, do not migrate or rely on them; CAC 0.3.0 intentionally starts with the Feature-first model. Do not delete user data.

## Feature Knowledge Discovery

Before starting or resuming development:

1. Understand the task and identify its business concepts, requested behavior, and likely code areas.
2. Read `features/INDEX.md` only. Do not load every Feature document.
3. Match the task against Feature titles, scope, keywords, related modules, dependencies, and status. Use code paths and existing task context as additional signals.
4. Load only the most relevant Feature document(s). Start with direct matches; follow related Feature links only when the task or implementation requires them. Do not recursively load the entire relationship graph.
5. If no Feature matches, continue without loading unrelated Feature Knowledge. Create a Feature only when the work is a coherent, independently trackable deliverable.
6. If a relevant dependency or impact is discovered during development, load that Feature on demand and update relationship metadata when confirmed.
7. A completed Feature remains discoverable and may be relevant to future changes. `completed` does not mean obsolete.

`cac resume` displays the optional project context, Feature Index, and latest Session reference; it does not load all Features. To resume a known Feature, use `cac resume --feature FEATURE_ID`, then verify the actual code, Git state, and tests.

## Feature document structure

Each Feature document combines long-lived knowledge with its current Development State. Use a small frontmatter block with required `id`, `title`, and `status`; arrays use JSON-style YAML values.

Recommended frontmatter:

```yaml
---
id: payment
title: Payment Processing
status: active
scope: ["src/payments/"]
related_modules: ["src/orders/"]
related_features: ["order-management"]
keywords: ["payment", "refund", "transaction", "Shift4"]
dependencies: ["order-management"]
impacts: ["Confirmed: refund response updates payment state"]
decisions: ["Use the existing provider abstraction"]
---
```

Recommended body sections:

```markdown
# Payment Processing

## Overview
What this Feature owns and why it exists.

## Knowledge
### Business Rules
### Architecture and Implementation
### Dependencies and Integrations
### Technical Decisions
### Constraints and Known Limitations

## Development State
### Current Objective
### Completed
### Next Steps
### Blockers
### Acceptance Criteria
```

Knowledge is durable and should be retained. Development State is current and should be rewritten as work progresses; do not append every session's progress indefinitely. When a Feature is completed, clear stale next steps and blockers while preserving useful knowledge and verified completion criteria. Reopen it if later work changes it.

## Feature identity and JIRA ticket handling

- The Feature ID is a stable slug and the Feature filename is `.continuity/features/<id>.md`.
- The AI agent generates the slug automatically; users do not need to provide one.
- If the user provides a clear JIRA issue key (for example `ABC-123`), use its lowercase form (`abc-123`) as the Feature ID when that issue represents a coherent, independently trackable Feature and no existing Feature already owns the work.
- Do not assume any JIRA project key or prefix. Recognize the actual key supplied by the user.
- If multiple JIRA issues belong to one Feature, use one primary issue key as the Feature ID and record all known keys in `jira_tickets`. Do not create one Feature per ticket automatically.
- If a JIRA issue is a subtask, bug, or follow-up within an existing Feature, reuse that Feature ID and add the issue key to `jira_tickets`.
- Before creating a Feature, inspect the Index and reuse an existing Feature when the task belongs to it. A changed title must not change an established Feature ID.
- Without a suitable JIRA key, generate a concise lowercase kebab-case slug from the Feature's meaning (for example `payment-refund`). Resolve collisions by checking existing Feature IDs and choosing a distinct stable slug.

## Maintaining Feature Knowledge

The agent owns Feature knowledge maintenance; users should not have to maintain the Index manually.

- Reuse and update an existing Feature when work belongs to it; avoid duplicates.
- Create a Feature only for a coherent, independently trackable deliverable.
- Update the Development State when the objective, completed work, next steps, blockers, or status materially changes.
- Update scope, keywords, related modules, dependencies, impacts, and decisions when the durable understanding changes.
- Keep the Index concise and aligned with Feature metadata. `cac feature save` regenerates the managed Index section automatically.
- Distinguish Confirmed, Potential, and Unverified impacts. Never present inferred impact as confirmed.
- Valid statuses: `planned`, `active`, `blocked`, `completed`, `cancelled`. Verify acceptance criteria before marking completed.

### Proactive maintenance triggers

Feature maintenance is proactive. Do not wait for the user to explicitly request a Feature update.

1. **Before implementation:** identify the relevant Feature and reuse it when possible. Create a Feature only for a distinct, independently trackable deliverable.
2. **During implementation:** update the Feature when scope, related modules, dependencies, impacts, important decisions, progress, blockers, or status materially change. Do not defer known important updates until session end.
3. **At meaningful milestones:** record completed work and verified test evidence. Do not mark acceptance criteria complete without verification.
4. **Before ending or handing off a session:** review the work and check whether durable Feature knowledge or the current Development State is missing or stale. Update and persist the Feature first; save the Session separately afterward.

Avoid updating a Feature for every file edit, trivial refactor, or routine Session save. Keep session-specific handoff details in Session records and durable implementation knowledge plus current state in the Feature. A bug fix normally updates the affected existing Feature; create a separate Feature only when it is a distinct, independently trackable deliverable.

These are event-driven checks while the agent is working, not background monitoring. If the agent was not present for a change, inspect available evidence such as diffs, tests, and Git history instead of assuming what changed. Record uncertainty rather than inventing progress or decisions.

To persist a Feature, draft the complete Markdown document in a temporary file and run:

```bash
cac feature save --file /absolute/or/project-relative/path/to/draft.md
```

The CLI validates the document, atomically persists `.continuity/features/<id>.md`, preserves the original creation date, increments the revision, and updates `features/INDEX.md`. Confirm success before claiming it was saved.

## Session records

A Session is one AI development conversation, not the Feature's current state. At meaningful milestones, before context compaction/session end, or when the user asks to save:

1. Verify the current work from the conversation, relevant diffs, Git status, and tests actually run.
2. Update the relevant Feature document's Development State first using `cac feature save`.
3. Create a concise session summary with Summary, Completed, Next Steps, and Blockers. Include the Feature ID.
4. Save the session:

```bash
cac session save --feature FEATURE_ID --summary "AI-generated summary" --done "Verified completed work" --next "Next action" --blocker "None or actual blocker"
```

`cac session save` creates an append-only record in `.continuity/sessions/` and a local technical metadata snapshot. The filename is `<UTC-YYYYMMDDTHHmmssZ>-<feature-slug>-<random-id>.md`; timestamp precision is one second and the random suffix prevents same-second collisions. It does not update Feature Knowledge; the agent must save the Feature first. Do not save secrets, credentials, tokens, private keys, or `.env` values.

## Multi-developer collaboration

- Different developers working on different Features update different Feature files; Git can merge these independently.
- The Feature Index is generated from Feature metadata and should change only when a Feature is created or its discovery metadata changes.
- If multiple developers work on the same Feature, its Development State is shared. Resolve ordinary Git conflicts; do not introduce per-developer streams or duplicate global state.
- Session records are append-only and named uniquely, so different sessions normally add separate files.
- CAC never commits, pulls, or pushes as a side effect of save. Only run `cac sync` when explicitly requested.

## Safety and verification

Continuity records are context, not proof that code exists. Verify implementation, tests, and Git state. Never overwrite user-authored project docs or perform destructive Git operations. `cac recover` is read-only metadata inspection and does not restore source files.
