# Changelog

## 0.3.2

- Remove continuously maintained Development State from Feature documents; Sessions now own in-progress work, next steps, and blockers.
- Add concise Development History entries to Features, updated only when an independent development task is confirmed complete.
- Make JIRA optional and include a supplied ticket key only in the Session filename, never in Session body or metadata.
- Add optional `--jira` to `cac session save`; filenames include the ticket key when supplied.
- Update Claude Code and GitHub Copilot instructions for Feature boundaries, completion-triggered history updates, and `/continuity save` behavior.
- Remove JIRA ticket arrays from the Feature frontmatter schema.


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
- Make Agent initialization lightweight by default; add an explicit opt-in shallow global project discovery mode with on-demand Feature creation.
- Fix the JIRA Feature ID normalization test for case-insensitive filesystems such as the default macOS filesystem.
- Strengthen Claude Code and GitHub Copilot instructions with proactive, event-driven Feature maintenance, evidence-based milestone updates, and Feature-before-Session handoff ordering.

## 0.2.0

- Markdown Feature knowledge and AI-generated checkpoint workflows.
