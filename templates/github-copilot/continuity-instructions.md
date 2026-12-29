# Cross-Agent Continuity instructions

When working in a repository containing `.continuity/`:

1. Start with `cac resume` and read `.continuity/PROJECT.md`, `.continuity/STATE.md`, and the latest checkpoint.
2. Check `git status` before editing. Git history and the working tree are authoritative for code; continuity files are task context.
3. Avoid scanning the entire repository unless required. Inspect files relevant to the next action and follow references in the state.
4. At meaningful milestones, before ending a session, or before context compaction, save a checkpoint:
   `cac save --summary "..." --done "..." --next "..." --blocker "..."`
5. Include changed files, test commands/results, decisions, failed approaches, blockers, and the next concrete action. Do not invent test results.
6. Save does not sync Git. Never commit, pull, or push automatically. Run `cac sync status` first; perform other sync commands only when the user explicitly requests them.
7. Never put secrets, tokens, private keys, or `.env` contents in continuity files.
