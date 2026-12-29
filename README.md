# Cross-Agent Continuity

Local-first continuity for AI coding sessions across agents, sessions, and machines.

**MVP: v0.1.0** — an early functional prototype. Supports Claude Code and GitHub Copilot instruction integration; more adapters are planned.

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
| `init` | Create `.continuity/` without overwriting existing files |
| `save --summary ...` | Write semantic checkpoint + local technical snapshot |
| `resume` | Print project memory, current state, and latest checkpoint |
| `recover [--id ...]` | Inspect a local snapshot; v0.1 does not modify files |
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
└── checkpoints/
    └── <timestamp>.md
```

Machine-local (not committed):

```text
~/.cross-agent-continuity/local/<project-key>/
├── checkpoints/<timestamp>.json
└── hook-snapshots/<timestamp>.json
```

The local project key is a SHA-256 hash of the absolute project path. This means local snapshots are machine- and path-specific; semantic state is what travels with the repository. A future version may add a portable project identity to improve snapshot discovery after a clone/path change.

## Current limitations

- `install` is currently a source-checkout installer, not yet a polished npm global bootstrapper.
- Agent detection uses known configuration directories and may miss portable/custom installations.
- Claude Code hooks write best-effort deterministic metadata only. They do not summarize conversation content or guarantee capture on crashes/forced termination.
- Copilot integration is an instruction file; exact automatic discovery/installation behavior varies by Copilot surface and is not guaranteed yet.
- `recover` is intentionally read-only. It does not restore code, reset Git, or reconstruct lost conversation history.
- Windows/macOS path behavior needs CI coverage before calling the installer production-ready.

## Safety model

No automatic `reset`, `checkout`, `stash`, force-push, or destructive restore. No automatic Git sync. Do not store secrets or environment files in continuity state. Review the working tree before cross-machine sync.

## Development

```bash
npm test
node src/cli.js help
```

## License

MIT
