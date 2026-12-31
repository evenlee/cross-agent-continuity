# Changelog

## 0.3.0

- Adopt Feature as the unit of development continuity, combining durable Knowledge and current Development State in each Feature document.
- Add a lightweight, automatically maintained `features/INDEX.md` and selective Feature Knowledge Discovery.
- Replace semantic checkpoints with append-only per-conversation Session records under `sessions/`.
- Add Feature-specific resume with `cac resume --feature FEATURE_ID`.
- Remove global `STATE.md`, legacy JSON Feature/task/handoff workflows, and migration support.
- Keep `PROJECT.md` optional and preserve independent per-Feature Git collaboration.
- Generate Session filenames with a second-precision UTC timestamp, Feature slug, and random suffix.
- Add JIRA ticket metadata and agent rules for JIRA-backed Feature IDs without assuming a project key.
- Stop selecting a project-wide latest Session during generic `cac resume`; resume Sessions only in the context of a selected Feature.
- Strengthen Claude Code and GitHub Copilot instructions with proactive, event-driven Feature maintenance, evidence-based milestone updates, and Feature-before-Session handoff ordering.

## 0.2.0

- Markdown Feature knowledge and AI-generated checkpoint workflows.
