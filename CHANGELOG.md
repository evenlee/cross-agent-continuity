# Changelog

## 0.1.2

- Made `.continuity/PROJECT.md` optional; `cac init --project-doc` creates the legacy structured template on demand.
- Reused existing project documentation instead of requiring duplicated project context.
- Extended Feature records with AI-maintained progress, blockers, durable decisions, and changed-file summaries.
- Added active Feature summaries to `STATE.md` after each checkpoint save.
- Added optional `--feature` checkpoint association and safer guidance for AI agents to update Feature state before saving.
- Updated Claude Code and GitHub Copilot instructions with a shared context-maintenance workflow.
- Preserved existing checkpoint fields, Feature schema version 1, and manual CLI usage.

## 0.1.1

- Added structured `PROJECT.md` initialization template.
- Added AI-generated checkpoint workflow to Claude Code and GitHub Copilot instructions.
