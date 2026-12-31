---
name: continuity
description: Operate Cross-Agent Continuity (CAC) from GitHub Copilot. Initialize projects, discover Features, save sessions, resume work, and inspect continuity status.
---

# Cross-Agent Continuity for GitHub Copilot

This Skill is the `/continuity` entry point. Parse the subcommand and options supplied after the Skill name. Do not ask the user to paste additional instructions when the requested operation is clear.

Use the installed `cac` CLI for initialization, validation, and persistence. The AI agent performs repository reasoning and drafts Feature Knowledge; the CLI does not scan source code or invent project knowledge.

## Commands

### `/continuity init`

Perform lightweight initialization:

1. Run `cac init` from the repository root.
2. Do not scan the whole repository, inventory every module, or create placeholder Feature records.
3. Confirm the `.continuity/features/INDEX.md` and `.continuity/sessions/` structure exists.
4. Explain that Features will be discovered and maintained as actual development work begins.

### `/continuity init --global`

Perform initialization followed by a shallow, bounded global project discovery:

1. Run `cac init` from the repository root. The `--global` option belongs to this Skill workflow; do not pass it to the CLI.
2. Map top-level directories, major modules, and components. Review canonical documentation (README, architecture docs, manifests, and established project instructions).
3. Identify major dependencies and important entry points where readily apparent. Do not read every source file or perform an exhaustive audit.
4. Identify only coherent Features supported by clear documentation or code evidence. A module or folder is not automatically a Feature.
5. Read `.continuity/features/INDEX.md` and reuse existing Feature IDs. Avoid duplicate Features.
6. For each clearly evidenced Feature, draft a concise Feature document using CAC's schema and persist it with `cac feature save --file <draft.md>`. Use temporary draft files outside `.continuity/features/` so the CLI remains the only writer of final Feature records and the Index.
7. Record confirmed scope, related modules, dependencies, impacts, and decisions. Mark unknowns as `Unknown` or `Not specified`; do not invent historical decisions, owners, progress, blockers, or next steps.
8. Do not create a project-wide `STATE.md`. Keep `PROJECT.md` optional.
9. Summarize the module map, Features created or reused, and areas intentionally left unexplored.

Global discovery is an overview, not an exhaustive code audit. If evidence is weak, do not create a Feature.

### `/continuity save`

1. Verify progress from the conversation, relevant diffs, Git status, and tests actually run.
2. Identify the active Feature. If it is ambiguous, ask one concise clarification rather than saving to an arbitrary Feature.
3. Update and persist the Feature's Development State first with `cac feature save --file <draft.md>`.
4. Save an append-only Session with `cac session save --feature FEATURE_ID --summary "..." --done "..." --next "..." --blocker "..."`.
5. Never claim tests passed unless they were actually run. Never store secrets.

### `/continuity resume`

1. Run `cac resume` to inspect the Feature Index and available Session references.
2. Determine the Feature from explicit user input or the current task. If it is not uniquely identifiable, ask which Feature to resume.
3. Run `cac resume --feature FEATURE_ID` and read only that Feature plus directly relevant related Feature knowledge.
4. Verify the actual working tree and Git state before continuing. Feature State is authoritative for continuity, but code and Git evidence are authoritative for implementation facts.

### `/continuity status`

Run `cac status` and report the current project continuity structure and Git status. Do not load every Feature document just to report status.

## Shared rules

- Feature Knowledge and Development State live together in `.continuity/features/<feature-id>.md`.
- `.continuity/features/INDEX.md` is a lightweight discovery catalog; do not load every Feature file by default.
- Sessions in `.continuity/sessions/` are append-only historical records. Feature State is the current source of truth.
- Reuse an existing Feature when possible. The agent generates stable Feature slugs; do not require users to provide them.
- Maintain Feature Knowledge proactively when scope, dependencies, impacts, decisions, progress, blockers, or status materially change.
- Do not equate a folder/module with a Feature, recursively load every related Feature, or create speculative records.
- Never commit, pull, or push unless the user explicitly requests it. Never delete or overwrite existing user knowledge during initialization.
