# Cross-Agent Continuity (CAC)

Cross-Agent Continuity (CAC) is a local-first, model-independent continuity layer for AI coding agents. It preserves durable Feature knowledge and development history across conversations, agents, and developers.

## Design principles

- **Feature is the unit of continuity:** one Feature owns durable knowledge and a concise history of completed independent development tasks; Sessions preserve in-progress work.
- **Discover globally, load selectively:** read a lightweight Feature Index, then load only relevant Feature documents.
- **Sessions are conversation history:** each AI development conversation can create an append-only Session record; Feature Knowledge and completed Development History remain authoritative.
- **AI reasons, CLI persists:** agents maintain knowledge; CAC validates and safely writes Markdown.
- **Git-native collaboration:** different Feature files can be developed and merged independently.
- **No global project state:** no required `STATE.md`, no stream directory, and no migration workflow.
- **No implicit Git operations:** CAC never commits, pulls, or pushes during save.

## Requirements

- Node.js 20 or newer
- Git (optional, recommended)

## Quick start

```bash
# From the downloaded or cloned CAC source directory
npm install
npm link
cac install

# Then initialize a project
cd /path/to/your/project
cac init
```

`cac init` creates the required Feature-first structure, including `features/INDEX.md`, `sessions/`, and `config.json`; `PROJECT.md` is optional and is not created by default. Agent initialization is lightweight by default: it does not scan the whole repository or pre-create Features. Feature Knowledge is created on demand when real development work begins. Users may explicitly request a shallow global project discovery to map major modules and identify clearly evidenced Features; this is not an exhaustive source-code audit. If old v0.2 `STATE.md` or `checkpoints/` files are detected, CAC warns but does not migrate or delete them. For a clean start, remove the old `.continuity/` directory and run `cac init`.

## Commands

```text
cac install [--agent all|claude-code,github-copilot] [--scope user]
cac init [--project-doc]
cac feature list
cac feature show --id FEATURE_ID
cac feature save --file /path/to/feature-draft.md
cac resume [--feature FEATURE_ID]
cac session save --feature FEATURE_ID --summary "..." [--jira ABC-123] [--done "..."] [--next "..."] [--blocker "..."]
cac status
cac recover [--id SESSION_ID]
cac sync status|commit|pull|push
cac doctor
```

## Storage layout

```text
.continuity/
├── PROJECT.md               # Optional project background
├── config.json
├── features/
│   ├── INDEX.md             # Lightweight global discovery catalog
│   ├── payment.md           # Durable Knowledge + completed Development History
│   └── authentication.md
└── sessions/
    ├── <UTC-timestamp>-<feature-slug>[-<JIRA-ticket>]-<random-id>.md
    └── ...
```

Local technical metadata snapshots are stored outside the repository under `~/.cross-agent-continuity/local/`.

## Feature Knowledge and Development History

Each Feature Markdown file stores durable knowledge and a concise Development History of completed independent tasks. Required frontmatter: `id`, `title`, and `status`. Recommended metadata: `scope`, `related_modules`, `related_features`, `keywords`, `dependencies`, `impacts`, and `decisions`. Array values use JSON-style YAML arrays. JIRA is optional and is not stored in Feature frontmatter.

Recommended body sections:

- Overview
- Knowledge: business rules, architecture, dependencies, decisions, constraints, known limitations
- Development History: one dated summary per completed independent development task, optionally including its JIRA key

Do not maintain a live Development State in Feature files. Do not add history entries during ongoing work or routine Session saves. Add or update one concise dated history entry only when an independent development task is complete. Completed Features remain in the Index and can be loaded when future work affects them.

`cac feature save` validates and atomically persists a Feature document, preserves its original `created` timestamp, increments `revision`, and regenerates the managed section of `features/INDEX.md`. The AI agent is responsible for reasoning about and drafting the full document.

## Feature IDs and JIRA

The AI agent generates stable Feature slugs automatically from the capability meaning. JIRA is optional and does not determine Feature identity. A ticket does not automatically create a Feature; reuse an existing Feature when the work belongs to it, and create a new Feature only for an independently trackable capability or deliverable. JIRA keys are recorded in completed Development History entries and optionally in Session filenames, not in Feature frontmatter.

## Discovery and resumption

Before work, the agent reads only `features/INDEX.md`, matches the task against Feature titles, scope, keywords, modules, dependencies, and code paths, then loads only relevant Feature files. Related Features are loaded on demand; the relationship graph is not recursively loaded by default.

- `cac resume` shows optional `PROJECT.md` and the Feature Index without loading Feature documents or choosing a global latest Session. Identify the relevant Feature, then use `cac resume --feature FEATURE_ID`.
- `cac resume --feature FEATURE_ID` shows the selected Feature and its latest Session.

## Sessions

A Session represents one AI development conversation. Save it at meaningful milestones, when requested, or before handoff. Feature Development History is updated only when an independent task is confirmed complete; it is not updated for each Session:

```bash
cac session save --feature payment --jira ABC-123 --summary "Implemented refund endpoint" --done "Added endpoint and verified unit tests" --next "None" --blocker "None"
```

Sessions are append-only records of development progress and handoff context. Session filenames include a UTC timestamp precise to seconds, the Feature slug, an optional JIRA key, and a random suffix. With JIRA: `20261231T194530Z-payment-ABC-123-a3f91c2b.md`; without JIRA: `20261231T194530Z-payment-a3f91c2b.md`. The JIRA key appears only in the filename, not in Session content or metadata.

## Multi-developer collaboration

Different developers working on different Features update different files, minimizing Git conflicts. The Index changes only when Feature discovery metadata changes. Developers working on the same Feature may update its durable Knowledge or completed Development History and resolve normal Git conflicts. Session files are uniquely named and append-only. No per-developer stream or global project state is needed.

## Safety and limitations

- CAC does not call an AI model; the active agent performs reasoning and drafting.
- Feature locks serialize writes on the same filesystem; they are not distributed locks across machines.
- Technical snapshots contain Git metadata, not source contents.
- Never store credentials, tokens, private keys, or `.env` values.
- Git operations are manual and explicit.
