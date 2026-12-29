#!/usr/bin/env node
import { homedir, platform } from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = '0.1.0';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = homedir();
const GLOBAL = path.join(HOME, '.cross-agent-continuity');
const args = process.argv.slice(2);
const command = args.shift() || 'help';
const sub = args[0];
const value = (flag, fallback = '') => { const i = args.indexOf(flag); return i >= 0 ? (args[i + 1] ?? fallback) : fallback; };
const has = flag => args.includes(flag);
const now = () => new Date().toISOString();
const stamp = () => now().replace(/[-:]/g, '').replace(/\.\d{3}/, '').replace('T', '-').replace('Z', 'Z');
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
function parseFlags() { return { summary: value('--summary'), done: value('--done'), next: value('--next'), blocker: value('--blocker'), id: value('--id'), message: value('--message', 'chore: save continuity checkpoint') }; }

async function detectAgents() {
  const candidates = [
    { id: 'claude-code', label: 'Claude Code', paths: [path.join(HOME, '.claude'), path.join(HOME, '.claude.json')] },
    { id: 'github-copilot', label: 'GitHub Copilot', paths: [path.join(HOME, '.copilot'), path.join(HOME, '.config', 'github-copilot'), path.join(HOME, 'AppData', 'Local', 'github-copilot')] }
  ];
  const found = [];
  for (const a of candidates) if ((await Promise.all(a.paths.map(exists))).some(Boolean)) found.push(a);
  return found;
}

async function install() {
  await ensureDir(GLOBAL);
  await ensureDir(path.join(GLOBAL, 'local'));
  const detected = await detectAgents();
  const requested = value('--agent', 'all');
  const selected = requested === 'all' ? detected : detected.filter(x => requested.split(',').includes(x.id));
  const manifest = { version: VERSION, installedAt: now(), platform: platform(), agents: selected.map(x => x.id), scope: value('--scope', 'user') };
  await fs.writeFile(path.join(GLOBAL, 'install.json'), JSON.stringify(manifest, null, 2));
  for (const a of selected) await installAgentFiles(a.id);
  console.log(`Cross-Agent Continuity ${VERSION} installed at ${GLOBAL}`);
  console.log(`Detected agents: ${detected.map(x => x.label).join(', ') || 'none'}`);
  console.log(`Configured agents: ${selected.map(x => x.label).join(', ') || 'none'}`);
  if (!detected.length) console.log('No supported agent configuration was detected. You can rerun: cac install --agent all');
}

async function installAgentFiles(agent) {
  if (agent === 'claude-code') {
    const skillDir = path.join(HOME, '.claude', 'skills', 'continuity');
    await writeIfMissing(path.join(skillDir, 'SKILL.md'), await fs.readFile(path.join(ROOT, 'templates/claude-code/SKILL.md'), 'utf8'));
    const settingsPath = path.join(HOME, '.claude', 'settings.json');
    let settings = {};
    if (await exists(settingsPath)) { try { settings = JSON.parse(await fs.readFile(settingsPath, 'utf8')); } catch { console.warn(`Skipping Claude hooks: invalid JSON in ${settingsPath}`); return; } }
    settings.hooks ??= {};
    const hook = { matcher: '', hooks: [{ type: 'command', command: `node ${quote(path.join(GLOBAL, 'snapshot-hook.js'))}` }] };
    for (const event of ['Stop', 'StopFailure']) {
      settings.hooks[event] ??= [];
      if (!settings.hooks[event].some(x => JSON.stringify(x).includes('snapshot-hook.js'))) settings.hooks[event].push(hook);
    }
    await ensureDir(path.dirname(settingsPath));
    await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2));
  }
  if (agent === 'github-copilot') {
    const dir = path.join(HOME, '.config', 'github-copilot');
    await ensureDir(dir);
    await writeIfMissing(path.join(dir, 'continuity-instructions.md'), await fs.readFile(path.join(ROOT, 'templates/github-copilot/continuity-instructions.md'), 'utf8'));
  }
  await fs.copyFile(path.join(ROOT, 'src/snapshot-hook.js'), path.join(GLOBAL, 'snapshot-hook.js'));
}

async function init() {
  const root = projectRoot();
  const dir = path.join(root, '.continuity');
  await ensureDir(path.join(dir, 'checkpoints'));
  await ensureDir(localProjectDir(root));
  const project = `# Project Memory\n\n> Stable facts about this project. Keep this concise and update when architecture or constraints change.\n\n## Goal\n[Describe the project goal]\n\n## Architecture\n[Key components and data flow]\n\n## Technology\n[Languages, frameworks, runtimes]\n\n## Constraints\n[Important rules, compatibility requirements, and things agents must not change]\n\n## Decisions\n[Record durable technical decisions]\n`;
  const state = `# Current Work State\n\nUpdated: ${now()}\n\n## Current objective\nNot set. Run \`cac save --summary \\\"...\\\"\` to record progress.\n\n## Completed\n- [Nothing recorded yet]\n\n## In progress\n- [Not set]\n\n## Blockers / risks\n- [None recorded]\n\n## Next actions\n1. [Define the next action]\n\n## Agent instructions\nRead PROJECT.md, then this file, then the latest checkpoint. Inspect only files relevant to the next action; do not rescan the entire repository unless necessary.\n`;
  const config = { version: 1, storage: { semantic: 'project', technical: 'local' }, gitSync: 'manual', createdAt: now() };
  const created = [];
  if (await writeIfMissing(path.join(dir, 'PROJECT.md'), project)) created.push('PROJECT.md');
  if (await writeIfMissing(path.join(dir, 'STATE.md'), state)) created.push('STATE.md');
  if (await writeIfMissing(path.join(dir, 'config.json'), JSON.stringify(config, null, 2) + '\n')) created.push('config.json');
  console.log(`Initialized ${dir}`);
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

async function save() {
  const root = projectRoot();
  const dir = path.join(root, '.continuity');
  if (!(await exists(path.join(dir, 'STATE.md')))) { console.error('No .continuity/ found. Run cac init first.'); process.exitCode = 1; return; }
  const f = parseFlags();
  if (!f.summary && !f.done && !f.next && !f.blocker) { console.error('Provide at least one of --summary, --done, --next, or --blocker.'); process.exitCode = 1; return; }
  const id = stamp();
  const snapshot = { schemaVersion: 1, id, createdAt: now(), projectRoot: root, git: await gitSnapshot(root), note: f.summary || '' };
  const localDir = path.join(localProjectDir(root), 'checkpoints');
  await ensureDir(localDir);
  await fs.writeFile(path.join(localDir, `${id}.json`), JSON.stringify(snapshot, null, 2));
  const checkpoint = `# Checkpoint ${id}\n\nCreated: ${snapshot.createdAt}\n\n## Summary\n${f.summary || 'Not provided'}\n\n## Completed\n${f.done || 'Not provided'}\n\n## Next actions\n${f.next || 'Not provided'}\n\n## Blockers\n${f.blocker || 'None reported'}\n\n## Technical snapshot reference\nLocal-only snapshot: \`${id}.json\` (stored outside the repository).\n`;
  await fs.writeFile(path.join(dir, 'checkpoints', `${id}.md`), checkpoint);
  const statePath = path.join(dir, 'STATE.md');
  const state = `# Current Work State\n\nUpdated: ${snapshot.createdAt}\n\n## Current objective\n${f.summary || 'See latest checkpoint.'}\n\n## Completed\n${f.done || 'See latest checkpoint.'}\n\n## In progress\n${f.summary || 'Not specified.'}\n\n## Blockers / risks\n${f.blocker || 'None reported.'}\n\n## Next actions\n${f.next || 'Review the latest checkpoint and decide the next step.'}\n\n## Latest checkpoint\n\`${id}.md\`\n\n## Agent instructions\nRead PROJECT.md, this file, and the latest checkpoint. Inspect only files relevant to the next action; do not rescan the entire repository unless necessary.\n`;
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
    console.log(`\n===== ${name} =====\n`);
    if (await exists(path.join(dir, name))) console.log(await fs.readFile(path.join(dir, name), 'utf8'));
  }
  const cp = await latestCheckpoint(root);
  if (cp) console.log(`\n===== LATEST CHECKPOINT: ${cp.name} =====\n${cp.content}`);
  else console.log('\nNo semantic checkpoint found yet.');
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
  console.log(`Cross-Agent Continuity ${VERSION}\n\nCommands:\n  install [--agent all|claude-code,github-copilot] [--scope user]\n  init\n  save --summary "..." [--done "..."] [--next "..."] [--blocker "..."]\n  resume\n  recover [--id CHECKPOINT_ID]\n  status\n  sync status|commit [--message "..."]|pull|push\n  doctor\n\nStorage: semantic checkpoints in project .continuity/; technical snapshots local-only.\nGit operations are manual and never run as a side effect of save.`);
}

switch (command) {
  case 'install': await install(); break;
  case 'init': await init(); break;
  case 'save': await save(); break;
  case 'resume': await resume(); break;
  case 'recover': await recover(); break;
  case 'status': await status(); break;
  case 'sync': await sync(); break;
  case 'doctor': await doctor(); break;
  case 'help': case '--help': case '-h': help(); break;
  case '--version': case '-v': console.log(VERSION); break;
  default: console.error(`Unknown command: ${command}`); help(); process.exitCode = 1;
}
