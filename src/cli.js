#!/usr/bin/env node
import { homedir, platform } from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { install as installPackage } from './installer.js';

const VERSION = '0.1.2';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = homedir();
const GLOBAL = path.join(HOME, '.cross-agent-continuity');
const args = process.argv.slice(2);
const command = args.shift() || 'help';
const sub = args[0];
const value = (flag, fallback = '') => { const i = args.indexOf(flag); return i >= 0 ? (args[i + 1] ?? fallback) : fallback; };
const has = flag => args.includes(flag);
const now = () => new Date().toISOString();
const stamp = () => `${now().replace(/[-:]/g, '').replace(/\.(\d{3})Z$/, '-$1Z').replace('T', '-')}-${crypto.randomBytes(3).toString('hex')}`;
const quote = s => `"${String(s).replaceAll('"', '\\"')}"`;

async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }
async function ensureDir(p) { await fs.mkdir(p, { recursive: true }); }
async function writeIfMissing(p, content) { if (!(await exists(p))) { await ensureDir(path.dirname(p)); await fs.writeFile(p, content, 'utf8'); return true; } return false; }
function runGit(cwd, gitArgs) {
  const r = spawnSync('git', gitArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return { ok: r.status === 0, code: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim() };
}
function projectRoot() {
  const r = runGit(process.cwd(), ['rev-parse', '--show-toplevel']);
  return r.ok ? r.stdout : process.cwd();
}
function projectKey(root) { return crypto.createHash('sha256').update(path.resolve(root)).digest('hex').slice(0, 20); }
function localProjectDir(root) { return path.join(GLOBAL, 'local', projectKey(root)); }
function parseFlags() { return { summary: value('--summary'), done: value('--done'), next: value('--next'), blocker: value('--blocker'), feature: value('--feature'), id: value('--id'), message: value('--message', 'chore: save continuity checkpoint') }; }

async function detectAgents() {
  const candidates = [
    { id: 'claude-code', label: 'Claude Code', paths: [path.join(HOME, '.claude'), path.join(HOME, '.claude.json')] },
    { id: 'github-copilot', label: 'GitHub Copilot', paths: [path.join(HOME, '.copilot'), path.join(HOME, '.config', 'github-copilot'), path.join(HOME, 'AppData', 'Local', 'github-copilot')] }
  ];
  const found = [];
  for (const a of candidates) if ((await Promise.all(a.paths.map(exists))).some(Boolean)) found.push(a);
  return found;
}


async function installCommand() {
  const detected = await detectAgents();

  const result = await installPackage({
    agent: value('--agent', 'all'),
    scope: value('--scope', 'user'),
    sourceDir: ROOT,
    homeDir: HOME
  });

  const labels = {
    'claude-code': 'Claude Code',
    'github-copilot': 'GitHub Copilot'
  };

  const pathEntries = (process.env.PATH || '')
    .split(path.delimiter)
    .filter(Boolean)
    .map(entry => path.resolve(entry));

  const binDirInPath = pathEntries.includes(path.resolve(result.binDir));

  console.log(`Cross-Agent Continuity ${VERSION} installed at ${GLOBAL}`);
  console.log(`Installed integrations: ${result.agents.map(id => labels[id] || id).join(', ')}`);
  console.log(`Detected before installation: ${detected.map(agent => agent.label).join(', ') || 'none'}`);

  console.log('');
  console.log('Command launchers:');

  for (const launcher of result.launchers) {
    console.log(`  ${launcher}`);
  }

  console.log('');

  if (binDirInPath) {
    console.log(`PATH status: OK (${result.binDir} is already in PATH)`);
  } else {
    console.log(`PATH status: ${result.binDir} is not in PATH.`);
    console.log('To enable the commands in zsh, run:');
    console.log('  echo \'export PATH="$HOME/.local/bin:$PATH"\' >> ~/.zshrc');
    console.log('  source ~/.zshrc');
  }

  console.log('');
  console.log('You can then use: cac help');
}


async function init() {
  const root = projectRoot();
  const dir = path.join(root, '.continuity');
  await ensureDir(path.join(dir, 'checkpoints'));
  await ensureDir(localProjectDir(root));
  const project = `# Project Overview\n\nBriefly describe what this project does and who it is for. Keep this document focused on durable project knowledge shared by every AI agent and developer.\n\n## 1. Project Goal\n\n- **Purpose:** What problem does this project solve?\n- **Target Users:** Who will use it?\n- **Key Objectives:** What are the main goals?\n\n## 2. Architecture\n\n- **Architecture Style:** e.g. Monolith, Microservices, Serverless.\n- **Main Components:** What are the major modules or services?\n- **Data Flow:** How do the main components interact?\n- **External Integrations:** What external systems or APIs are used?\n\n## 3. Tech Stack\n\n- **Languages:**\n- **Frameworks:**\n- **Database:**\n- **Infrastructure / Hosting:**\n- **Build & Deployment Tools:**\n- **Other Key Dependencies:**\n\n## 4. Development Rules\n\n- **Coding Standards:** Naming, formatting, and code organization.\n- **Testing:** Required tests and validation before committing.\n- **Git Workflow:** Branching, commits, and pull request conventions.\n- **Code Review:** Review and approval requirements.\n- **Documentation:** Documentation expectations.\n\n## 5. Important Constraints\n\n- **Technical Constraints:** Compatibility, performance, and resource limitations.\n- **Security Requirements:** Authentication, authorization, and data protection.\n- **Business Constraints:** Important business rules.\n- **Do Not:** Operations, files, or configurations that must not be changed.\n- **Other Restrictions:** Any additional project-specific limitations.\n\n## 6. Key Decisions\n\nRecord durable technical and product decisions, including their rationale when useful.\n\n---\n\n*Keep this document concise and up to date. Do not put temporary task progress here; use STATE.md and checkpoints for changing work.*\n`;
  const state = `# Current Work State\n\nUpdated: ${now()}\n\n## Current objective\nNot set. Run \`cac save --summary \\\"...\\\"\` to record progress.\n\n## Completed\n- [Nothing recorded yet]\n\n## In progress\n- [Not set]\n\n## Blockers / risks\n- [None recorded]\n\n## Next actions\n1. [Define the next action]\n\n## Agent instructions\nReuse existing project docs (README, AGENTS.md, CLAUDE.md, architecture docs) when relevant; PROJECT.md is optional. Read this file, the latest checkpoint, and relevant Feature files under .continuity/features/. Feature State is the aggregate view; checkpoints are historical records. Inspect only files relevant to the next action.\n`;
  const config = { version: 1, storage: { semantic: 'project', technical: 'local' }, gitSync: 'manual', createdAt: now() };
  const created = [];
  if (has('--project-doc') && await writeIfMissing(path.join(dir, 'PROJECT.md'), project)) created.push('PROJECT.md');
  if (await writeIfMissing(path.join(dir, 'STATE.md'), state)) created.push('STATE.md');
  if (await writeIfMissing(path.join(dir, 'config.json'), JSON.stringify(config, null, 2) + '\n')) created.push('config.json');
  console.log(`Initialized ${dir}`);
  if (!has('--project-doc') && !(await exists(path.join(dir, 'PROJECT.md')))) console.log('PROJECT.md: skipped (optional; use cac init --project-doc to create a template)');
  console.log(`Created: ${created.join(', ') || 'nothing (existing files preserved)'}`);
  console.log(`Local snapshots: ${localProjectDir(root)}`);
}

async function gitSnapshot(root) {
  const branch = runGit(root, ['branch', '--show-current']);
  const head = runGit(root, ['rev-parse', 'HEAD']);
  const status = runGit(root, ['status', '--short', '--branch']);
  const diff = runGit(root, ['diff', '--stat']);
  const staged = runGit(root, ['diff', '--cached', '--stat']);
  return { branch: branch.ok ? branch.stdout : null, head: head.ok ? head.stdout : null, status: status.ok ? status.stdout : 'Git unavailable', diffStat: diff.ok ? diff.stdout : '', stagedStat: staged.ok ? staged.stdout : '' };
}

async function renderFeatureSummary(root) {
  const dir = featureDir(root);
  if (!(await exists(dir))) return '## Open Features\n\n- None recorded.\n';
  const files = (await fs.readdir(dir)).filter(x => /^[a-z0-9][a-z0-9._-]{0,63}\.json$/i.test(x)).sort();
  const rows = [];
  for (const file of files) {
    try {
      const f = JSON.parse(await fs.readFile(path.join(dir, file), 'utf8'));
      if (['completed', 'cancelled'].includes(f.status)) continue;
      rows.push(`- **${f.id} — ${f.title}** (${f.status}; owner: ${f.owner})${f.progress ? `\n  - Progress: ${f.progress}` : ''}${f.nextAction ? `\n  - Next: ${f.nextAction}` : ''}${f.blockers ? `\n  - Blocker: ${f.blockers}` : ''}`);
    } catch { /* Ignore malformed records in the aggregate view; resume reports them separately. */ }
  }
  return `## Open Features\n\n${rows.join('\n') || '- None currently active.'}\n`;
}

async function save() {
  const root = projectRoot();
  const dir = path.join(root, '.continuity');
  if (!(await exists(path.join(dir, 'STATE.md')))) { console.error('No .continuity/ found. Run cac init first.'); process.exitCode = 1; return; }
  const f = parseFlags();
  if (f.feature) { try { await readFeature(f.feature, root); } catch (error) { console.error(error.message); process.exitCode = 1; return; } }
  if (!f.summary && !f.done && !f.next && !f.blocker) { console.error('Provide at least one of --summary, --done, --next, or --blocker.'); process.exitCode = 1; return; }
  const id = stamp();
  const snapshot = { schemaVersion: 1, id, createdAt: now(), projectRoot: root, git: await gitSnapshot(root), note: f.summary || '', featureId: f.feature || null };
  const localDir = path.join(localProjectDir(root), 'checkpoints');
  await ensureDir(localDir);
  await fs.writeFile(path.join(localDir, `${id}.json`), JSON.stringify(snapshot, null, 2));
  const checkpoint = `# Checkpoint ${id}\n\nCreated: ${snapshot.createdAt}\n\n## Summary\n${f.summary || 'Not provided'}\n\n## Completed\n${f.done || 'Not provided'}\n\n## Next actions\n${f.next || 'Not provided'}\n\n## Blockers\n${f.blocker || 'None reported'}\n\n${f.feature ? `## Feature\n\`${f.feature}\`\n` : ''}## Technical snapshot reference\nLocal-only snapshot: \`${id}.json\` (stored outside the repository).\n`;
  await fs.writeFile(path.join(dir, 'checkpoints', `${id}.md`), checkpoint);
  const statePath = path.join(dir, 'STATE.md');
  const featureSummary = await renderFeatureSummary(root);
  const state = `# Current Work State\n\nUpdated: ${snapshot.createdAt}\n\n## Current objective\n${f.summary || 'See latest checkpoint.'}\n\n## Completed\n${f.done || 'See latest checkpoint.'}\n\n## In progress\n${f.summary || 'Not specified.'}\n\n## Blockers / risks\n${f.blocker || 'None reported.'}\n\n## Next actions\n${f.next || 'Review the latest checkpoint and decide the next step.'}\n\n## Latest checkpoint\n\`${id}.md\`${f.feature ? `\n\n## Checkpoint Feature\n${f.feature}` : ''}\n\n${featureSummary}\n## Agent instructions\nReuse existing project documentation; PROJECT.md is optional. Read this file, the latest checkpoint, and only relevant Feature records. Inspect only files relevant to the next action; do not rescan the entire repository unless necessary.\n`;
  await fs.writeFile(statePath, state);
  console.log(`Saved checkpoint ${id}`);
  console.log(`Semantic state: ${path.join(dir, 'checkpoints', `${id}.md`)}`);
  console.log(`Local technical snapshot: ${path.join(localDir, `${id}.json`)}`);
  console.log('Git was not modified. Run cac sync status to review synchronization separately.');
}

async function latestCheckpoint(root) {
  const d = path.join(root, '.continuity', 'checkpoints');
  if (!(await exists(d))) return null;
  const files = (await fs.readdir(d)).filter(x => x.endsWith('.md')).sort().reverse();
  return files[0] ? { name: files[0], content: await fs.readFile(path.join(d, files[0]), 'utf8') } : null;
}
async function resume() {
  const root = projectRoot(); const dir = path.join(root, '.continuity');
  if (!(await exists(dir))) { console.error('No .continuity/ found. Run cac init first.'); process.exitCode = 1; return; }
  for (const name of ['PROJECT.md', 'STATE.md']) {
    if (await exists(path.join(dir, name))) console.log(`\n===== ${name} =====\n\n${await fs.readFile(path.join(dir, name), 'utf8')}`);
    else if (name === 'PROJECT.md') console.log('\nPROJECT.md is optional; reuse existing project documentation when needed.');
  }
  const cp = await latestCheckpoint(root);
  if (cp) console.log(`\n===== LATEST CHECKPOINT: ${cp.name} =====\n${cp.content}`);
  else console.log('\nNo semantic checkpoint found yet.');
  const featuresPath = featureDir(root);
  if (await exists(featuresPath)) {
    const featureFiles = (await fs.readdir(featuresPath)).filter(x => /^[a-z0-9][a-z0-9._-]{0,63}\.json$/i.test(x)).sort();
    console.log(`\n===== FEATURES (${featureFiles.length}) =====`);
    for (const file of featureFiles) {
      try {
        const f = JSON.parse(await fs.readFile(path.join(featuresPath, file), 'utf8'));
        console.log(`${f.id}\t${f.status}\t${f.owner}\t${f.title}`);
      } catch { console.log(`${file}\t[invalid JSON]`); }
    }
  }
  const snaps = await listSnapshots(root);
  if (snaps.length) console.log(`\nLocal technical snapshots available: ${snaps.length}. Latest: ${snaps[0].id}`);
}
async function listSnapshots(root) {
  const d = path.join(localProjectDir(root), 'checkpoints');
  if (!(await exists(d))) return [];
  const files = (await fs.readdir(d)).filter(x => x.endsWith('.json')).sort().reverse();
  const out = [];
  for (const f of files) { try { out.push(JSON.parse(await fs.readFile(path.join(d, f), 'utf8'))); } catch {} }
  return out;
}
async function recover() {
  const root = projectRoot(); const snaps = await listSnapshots(root);
  if (!snaps.length) { console.log('No local snapshots found.'); return; }
  const chosen = value('--id') ? snaps.find(x => x.id === value('--id')) : snaps[0];
  if (!chosen) { console.error('Snapshot ID not found.'); process.exitCode = 1; return; }
  console.log(`Snapshot ${chosen.id} (${chosen.createdAt})`);
  console.log(JSON.stringify(chosen, null, 2));
  console.log('\nRecovery is read-only in v0.1: inspect this snapshot and use Git/editor tools to restore files deliberately. No reset, checkout, stash, or overwrite is performed.');
}
async function status() {
  const root = projectRoot(); const dir = path.join(root, '.continuity');
  console.log(`Project: ${root}`);
  console.log(`Continuity initialized: ${await exists(dir) ? 'yes' : 'no'}`);
  if (await exists(dir)) {
    const cp = await latestCheckpoint(root); console.log(`Latest semantic checkpoint: ${cp?.name || 'none'}`);
    const snaps = await listSnapshots(root); console.log(`Local technical snapshots: ${snaps.length}`);
    const fd = featureDir(root);
    const features = await exists(fd) ? (await fs.readdir(fd)).filter(x => /^[a-z0-9][a-z0-9._-]{0,63}\.json$/i.test(x)).length : 0;
    console.log(`Feature records: ${features}`);
  }
  const g = runGit(root, ['status', '--short', '--branch']); console.log(`\nGit status:\n${g.ok ? g.stdout : g.stderr || 'Git unavailable'}`);
}
async function sync() {
  const root = projectRoot();
  if (sub === 'status' || !sub) { const r = runGit(root, ['status', '--short', '--branch']); console.log(r.ok ? r.stdout : r.stderr); return; }
  if (sub === 'pull') {
    const check = runGit(root, ['status', '--porcelain']);
    if (!check.ok || check.stdout) { console.error('Working tree is not clean. Commit or safely resolve changes before pulling.'); process.exitCode = 1; return; }
    const r = runGit(root, ['pull', '--ff-only']); console.log(r.stdout || r.stderr); if (!r.ok) process.exitCode = 1; return;
  }
  if (sub === 'push') {
    const branch = runGit(root, ['branch', '--show-current']);
    if (!branch.ok || !branch.stdout) { console.error('Cannot determine current branch.'); process.exitCode = 1; return; }
    const status = runGit(root, ['status', '--porcelain']);
    if (!status.ok || status.stdout) { console.error('Working tree has uncommitted changes. Commit them explicitly before pushing.'); process.exitCode = 1; return; }
    const r = runGit(root, ['push', '-u', 'origin', branch.stdout]); console.log(r.stdout || r.stderr); if (!r.ok) process.exitCode = 1; return;
  }
  if (sub === 'commit') {
    const msg = value('--message', 'chore: save continuity checkpoint');
    const s = runGit(root, ['status', '--porcelain']);
    if (!s.ok || !s.stdout) { console.log('No changes to commit.'); return; }
    const add = runGit(root, ['add', '.continuity']);
    if (!add.ok) { console.error(add.stderr); process.exitCode = 1; return; }
    const staged = runGit(root, ['diff', '--cached', '--name-only']);
    const unexpected = staged.stdout.split('\n').filter(Boolean).some(x => !x.startsWith('.continuity/'));
    if (unexpected) { console.error('Staging includes files outside .continuity; refusing to commit automatically. Review with git status.'); process.exitCode = 1; return; }
    const c = runGit(root, ['commit', '-m', msg]); console.log(c.stdout || c.stderr); if (!c.ok) process.exitCode = 1; return;
  }
  console.error('Usage: cac sync [status|commit|pull|push]'); process.exitCode = 1;
}

const FEATURE_STATUSES = new Set(['planned', 'active', 'blocked', 'completed', 'cancelled']);
const TASK_STATUSES = new Set(['todo', 'in_progress', 'blocked', 'done']);
function requiredFlag(flag) {
  const result = value(flag).trim();
  if (!result) throw new Error(`Missing required ${flag}.`);
  return result;
}
function validateId(id, label = 'ID') {
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(id)) throw new Error(`${label} must be 1-64 characters and contain only letters, numbers, ".", "_" or "-".`);
  return id;
}
function featureDir(root = projectRoot()) { return path.join(root, '.continuity', 'features'); }
async function readFeature(id, root = projectRoot()) {
  validateId(id, 'Feature ID');
  const file = path.join(featureDir(root), `${id}.json`);
  if (!(await exists(file))) throw new Error(`Feature "${id}" not found. Run "cac feature list".`);
  const f = JSON.parse(await fs.readFile(file, 'utf8'));
  if (f.id !== id || !Array.isArray(f.tasks) || !Array.isArray(f.handoffs)) throw new Error(`Feature "${id}" has an invalid or unsupported data structure.`);
  return f;
}
async function withFeatureLock(id, callback, root = projectRoot()) {
  const dir = featureDir(root);
  await ensureDir(dir);
  const lock = path.join(dir, `.${id}.lock`);
  try { await fs.mkdir(lock); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Feature "${id}" is being updated by another process, or a lock remains at ${lock}. Verify no CAC process is active before removing it.`);
    throw error;
  }
  try { return await callback(); }
  finally { await fs.rmdir(lock).catch(() => {}); }
}
async function writeFeature(f, root = projectRoot()) {
  f.updatedAt = now();
  f.revision = (f.revision || 0) + 1;
  const file = path.join(featureDir(root), `${f.id}.json`);
  const temp = `${file}.tmp-${process.pid}-${crypto.randomUUID()}`;
  try {
    await fs.writeFile(temp, `${JSON.stringify(f, null, 2)}\n`, { flag: 'wx', mode: 0o644 });
    await fs.rename(temp, file);
  } catch (error) {
    await fs.rm(temp, { force: true }).catch(() => {});
    throw error;
  }
}
async function featureCommand() {
  try {
    const action = sub || 'list';
    const root = projectRoot();
    if (action === 'create') {
      if (!(await exists(path.join(root, '.continuity', 'STATE.md')))) throw new Error('No .continuity/ found. Run cac init first.');
      const id = validateId(requiredFlag('--id'), 'Feature ID');
      const title = requiredFlag('--title'), owner = requiredFlag('--owner'), goal = requiredFlag('--goal');
      await withFeatureLock(id, async () => {
        const file = path.join(featureDir(root), `${id}.json`);
        if (await exists(file)) throw new Error(`Feature "${id}" already exists.`);
        const f = { schemaVersion: 1, id, title, goal, owner, status: 'planned',
          acceptanceCriteria: value('--acceptance').split('\n').map(x => x.trim()).filter(Boolean),
          nextAction: value('--next'), progress: '', blockers: '', decisions: [], changedFiles: [], tasks: [], handoffs: [], createdAt: now(), updatedAt: now(), revision: 1 };
        const temp = `${file}.tmp-${process.pid}-${crypto.randomUUID()}`;
        try {
          await fs.writeFile(temp, `${JSON.stringify(f, null, 2)}\n`, { flag: 'wx', mode: 0o644 });
          await fs.rename(temp, file);
        } catch (error) {
          await fs.rm(temp, { force: true }).catch(() => {});
          throw error;
        }
        console.log(`Created feature ${id}: ${title}`);
      }, root);
      return;
    }
    if (action === 'list') {
      const dir = featureDir(root);
      if (!(await exists(dir))) { console.log('No features found.'); return; }
      const files = (await fs.readdir(dir)).filter(x => /^[a-z0-9][a-z0-9._-]{0,63}\.json$/i.test(x)).sort();
      if (!files.length) { console.log('No features found.'); return; }
      for (const file of files) {
        try { const f = JSON.parse(await fs.readFile(path.join(dir, file), 'utf8')); console.log(`${f.id}\t${f.status}\t${f.owner}\t${f.title}`); }
        catch { console.log(`${file}\t[invalid JSON]`); }
      }
      return;
    }
    if (action === 'show') { console.log(JSON.stringify(await readFeature(requiredFlag('--id'), root), null, 2)); return; }
    if (action === 'update') {
      const id = validateId(requiredFlag('--id'), 'Feature ID');
      await withFeatureLock(id, async () => {
        const f = await readFeature(id, root), status = value('--status');
        if (status) { if (!FEATURE_STATUSES.has(status)) throw new Error(`Invalid feature status. Use: ${[...FEATURE_STATUSES].join(', ')}.`); f.status = status; }
        for (const field of ['title', 'goal', 'owner', 'next']) { const v = value(`--${field}`); if (v) f[field === 'next' ? 'nextAction' : field] = v; }
        if (has('--acceptance')) f.acceptanceCriteria = value('--acceptance').split('\n').map(x => x.trim()).filter(Boolean);
        if (has('--progress')) f.progress = value('--progress');
        if (has('--blocker')) f.blockers = value('--blocker');
        if (has('--files')) f.changedFiles = value('--files').split(',').map(x => x.trim()).filter(Boolean);
        if (has('--decision')) { f.decisions ||= []; const decision = value('--decision'); if (decision && !f.decisions.includes(decision)) f.decisions.push(decision); }
        await writeFeature(f, root);
        console.log(`Updated feature ${id} (revision ${f.revision}).`);
      }, root);
      return;
    }
    throw new Error('Usage: cac feature [list|create|show|update] ...');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
async function taskCommand() {
  try {
    const action = sub, featureId = validateId(requiredFlag('--feature'), 'Feature ID');
    await withFeatureLock(featureId, async () => {
      const f = await readFeature(featureId);
      if (action === 'add') {
        const id = validateId(requiredFlag('--id'), 'Task ID');
        if (f.tasks.some(t => t.id === id)) throw new Error(`Task "${id}" already exists in feature "${featureId}".`);
        const task = { id, title: requiredFlag('--title'), owner: requiredFlag('--owner'), status: value('--status', 'todo'),
          nextAction: value('--next'), files: value('--files').split(',').map(x => x.trim()).filter(Boolean), createdAt: now(), updatedAt: now() };
        if (!TASK_STATUSES.has(task.status)) throw new Error(`Invalid task status. Use: ${[...TASK_STATUSES].join(', ')}.`);
        f.tasks.push(task); await writeFeature(f);
        console.log(`Added task ${id} to feature ${featureId} (revision ${f.revision}).`);
        return;
      }
      if (action === 'update') {
        const id = validateId(requiredFlag('--id'), 'Task ID'), task = f.tasks.find(t => t.id === id);
        if (!task) throw new Error(`Task "${id}" not found in feature "${featureId}".`);
        const status = value('--status');
        if (status) { if (!TASK_STATUSES.has(status)) throw new Error(`Invalid task status. Use: ${[...TASK_STATUSES].join(', ')}.`); task.status = status; }
        for (const field of ['owner', 'next']) { const v = value(`--${field}`); if (v) task[field === 'next' ? 'nextAction' : field] = v; }
        if (has('--files')) task.files = value('--files').split(',').map(x => x.trim()).filter(Boolean);
        task.updatedAt = now(); await writeFeature(f);
        console.log(`Updated task ${id} in feature ${featureId} (revision ${f.revision}).`);
        return;
      }
      throw new Error('Usage: cac task add|update --feature ID ...');
    });
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
async function handoffCommand() {
  try {
    const featureId = validateId(requiredFlag('--feature'), 'Feature ID'), to = requiredFlag('--to'), summary = requiredFlag('--summary');
    await withFeatureLock(featureId, async () => {
      const f = await readFeature(featureId), taskId = value('--task');
      let task = null;
      if (taskId) { validateId(taskId, 'Task ID'); task = f.tasks.find(t => t.id === taskId); if (!task) throw new Error(`Task "${taskId}" not found in feature "${featureId}".`); }
      const gitBranch = runGit(projectRoot(), ['branch', '--show-current']);
      const gitHead = runGit(projectRoot(), ['rev-parse', 'HEAD']);
      const gitStatus = runGit(projectRoot(), ['status', '--short']);
      const handoff = { id: `handoff-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`, taskId: task?.id || null,
        from: task?.owner || value('--from', 'unspecified'), to, summary, completed: value('--done'),
        nextAction: value('--next'), blockers: value('--blocker'),
        branch: gitBranch.ok ? gitBranch.stdout || null : null,
        head: gitHead.ok ? gitHead.stdout || null : null,
        workingTree: gitStatus.ok ? gitStatus.stdout : 'Git unavailable', createdAt: now() };
      f.handoffs.push(handoff);
      if (task) { task.owner = to; if (value('--next')) task.nextAction = value('--next'); task.updatedAt = now(); }
      await writeFeature(f);
      console.log(`Recorded handoff ${handoff.id} for feature ${featureId}${task ? ` / task ${task.id}` : ''}.`);
      console.log(`Target: ${to}`);
      console.log('This records handoff context; it does not transfer working-tree files or synchronize Git.');
    });
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

async function doctor() {
  console.log(`Cross-Agent Continuity ${VERSION}`);
  console.log(`Node: ${process.version} (${platform()})`);
  console.log(`Global directory: ${GLOBAL} (${await exists(GLOBAL) ? 'present' : 'not installed'})`);
  console.log(`Git: ${runGit(process.cwd(), ['--version']).stdout || 'not found'}`);
  const agents = await detectAgents(); console.log(`Detected agents: ${agents.map(x => x.label).join(', ') || 'none'}`);
  console.log(`Project root: ${projectRoot()}`);
  console.log(`Project initialized: ${await exists(path.join(projectRoot(), '.continuity', 'STATE.md')) ? 'yes' : 'no'}`);
}
function help() {
  console.log(`Cross-Agent Continuity ${VERSION}

Commands:
  install [--agent all|claude-code,github-copilot] [--scope user]
  init
  save --summary "..." [--done "..."] [--next "..."] [--blocker "..."]
  resume
  recover [--id CHECKPOINT_ID]
  feature list|create|show|update ...
  task add|update ...
  handoff --feature ID --to PERSON --summary "..." [--task ID]
  status
  sync status|commit [--message "..."]|pull|push
  doctor

Feature state: .continuity/features/<feature-id>.json (Git-tracked); feature update supports --progress, --blocker, --decision, and --files.
Semantic checkpoints live in .continuity/; technical snapshots are local-only.
Git operations are manual and never run as a side effect of save.`);
}

switch (command) {
  case 'install': await installCommand(); break;
  case 'init': await init(); break;
  case 'save': await save(); break;
  case 'resume': await resume(); break;
  case 'recover': await recover(); break;
  case 'feature': await featureCommand(); break;
  case 'task': await taskCommand(); break;
  case 'handoff': await handoffCommand(); break;
  case 'status': await status(); break;
  case 'sync': await sync(); break;
  case 'doctor': await doctor(); break;
  case 'help': case '--help': case '-h': help(); break;
  case '--version': case '-v': console.log(VERSION); break;
  default: console.error(`Unknown command: ${command}`); help(); process.exitCode = 1;
}
