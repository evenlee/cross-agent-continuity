# Cross-Agent Continuity (CAC)

Cross-Agent Continuity (CAC) is a local-first, model-independent continuity layer for AI coding agents. It preserves durable Feature knowledge and current development state across conversations, agents, and developers.

## Design principles

- **Feature is the unit of continuity:** one Feature owns its durable knowledge and current Development State.
- **Discover globally, load selectively:** read a lightweight Feature Index, then load only relevant Feature documents.
- **Sessions are conversation history:** each AI development conversation can create an append-only Session record; Feature state remains authoritative.
- **AI reasons, CLI persists:** agents maintain knowledge; CAC validates and safely writes Markdown.
- **Git-native collaboration:** different Feature files can be developed and merged independently.
- **No global project state:** no required `STATE.md`, no stream directory, and no migration workflow.
- **No implicit Git operations:** CAC never commits, pulls, or pushes during save.

## Requirements

- Node.js 20 or newer
- Git (optional, recommended)

## Quick start

```bash
npm install -g cross-agent-continuity
cac install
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
cac session save --feature FEATURE_ID --summary "..." [--done "..."] [--next "..."] [--blocker "..."]
cac status
cac recover [--id SESSION_ID]
cac sync status|commit|pull|push
cac doctor
```


## GitHub Copilot slash command

`cac install` deploys the CAC Skill to the current GitHub Copilot user profile at `~/.copilot/skills/continuity/SKILL.md`, in addition to the compatibility instructions file. In supported Copilot agent sessions, invoke it directly from chat:

```text
/continuity init
/continuity init --global
/continuity save
/continuity resume
/continuity status
```

`/continuity init --global` is an AI workflow: the Skill runs `cac init`, then performs a shallow, evidence-based repository discovery and persists only clearly supported Feature records. The `--global` option is interpreted by the Skill, not passed to `cac init`. Prompt-file slash commands are not used because they are limited to VS Code's deprecated Local harness; the Copilot Skill is the intended integration for the Copilot harness.

After upgrading CAC, run `cac install` again and start a fresh Copilot agent session so it discovers the updated Skill.

## Storage layout

```text
.continuity/
├── PROJECT.md               # Optional project background
├── config.json
├── features/
│   ├── INDEX.md             # Lightweight global discovery catalog
│   ├── payment.md           # Durable Knowledge + current Development State
│   └── authentication.md
└── sessions/
    ├── <UTC-timestamp>-<feature-slug>-<random-id>.md
    └── ...
```

Local technical metadata snapshots are stored outside the repository under `~/.cross-agent-continuity/local/`.

## Feature Knowledge and Development State

Each Feature Markdown file is the source of truth for both durable knowledge and its current development state. Required frontmatter: `id`, `title`, and `status`. Recommended metadata: `scope`, `related_modules`, `related_features`, `keywords`, `dependencies`, `impacts`, `decisions`, and `jira_tickets`. Array values use JSON-style YAML arrays.

Recommended body sections:

- Overview
- Knowledge: business rules, architecture, dependencies, decisions, constraints, known limitations
- Development State: current objective, completed work, next steps, blockers, acceptance criteria

Knowledge is retained; Development State is updated rather than appended indefinitely. Completed Features remain in the Index and can be loaded when future work affects them.

`cac feature save` validates and atomically persists a Feature document, preserves its original `created` timestamp, increments `revision`, and regenerates the managed section of `features/INDEX.md`. The AI agent is responsible for reasoning about and drafting the full document.

## Feature IDs and JIRA

The AI agent generates Feature slugs automatically. When the user supplies a JIRA issue key such as `ABC-123`, use `abc-123` as the Feature ID only when that issue represents an independently trackable Feature. Related issues can be listed in `jira_tickets` on one Feature; a JIRA ticket is not automatically a separate Feature. CAC does not assume a particular JIRA project key.

## Discovery and resumption

Before work, the agent reads only `features/INDEX.md`, matches the task against Feature titles, scope, keywords, modules, dependencies, and code paths, then loads only relevant Feature files. Related Features are loaded on demand; the relationship graph is not recursively loaded by default.

- `cac resume` shows optional `PROJECT.md` and the Feature Index without loading Feature documents or choosing a global latest Session. Identify the relevant Feature, then use `cac resume --feature FEATURE_ID`.
- `cac resume --feature FEATURE_ID` shows the selected Feature and its latest Session.

## Sessions

A Session represents one AI development conversation. At session end or a meaningful milestone, the agent should first update the Feature's Development State and save it with `cac feature save`, then write a Session record:

```bash
cac session save --feature payment --summary "Implemented refund endpoint" --done "Added endpoint and unit tests" --next "Add integration tests" --blocker "None"
```

Sessions are historical references; the latest Feature Development State is authoritative. Session filenames include a UTC timestamp precise to seconds, the Feature slug, and a random suffix, e.g. `20261231T025230Z-payment-refund-a3f91c2b.md`. `cac session save` does not update Feature Knowledge itself.

## Multi-developer collaboration

Different developers working on different Features update different files, minimizing Git conflicts. The Index changes only when Feature discovery metadata changes. Developers working on the same Feature share its Development State and resolve normal Git conflicts. Session files are uniquely named and append-only. No per-developer stream or global project state is needed.

## Safety and limitations

- CAC does not call an AI model; the active agent performs reasoning and drafting.
- Feature locks serialize writes on the same filesystem; they are not distributed locks across machines.
- Technical snapshots contain Git metadata, not source contents.
- Never store credentials, tokens, private keys, or `.env` values.
- Git operations are manual and explicit.
