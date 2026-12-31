# Cross-Agent Continuity (CAC)

When working in a repository containing `.continuity/`, follow this protocol. CAC is local-first and model-independent: the AI agent reasons about project knowledge; the CLI validates and persists it.

## Core principle: Feature is the unit of continuity

A Feature is the unit of development, durable knowledge, current development state, and resumption. A Feature may span multiple folders. Never create a separate `.continuity/` directory inside a subfolder.

## Context model

- `.continuity/PROJECT.md` is optional. Reuse canonical project documentation; do not create it unless durable context is missing.
- `.continuity/features/INDEX.md` is a lightweight global discovery catalog containing IDs, filenames, scope, keywords, status, and relationships—not full knowledge.
- `.continuity/features/<id>.md` contains both durable Feature Knowledge and the Feature's current Development State.
- `.continuity/sessions/*.md` are append-only records of individual AI development conversations. They are historical references, not authoritative current state.
- Technical snapshots are stored outside the repository.
- There is no global `STATE.md`, no `stream/` directory, and no migration workflow.

## Initial Feature setup

When `.continuity/features/INDEX.md` has no Feature entries, this is a first-time knowledge setup, not a migration. Inspect canonical project documentation and the codebase to identify the major, coherent Features that actually exist. Create concise Feature documents and let `cac feature save` build the Index. Record only verified architecture, behavior, dependencies, and decisions. Do not invent historical work, owners, blockers, or next steps; mark uncertain details explicitly. Do not create a Feature for every folder or class. If old v0.2 `STATE.md` or `checkpoints/` files exist, do not migrate or rely on them; CAC 0.3.0 intentionally starts with the Feature-first model.

## Feature Knowledge Discovery

Before starting or resuming a task:

1. Understand the task, business concepts, requested behavior, and likely code areas.
2. Read `features/INDEX.md` only. Do not load every Feature document.
3. Match the task against titles, scope, keywords, related modules, dependencies, status, and code paths.
4. Load only directly relevant Feature documents. Follow relationships only when required; do not recursively load the whole graph.
5. If no Feature matches, proceed without unrelated knowledge. Create a Feature only for a coherent, independently trackable deliverable.
6. Load additional Feature knowledge on demand when implementation reveals a dependency or impact.
7. Completed Features remain discoverable and can be affected by future work.

`cac resume` displays the Index and latest Session reference without loading all Feature documents. Use `cac resume --feature FEATURE_ID` to load one selected Feature and its latest Session.

## Feature identity and JIRA ticket handling

- The Feature ID is a stable slug and the Feature filename is `.continuity/features/<id>.md`.
- The AI agent generates the slug automatically; users do not need to provide one.
- If the user provides a clear JIRA issue key (for example `ABC-123`), use its lowercase form (`abc-123`) as the Feature ID when that issue represents a coherent, independently trackable Feature and no existing Feature already owns the work.
- Do not assume any JIRA project key or prefix. Recognize the actual key supplied by the user.
- If multiple JIRA issues belong to one Feature, use one primary issue key as the Feature ID and record all known keys in `jira_tickets`. Do not create one Feature per ticket automatically.
- If a JIRA issue is a subtask, bug, or follow-up within an existing Feature, reuse that Feature ID and add the issue key to `jira_tickets`.
- Before creating a Feature, inspect the Index and reuse an existing Feature when the task belongs to it. A changed title must not change an established Feature ID.
- Without a suitable JIRA key, generate a concise lowercase kebab-case slug from the Feature's meaning (for example `payment-refund`). Resolve collisions by checking existing Feature IDs and choosing a distinct stable slug.

## Feature Knowledge and Development State

Each Feature file combines long-lived knowledge and current development state. Recommended frontmatter:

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

Recommended body sections: Overview; Knowledge (Business Rules, Architecture, Dependencies, Decisions, Constraints); Development State (Current Objective, Completed, Next Steps, Blockers, Acceptance Criteria).

Knowledge is durable. Development State is current and should be rewritten as work progresses, not appended indefinitely. On completion, clear stale next steps and blockers while retaining useful knowledge and verified acceptance criteria. Valid statuses: `planned`, `active`, `blocked`, `completed`, `cancelled`.

The AI agent maintains Feature records and the Index. Reuse existing Features; avoid duplicates. Keep impacts separated into Confirmed, Potential, and Unverified. `cac feature save` validates and atomically persists a Markdown Feature, preserves `created`, increments `revision`, and regenerates the managed Index section.

### Proactive maintenance triggers

Feature maintenance is proactive. Do not wait for the user to explicitly request a Feature update.

1. **Before implementation:** identify the relevant Feature and reuse it when possible. Create a Feature only for a distinct, independently trackable deliverable.
2. **During implementation:** update the Feature when scope, related modules, dependencies, impacts, important decisions, progress, blockers, or status materially change. Do not defer known important updates until session end.
3. **At meaningful milestones:** record completed work and verified test evidence. Do not mark acceptance criteria complete without verification.
4. **Before ending or handing off a session:** review the work and check whether durable Feature knowledge or the current Development State is missing or stale. Update and persist the Feature first; save the Session separately afterward.

Avoid updating a Feature for every file edit, trivial refactor, or routine Session save. Keep session-specific handoff details in Session records and durable implementation knowledge plus current state in the Feature. A bug fix normally updates the affected existing Feature; create a separate Feature only when it is a distinct, independently trackable deliverable.

These are event-driven checks while the agent is working, not background monitoring. If the agent was not present for a change, inspect available evidence such as diffs, tests, and Git history instead of assuming what changed. Record uncertainty rather than inventing progress or decisions.

```bash
cac feature save --file /absolute/or/project-relative/path/to/draft.md
```

## Session save workflow

When the user asks to save, at meaningful milestones, or before ending/compacting a session:

1. Verify progress from the conversation, relevant diffs, Git status, and tests actually run.
2. Update the relevant Feature's Development State first, then persist it with `cac feature save`.
3. Generate Summary, Completed, Next Steps, and Blockers from verified facts.
4. Save a separate conversation record:

```bash
cac session save --feature FEATURE_ID --summary "AI-generated summary" --done "Verified completed work" --next "Next action" --blocker "None or actual blocker"
```

The user should not have to compose these fields. `cac session save` writes an append-only Markdown Session in `.continuity/sessions/` plus a local technical metadata snapshot. The filename is `<UTC-YYYYMMDDTHHmmssZ>-<feature-slug>-<random-id>.md`; timestamp precision is one second and the random suffix prevents same-second collisions. It does not update Feature Knowledge itself. Never invent results or store secrets.

## Multi-developer collaboration

Different Features have independent files and can be merged independently. The Index changes only when Feature metadata changes. Multiple developers working on the same Feature share its Development State and resolve normal Git conflicts. Sessions are uniquely named append-only files. Do not introduce per-developer streams or global project state.

## Safety

Continuity records are context, not proof; verify actual code and tests. CAC never commits, pulls, or pushes as a side effect of save. Only sync when explicitly requested. `cac recover` is read-only metadata inspection. Never overwrite user-authored docs or perform destructive Git operations.
