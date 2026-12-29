---
name: continuity
description: Save, resume, and inspect cross-agent coding work using the local Cross-Agent Continuity CLI.
---

# Cross-Agent Continuity

Use the `cac` command (or `npx cross-agent-continuity`) to preserve work between sessions and agents.

## Resume
When starting or switching into a project:
1. Run `cac resume`.
2. Read `.continuity/PROJECT.md`, `.continuity/STATE.md`, and the latest semantic checkpoint.
3. Check `git status` before editing.
4. Do not rescan the entire repository by default. Follow references in the state and inspect only files relevant to the next action.
5. Treat the actual working tree and Git history as authoritative for code; treat continuity files as task context.

## Save
At a meaningful milestone, before context compaction, or before ending a session, create a concise semantic checkpoint:

`cac save --summary "..." --done "..." --next "..." --blocker "..."`

Include: objective, completed work, files materially changed, tests and their outcomes, decisions, failed approaches worth remembering, blockers, and the next concrete action. Do not claim tests passed unless actually run. Never include credentials, tokens, private keys, or `.env` values.

## Sync
Save and Git sync are separate. Never commit or push automatically. Use `cac sync status` first. Only run `cac sync commit`, `cac sync pull`, or `cac sync push` when the user explicitly asks.

## Safety
`cac recover` is read-only in this release. Never use destructive Git operations to make a checkpoint appear restored. Do not overwrite existing project memory during initialization.
