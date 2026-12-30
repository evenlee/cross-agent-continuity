# Cross-Agent Continuity

Local-first continuity for AI coding sessions across agents, sessions, and machines.

**MVP: v0.1.1** — an early functional prototype. Supports Claude Code and GitHub Copilot instruction integration; more adapters are planned.

## Design decisions

- **Hybrid checkpoints:** semantic project memory and Markdown checkpoints live in `.continuity/` and can travel with Git. Deterministic technical snapshots are stored outside the repository under `~/.cross-agent-continuity/local/`.
- **Manual Git sync:** `save` never commits, pulls, or pushes. Git actions are explicit commands.
- **Install all detected agents:** `cac install` detects supported agent configuration directories and installs available integrations without replacing existing skill/instruction files.
- **Local-first:** no hosted service, account, or database is required.

## Requirements

- Node.js 20+
- Git (for repository metadata and sync commands)

## Quick start

```bash
# From a checkout of this repository
node src/cli.js install                 # detects supported agents
node src/cli.js init                    # run inside your project
# In Claude Code / Copilot, ask the agent to "save progress"; it generates checkpoint fields.
# Manual CLI usage is also supported:
node src/cli.js save --summary "Implementing login flow" --done "Added token validation" --next "Add refresh-token tests"
node src/cli.js resume
node src/cli.js sync status
```

When published to npm, the intended installer will be:

```bash
npx cross-agent-continuity install
```

## Commands

| Command | Purpose |
|---|---|
| `install [--agent all]` | Install global CLI integration and detected agent instructions |
| `init` | Create `.continuity/` with a structured `PROJECT.md` template; preserve existing files |
| `save --summary ...` | Write semantic checkpoint + local technical snapshot; agent integrations generate the fields automatically |
| `resume` | Print project memory, current state, latest checkpoint, and Feature summaries |
| `recover [--id ...]` | Inspect a local snapshot; does not restore files |
| `feature (list/create/show/update)` | Manage shared per-Feature state in `.continuity/features/` |
| `task (add/update)` | Assign and update contributor-owned tasks within a Feature |
| `handoff` | Record a task handoff, change its owner, and capture Git metadata |
| `status` | Show continuity and Git status |
| `sync status` | Inspect pending Git changes |
| `sync commit` | Stage only `.continuity/` and commit it, refusing unrelated staged files |
| `sync pull` | Fast-forward-only pull, requiring a clean working tree |
| `sync push` | Push current branch, requiring a clean working tree |
| `doctor` | Diagnose Node, Git, agents, and project initialization |

## Storage layout

Project (Git-tracked):

```text
.continuity/
├── PROJECT.md
├── STATE.md
├── config.json
├── checkpoints/
│   └── <timestamp>.md
└── features/
    └── <feature-id>.json
```

Machine-local (not committed):

```text
~/.cross-agent-continuity/local/<project-key>/
├── checkpoints/<timestamp>.json
└── hook-snapshots/<timestamp>.json
```

The local project key is a SHA-256 hash of the absolute project path. This means local snapshots are machine- and path-specific; semantic state is what travels with the repository. A future version may add a portable project identity to improve snapshot discovery after a clone/path change.

## AI-generated checkpoints (v0.1.1)

Claude Code Skill and GitHub Copilot instructions now direct the active agent to summarize the current conversation and verified project state into Summary, Done, Next, and Blocker fields before invoking `cac save`. The CLI itself remains model-independent: it stores the supplied fields and does not call an AI service. Manual arguments remain available for scripts and standalone use.

## Current limitations

- `install` is currently a source-checkout installer, not yet a polished npm global bootstrapper.
- Agent detection uses known configuration directories and may miss portable/custom installations.
- Claude Code hooks write best-effort deterministic metadata only. They do not summarize conversation content or guarantee capture on crashes/forced termination.
- Copilot integration is an instruction file; exact automatic discovery/installation behavior varies by Copilot surface and is not guaranteed yet.
- `recover` is intentionally read-only. It does not restore code, reset Git, or reconstruct lost conversation history.
- Feature/task/handoff state is a local-first collaboration protocol, not a hosted real-time coordinator. Same-machine updates to one Feature are serialized with a filesystem lock; different machines can still produce Git conflicts.
- Handoff records ownership and Git metadata but does not transfer files, uncommitted changes, or sessions. Contributors must transfer/sync code separately.
- Feature completion is not inferred automatically from task statuses; the Feature Owner must verify acceptance criteria and update the Feature status explicitly.
- Windows/macOS path behavior needs CI coverage before calling the installer production-ready.

## Feature collaboration

Create a Feature with a stable ID and explicit owner:

```bash
cac feature create --id checkout-v2 --title "Checkout v2" --owner "Feature Owner" --goal "Deliver the new checkout flow" --acceptance $'Payment succeeds\nReceipt is generated' --next "Review current checkout API"
cac task add --feature checkout-v2 --id api --title "Implement checkout API" --owner "Agent A" --files "src/api/checkout.js,tests/checkout.test.js"
cac task add --feature checkout-v2 --id ui --title "Implement checkout UI" --owner "Agent B" --files "src/ui/checkout.js"
cac feature show --id checkout-v2
cac task update --feature checkout-v2 --id api --status in_progress --next "Add idempotency tests"
cac handoff --feature checkout-v2 --task api --to "Claude Code / Session 2" --summary "API implementation is ready for review" --done "Endpoint and validation added" --next "Run integration tests"
```

Feature status values: `planned`, `active`, `blocked`, `completed`, `cancelled`. Task status values: `todo`, `in_progress`, `blocked`, `done`. Acceptance criteria are stored as newline-separated items. Feature files are Git-tracked; coordinate task/file ownership and review Git conflicts when contributors work on different machines.

The JSON contracts are in `protocol/feature-schema.json` and `protocol/project-config-schema.json`. `protocol/state-schema.json` is retained as a backward-compatible copy of the original project-config schema.

## Safety model

No automatic `reset`, `checkout`, `stash`, force-push, or destructive restore. No automatic Git sync. Do not store secrets or environment files in continuity state. Review the working tree before cross-machine sync.

## Development

```bash
npm test
node src/cli.js help
```

## License

MIT
