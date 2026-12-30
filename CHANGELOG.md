# Changelog

## 0.1.1 - 2026-12-30

- Added a structured `PROJECT.md` template covering project goals, architecture, tech stack, development rules, constraints, and key decisions.
- Preserved the existing `writeIfMissing` behavior so repeated `cac init` runs never overwrite user-maintained project memory.
- Updated Claude Code Skill and GitHub Copilot instructions to have the active AI agent generate Summary, Done, Next, and Blocker fields from the current conversation and verified project state before running `cac save`.
- Kept CAC CLI model-independent and retained manual `cac save` arguments.
- Added regression tests for template generation, idempotent initialization, and AI checkpoint instructions.
