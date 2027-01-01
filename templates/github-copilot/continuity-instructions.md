# Cross-Agent Continuity (CAC)

When working in a repository containing `.continuity/`, follow this protocol. CAC is local-first and model-independent: the AI agent reasons about project knowledge; the CLI validates and persists it.

## Core principle: Feature is the unit of continuity

A Feature is the unit of cohesive capability and durable knowledge; Sessions preserve development progress and handoff context. A Feature may span multiple folders. Never create a separate `.continuity/` directory inside a subfolder.

## Context model

- `.continuity/PROJECT.md` is optional. Reuse canonical project documentation; do not create it unless durable context is missing.
- `.continuity/features/INDEX.md` is a lightweight global discovery catalog containing IDs, filenames, scope, keywords, status, and relationships—not full knowledge.
- `.continuity/features/<id>.md` contains durable Feature Knowledge and a concise Development History of completed independent tasks.
- `.continuity/sessions/*.md` are append-only records of individual AI development conversations. They are historical references, not authoritative current state.
- Technical snapshots are stored outside the repository.
- There is no global `STATE.md`, no `stream/` directory, and no migration workflow.

## Initialization modes

Initialization is lightweight by default. Do not scan the entire repository or pre-create Feature records just because CAC is being initialized.

### Default: lightweight initialization

When the user asks to initialize CAC without requesting a global scan:

1. Run `cac init` to create the required `.continuity/` structure (`features/INDEX.md` and `sessions/`).
2. Do not perform a repository-wide source-code scan, inventory every module, or create placeholder Features.
3. Do not create Feature records until an actual development task provides a concrete Feature to track.
4. Keep `PROJECT.md` optional; do not create it unless requested or genuinely needed for durable project context.
5. Confirm initialization and explain that Feature Knowledge will be created and maintained as development work begins.

When a new Feature is requested after lightweight initialization, inspect only task-relevant documentation and code areas, check the existing Feature Index, then create or reuse the appropriate Feature. Expand into related modules only when implementation evidence requires it.

### Optional: global project discovery

Perform a global scan only when the user explicitly requests it (for example, "initialize CAC and perform a global project discovery"). Keep the scan shallow and bounded:

- Map top-level directories, modules, and major components.
- Review canonical project documentation and existing architecture descriptions.
- Identify major dependencies and important entry points where readily apparent.
- Identify only Features clearly supported by documentation or code evidence; do not equate every module or folder with a Feature.
- Create concise initial Feature records only for coherent, clearly evidenced Features. Mark uncertain details as Unknown / Not specified.
- Do not deeply inspect every source file or load all implementation details. Detailed Feature Knowledge is developed on demand during actual work.

Global discovery is an overview, not an exhaustive code audit. Do not create speculative Features or invent historical decisions, owners, progress, blockers, or next steps. If old v0.2 `STATE.md` or `checkpoints/` files exist, do not migrate or rely on them, and do not delete user data.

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

## Feature Knowledge and Development History

A Feature file stores durable knowledge and a concise history of completed independent development tasks. It is not a live progress tracker.

Keep the existing frontmatter fields `id`, `title`, `status`, `created`, `updated`, `revision`, `scope`, `related_modules`, `related_features`, `keywords`, `dependencies`, `impacts`, and `decisions`. The `status` field describes the Feature lifecycle (`planned`, `active`, `blocked`, `completed`, or `cancelled`); it is not a place to store session progress, next steps, or blockers.

Recommended body structure:

```markdown
# Feature: Payment Processing

## Overview

## Knowledge
### Business Rules
### Architecture and Implementation
### Dependencies and Integrations
### Technical Decisions
### Constraints and Known Limitations

## Development History
- 2026-12-31 | ABC-123 | Implemented refund processing with provider validation.
- 2027-01-02 | Added support for partial refunds.
```

Do not create a `Development State` section. Do not maintain current objective, in-progress work, completed-this-session, next actions, or temporary blockers in the Feature. Session records own development progress and handoff context.

### Feature boundaries and JIRA

- A Feature represents a cohesive capability, not a collection of JIRA tickets.
- JIRA is optional. Small projects and user-described tasks work normally without JIRA.
- A JIRA ticket does not automatically create a Feature. Reuse an existing Feature when the work belongs to it; create a new Feature only for a distinct, independently trackable capability or deliverable.
- Generate a stable lowercase Feature slug from the capability's meaning. Do not automatically use a ticket key as the Feature ID.
- A Feature may have multiple completed development tasks over time. Do not add a `jira_tickets` frontmatter field; the optional ticket key belongs in the corresponding Development History entry and Session filename.

### Development History rules

- Development History is a compact index of completed independent development tasks, not a daily log, commit log, or Session list.
- Do not create or update a history entry while a task is still in progress, even if it spans multiple days or Sessions.
- When an independent task is confirmed complete, add one concise entry using its completion date and final outcome.
- With JIRA, use `- YYYY-MM-DD | ABC-123 | One-sentence summary.`
- Without JIRA, use `- YYYY-MM-DD | One-sentence summary.` Do not add placeholders for missing JIRA.
- If the same task/ticket already has an entry, update that entry rather than adding a duplicate. Do not create one entry per Session.
- A Feature can remain active after an individual task is complete. Completing a task does not automatically mark the whole Feature completed.
- Update durable Feature Knowledge when a verified, lasting rule, architecture detail, dependency, impact, or technical decision changes. Do not put temporary progress in Knowledge.
- Do not claim tests passed unless they were actually run. The history summary should reflect verified results and the final delivered change.

`cac feature save --file <draft.md>` persists the complete Feature document, preserves its original `created` timestamp, increments `revision`, and regenerates the managed Feature Index.

Update durable Feature Knowledge when implementation confirms a lasting change to business rules, architecture, dependencies, impacts, constraints, or technical decisions. Do not record temporary progress there. Before implementation, identify and reuse the appropriate existing Feature; do not create one merely because a JIRA ticket exists.

## Session records and save workflow

A Session is an append-only record of one AI development conversation. It stores the work summary, verified completed work, next steps, blockers, and a local technical snapshot. The Feature is not the current progress tracker.

Save a Session when the user asks, at a meaningful handoff/milestone, before context compaction, or before ending a conversation. The agent should generate the fields from verified context; users should not have to compose them.

JIRA is optional and appears only in the Session filename, never in Session body or metadata. Use:

- With JIRA: `<UTC-YYYYMMDDTHHmmssZ>-<feature-slug>-<JIRA-TICKET>-<random-id>.md`
- Without JIRA: `<UTC-YYYYMMDDTHHmmssZ>-<feature-slug>-<random-id>.md`

Example: `20261231T194530Z-payment-ABC-123-a3f91c2b.md`.

CLI example:

```bash
cac session save --feature payment --jira ABC-123 --summary "Implemented refund processing" --done "Added refund endpoint and verified unit tests" --next "None" --blocker "None"
```

Omit `--jira` when there is no ticket. The JIRA key is used for filename identification only and must not appear in Session content or metadata. Timestamp precision is one second and the random suffix prevents filename collisions.

### `/continuity save` behavior

When the user invokes `/continuity save`:

1. Save the current Session using the selected Feature and optional JIRA key in the filename.
2. Determine whether the independent development task is actually complete.
3. If incomplete or uncertain, do not add or change Development History; save only the Session.
4. If complete, verify the final outcome from the conversation, relevant code/diff, and tests actually run, then add or update exactly one Development History entry with the completion date, optional JIRA key, and concise final summary.
5. Update durable Feature Knowledge only if lasting knowledge changed. Do not create or update a Development State section.
6. Do not close or end the current Session. Saving a Session and updating Feature History are separate actions.

The agent should also proactively update Development History when it has clear evidence that an independent task has completed, without waiting for the Session to end. It must not infer completion merely because a coding step or one Session ended. If the user explicitly confirms completion, still avoid claiming unverified tests passed.

## Multi-developer collaboration

Different Features have independent files and can be merged independently. The Index changes only when Feature metadata changes. Multiple developers working on the same Feature may update the same Feature document and resolve normal Git conflicts. Session files are uniquely named append-only records. Do not introduce per-developer streams or global project state.

## Safety

Continuity records are context, not proof; verify actual code and tests. CAC never commits, pulls, or pushes as a side effect of save. Only sync when explicitly requested. `cac recover` is read-only metadata inspection. Never overwrite user-authored docs or perform destructive Git operations.
