#!/usr/bin/env node
import { homedir, platform } from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { install as installPackage } from './installer.js';

const VERSION = '0.3.1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = homedir();
const GLOBAL = path.join(HOME, '.cross-agent-continuity');
const args = process.argv.slice(2);
const command = args.shift() || 'help';
const sub = args[0];
const value = (flag, fallback = '') => { const i = args.indexOf(flag); return i >= 0 ? (args[i + 1] ?? fallback) : fallback; };
const has = flag => args.includes(flag);
const now = () => new Date().toISOString();
const stamp = featureId => `${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}-${featureId.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}`;
async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }
async function ensureDir(p) { await fs.mkdir(p, { recursive: true }); }
async function writeIfMissing(p, content) { if (await exists(p)) return false; await ensureDir(path.dirname(p)); await fs.writeFile(p, content, 'utf8'); return true; }
function runGit(cwd, gitArgs) { const r = spawnSync('git', gitArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return { ok: r.status === 0, code: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim() }; }
function projectRoot() { const r = runGit(process.cwd(), ['rev-parse', '--show-toplevel']); return r.ok ? r.stdout : process.cwd(); }
function projectKey(root) { return crypto.createHash('sha256').update(path.resolve(root)).digest('hex').slice(0, 20); }
function localProjectDir(root) { return path.join(GLOBAL, 'local', projectKey(root)); }
function requiredFlag(flag) { const result = value(flag).trim(); if (!result) throw new Error(`Missing required ${flag}.`); return result; }
function validateId(id, label = 'ID') { if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(id)) throw new Error(`${label} must be 1-64 characters and contain only letters, numbers, ".", "_" or "-".`); return id; }
function featureDir(root = projectRoot()) { return path.join(root, '.continuity', 'features'); }
function sessionDir(root = projectRoot()) { return path.join(root, '.continuity', 'sessions'); }

async function detectAgents() {
  const candidates = [
    { id: 'claude-code', label: 'Claude Code', paths: [path.join(HOME, '.claude'), path.join(HOME, '.claude.json')] },
    { id: 'github-copilot', label: 'GitHub Copilot', paths: [path.join(HOME, '.copilot'), path.join(HOME, '.config', 'github-copilot'), path.join(HOME, 'AppData', 'Local', 'github-copilot')] }
  ];
  const found = []; for (const a of candidates) if ((await Promise.all(a.paths.map(exists))).some(Boolean)) found.push(a); return found;
}
async function installCommand() {
  const detected = await detectAgents();
  const result = await installPackage({ agent: value('--agent', 'all'), scope: value('--scope', 'user'), sourceDir: ROOT, homeDir: HOME });
  const labels = { 'claude-code': 'Claude Code', 'github-copilot': 'GitHub Copilot' };
  const pathEntries = (process.env.PATH || '').split(path.delimiter).filter(Boolean).map(entry => path.resolve(entry));
  console.log(`Cross-Agent Continuity ${VERSION} installed at ${GLOBAL}`);
  console.log(`Installed integrations: ${result.agents.map(id => labels[id] || id).join(', ')}`);
  console.log(`Detected before installation: ${detected.map(agent => agent.label).join(', ') || 'none'}`);
  if (result.agents.includes('github-copilot')) {
    console.log(`GitHub Copilot Skill: ${path.join(HOME, '.copilot', 'skills', 'continuity', 'SKILL.md')}`);
  }
  console.log('\nCommand launchers:'); for (const launcher of result.launchers) console.log(`  ${launcher}`);
  console.log('');
  if (!pathEntries.includes(path.resolve(result.binDir))) console.log(`PATH status: ${result.binDir} is not in PATH. Add it to your shell PATH.`);
  else console.log(`PATH status: OK (${result.binDir} is already in PATH)`);
}

async function init() {
  const root = projectRoot(), dir = path.join(root, '.continuity');
  await ensureDir(featureDir(root)); await ensureDir(sessionDir(root)); await ensureDir(localProjectDir(root));
  const project = `# Project Overview\n\nDescribe durable project context only when it is not already covered by canonical project documentation. This file is optional.\n\n## Purpose\n\n## Architecture\n\n## Tech Stack\n\n## Constraints and Decisions\n`;
  const index = `# Feature Index\n\nA lightweight discovery catalog. Keep entries concise; detailed knowledge and current development state belong in each Feature file. Completed Features remain discoverable.\n\n<!-- CAC:FEATURES:START -->\n<!-- CAC:FEATURES:END -->\n`;
  const config = { version: 3, storage: { knowledge: 'project', technical: 'local' }, gitSync: 'manual', createdAt: now() };
  const created = [];
  if (has('--project-doc') && await writeIfMissing(path.join(dir, 'PROJECT.md'), project)) created.push('PROJECT.md');
  if (await writeIfMissing(path.join(featureDir(root), 'INDEX.md'), index)) created.push('features/INDEX.md');
  if (await writeIfMissing(path.join(dir, 'config.json'), JSON.stringify(config, null, 2) + '\n')) created.push('config.json');
  console.log(`Initialized ${dir}`);
  if (!has('--project-doc') && !(await exists(path.join(dir, 'PROJECT.md')))) console.log('PROJECT.md: skipped (optional)');
  console.log(`Created: ${created.join(', ') || 'nothing (existing files preserved)'}`);
  const legacyState = await exists(path.join(dir, 'STATE.md'));
  const legacyCheckpoints = await exists(path.join(dir, 'checkpoints'));
  if (legacyState || legacyCheckpoints) console.log('Legacy v0.2 continuity files detected. CAC 0.3.0 does not migrate them; remove the old .continuity directory before a clean reinitialization if you do not want to retain those files.');
  console.log('Feature state is stored in individual Feature files; no project-wide STATE.md is created.');
  console.log(`Local technical snapshots: ${localProjectDir(root)}`);
}

async function gitSnapshot(root) {
  const branch = runGit(root, ['branch', '--show-current']), head = runGit(root, ['rev-parse', 'HEAD']);
  const status = runGit(root, ['status', '--short', '--branch']), diff = runGit(root, ['diff', '--stat']), staged = runGit(root, ['diff', '--cached', '--stat']);
  return { branch: branch.ok ? branch.stdout : null, head: head.ok ? head.stdout : null, status: status.ok ? status.stdout : 'Git unavailable', diffStat: diff.ok ? diff.stdout : '', stagedStat: staged.ok ? staged.stdout : '' };
}
function parseFeatureMarkdown(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error('Feature document must begin with YAML frontmatter (---).');
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
    const item = line.match(/^([A-Za-z][A-Za-z0-9_]*)\s*:\s*(.*)$/);
    if (!item) throw new Error(`Invalid Feature frontmatter line: ${line}`);
    const [, key, raw] = item;
    if (raw.startsWith('[') || raw.startsWith('{')) { try { meta[key] = JSON.parse(raw); } catch { throw new Error(`Invalid JSON-style YAML value for ${key}.`); } }
    else if (raw === 'null') meta[key] = null;
    else if (raw === 'true' || raw === 'false') meta[key] = raw === 'true';
    else if (/^-?\d+$/.test(raw)) meta[key] = Number(raw);
    else meta[key] = raw.replace(/^['"]|['"]$/g, '');
  }
  const body = match[2].trim();
  for (const key of ['id', 'title', 'status']) if (typeof meta[key] !== 'string' || !meta[key].trim()) throw new Error(`Feature frontmatter requires ${key}.`);
  validateId(meta.id, 'Feature ID');
  if (!new Set(['planned', 'active', 'blocked', 'completed', 'cancelled']).has(meta.status)) throw new Error('Invalid Feature status. Use planned, active, blocked, completed, or cancelled.');
  for (const key of ['scope', 'related_modules', 'related_features', 'keywords', 'dependencies', 'impacts', 'decisions', 'jira_tickets']) {
    if (meta[key] === undefined) meta[key] = [];
    if (!Array.isArray(meta[key])) throw new Error(`Feature frontmatter ${key} must be a JSON-style YAML array.`);
  }
  if (!body) throw new Error('Feature document body cannot be empty.');
  for (const ticket of meta.jira_tickets) if (typeof ticket !== 'string' || !/^[A-Z][A-Z0-9]*-\d+$/i.test(ticket)) throw new Error(`Invalid JIRA ticket number: ${ticket}`);
  return { ...meta, body };
}
function renderFeatureMarkdown(f) {
  const fields = ['id', 'title', 'status', 'created', 'updated', 'revision', 'scope', 'related_modules', 'related_features', 'keywords', 'dependencies', 'impacts', 'decisions', 'jira_tickets'];
  const lines = ['---'];
  for (const key of fields) { const v = f[key] ?? (['scope', 'related_modules', 'related_features', 'keywords', 'dependencies', 'impacts', 'decisions', 'jira_tickets'].includes(key) ? [] : ''); lines.push(`${key}: ${Array.isArray(v) ? JSON.stringify(v) : String(v)}`); }
  lines.push('---', '', f.body.trim(), ''); return lines.join('\n');
}
async function readFeature(id, root = projectRoot()) {
  validateId(id, 'Feature ID'); const file = path.join(featureDir(root), `${id}.md`);
  if (!(await exists(file))) throw new Error(`Feature "${id}" not found. Run "cac feature list".`);
  return parseFeatureMarkdown(await fs.readFile(file, 'utf8'));
}
async function withFeatureLock(id, callback, root = projectRoot()) {
  const dir = featureDir(root); await ensureDir(dir); const lock = path.join(dir, `.${id}.lock`);
  try { await fs.mkdir(lock); } catch (error) { if (error.code === 'EEXIST') throw new Error(`Feature "${id}" is being updated by another process, or a lock remains at ${lock}. Verify no CAC process is active before removing it.`); throw error; }
  try { return await callback(); } finally { await fs.rmdir(lock).catch(() => {}); }
}
async function regenerateIndex(root = projectRoot()) {
  const dir = featureDir(root), indexFile = path.join(dir, 'INDEX.md'); await ensureDir(dir);
  const names = (await fs.readdir(dir)).filter(x => /^[a-z0-9][a-z0-9._-]{0,63}\.md$/i.test(x) && x.toLowerCase() !== 'index.md').sort();
  const entries = [];
  for (const name of names) {
    try {
      const f = parseFeatureMarkdown(await fs.readFile(path.join(dir, name), 'utf8'));
      const scope = f.scope.length ? f.scope.join(', ') : 'Not specified';
      const keywords = f.keywords.length ? f.keywords.join(', ') : '';
      const related = [...new Set([...(f.related_features || []), ...(f.dependencies || [])])];
      const tickets = (f.jira_tickets || []).length ? `\n- JIRA: ${f.jira_tickets.join(', ')}` : '';
      entries.push(`## ${f.title}\n- ID: ${f.id}\n- File: ${name}\n- Status: ${f.status}\n- Scope: ${scope}${keywords ? `\n- Keywords: ${keywords}` : ''}${related.length ? `\n- Related: ${related.join(', ')}` : ''}${tickets}`);
    } catch (error) { entries.push(`## ${name}\n- Warning: invalid Feature document (${error.message})`); }
  }
  const current = await exists(indexFile) ? await fs.readFile(indexFile, 'utf8') : '# Feature Index\n\n<!-- CAC:FEATURES:START -->\n<!-- CAC:FEATURES:END -->\n';
  const start = '<!-- CAC:FEATURES:START -->', end = '<!-- CAC:FEATURES:END -->';
  const s = current.indexOf(start), e = current.indexOf(end);
  const block = `${start}\n\n${entries.join('\n\n') || 'No Features recorded yet.'}\n\n${end}`;
  const updated = s >= 0 && e > s ? `${current.slice(0, s)}${block}${current.slice(e + end.length)}` : `${current.trim()}\n\n${block}\n`;
  await fs.writeFile(indexFile, updated.endsWith('\n') ? updated : `${updated}\n`, 'utf8');
}
async function featureCommand() {
  try {
    const root = projectRoot(), action = sub || 'list';
    if (!(await exists(path.join(root, '.continuity')))) throw new Error('No .continuity/ found. Run cac init first.');
    if (action === 'save') {
      const source = requiredFlag('--file'), incoming = parseFeatureMarkdown(await fs.readFile(path.resolve(root, source), 'utf8'));
      incoming.id = incoming.id.toLowerCase();
      incoming.jira_tickets = [...new Set((incoming.jira_tickets || []).map(ticket => ticket.toUpperCase()))];
      await withFeatureLock(incoming.id, async () => {
        const file = path.join(featureDir(root), `${incoming.id}.md`);
        const previous = await exists(file) ? parseFeatureMarkdown(await fs.readFile(file, 'utf8')) : null;
        incoming.created = previous?.created || incoming.created || now(); incoming.updated = now(); incoming.revision = (previous?.revision || 0) + 1;
        const temp = `${file}.tmp-${process.pid}-${crypto.randomUUID()}`;
        try { await fs.writeFile(temp, renderFeatureMarkdown(incoming), { flag: 'wx', mode: 0o644 }); await fs.rename(temp, file); }
        catch (error) { await fs.rm(temp, { force: true }).catch(() => {}); throw error; }
        await regenerateIndex(root);
        console.log(`${previous ? 'Updated' : 'Created'} Feature ${incoming.id}: ${incoming.title} (revision ${incoming.revision}).`);
        console.log('Feature Index updated.');
      }, root); return;
    }
    if (action === 'list') {
      const dir = featureDir(root); if (!(await exists(dir))) { console.log('No features found.'); return; }
      const files = (await fs.readdir(dir)).filter(x => /^[a-z0-9][a-z0-9._-]{0,63}\.md$/i.test(x) && x.toLowerCase() !== 'index.md').sort();
      if (!files.length) { console.log('No features found.'); return; }
      for (const file of files) { try { const f = parseFeatureMarkdown(await fs.readFile(path.join(dir, file), 'utf8')); console.log(`${f.id}\t${f.status}\t${f.title}`); } catch (error) { console.log(`${file}\t[invalid: ${error.message}]`); } }
      return;
    }
    if (action === 'show') { console.log(renderFeatureMarkdown(await readFeature(requiredFlag('--id'), root))); return; }
    throw new Error('Usage: cac feature list|show --id FEATURE_ID|save --file <draft.md>');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

async function save() {
  const root = projectRoot(), dir = path.join(root, '.continuity');
  if (!(await exists(dir))) { console.error('No .continuity/ found. Run cac init first.'); process.exitCode = 1; return; }
  const feature = validateId(requiredFlag('--feature'), 'Feature ID');
  try { await readFeature(feature, root); } catch (error) { console.error(error.message); process.exitCode = 1; return; }
  const summary = value('--summary'), done = value('--done'), next = value('--next'), blocker = value('--blocker', 'None reported');
  if (!summary && !done && !next && !has('--blocker')) { console.error('Provide at least one of --summary, --done, --next, or --blocker.'); process.exitCode = 1; return; }
  const id = stamp(feature), createdAt = now(), snapshot = { schemaVersion: 2, id, createdAt, projectRoot: root, git: await gitSnapshot(root), note: summary, featureId: feature };
  const localDir = path.join(localProjectDir(root), 'sessions'); await ensureDir(localDir);
  await fs.writeFile(path.join(localDir, `${id}.json`), JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' });
  await ensureDir(sessionDir(root));
  const session = `# Session ${id}\n\n- Created: ${createdAt}\n- Feature: ${feature}\n\n## Summary\n${summary || 'Not provided'}\n\n## Completed\n${done || 'Not provided'}\n\n## Next Steps\n${next || 'Not provided'}\n\n## Blockers\n${blocker}\n\n## Technical Snapshot\nLocal-only snapshot: \`${id}.json\` (stored outside the repository).\n`;
  await fs.writeFile(path.join(sessionDir(root), `${id}.md`), session, { encoding: 'utf8', flag: 'wx' });
  console.log(`Saved Session ${id} for Feature ${feature}.`);
  console.log(`Session record: ${path.join(sessionDir(root), `${id}.md`)}`);
  console.log(`Local technical snapshot: ${path.join(localDir, `${id}.json`)}`);
  console.log('Git was not modified.');
}
async function latestSession(root, featureId = null) {
  const dir = sessionDir(root); if (!(await exists(dir))) return null;
  const files = (await fs.readdir(dir)).filter(x => x.endsWith('.md')).sort().reverse();
  for (const name of files) { const content = await fs.readFile(path.join(dir, name), 'utf8'); if (!featureId || new RegExp(`^- Feature: ${featureId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm').test(content)) return { name, content }; }
  return null;
}
async function resume() {
  const root = projectRoot(), dir = path.join(root, '.continuity');
  if (!(await exists(dir))) { console.error('No .continuity/ found. Run cac init first.'); process.exitCode = 1; return; }
  if (await exists(path.join(dir, 'PROJECT.md'))) console.log(`\n===== PROJECT.md (optional context) =====\n\n${await fs.readFile(path.join(dir, 'PROJECT.md'), 'utf8')}`);
  const featureId = value('--feature');
  if (featureId) {
    const f = await readFeature(featureId, root);
    console.log(`\n===== FEATURE: ${f.id} =====\n\n${renderFeatureMarkdown(f)}`);
    const session = await latestSession(root, f.id);
    if (session) console.log(`\n===== LATEST SESSION FOR ${f.id}: ${session.name} =====\n${session.content}`);
    else console.log(`\nNo previous Session found for Feature ${f.id}.`);
  } else {
    const index = path.join(featureDir(root), 'INDEX.md');
    if (await exists(index)) console.log(`\n===== FEATURE INDEX (discovery only; Feature files are not loaded) =====\n\n${await fs.readFile(index, 'utf8')}`);
    console.log('\nNo global latest Session is selected. Identify the relevant Feature from the task, then run `cac resume --feature FEATURE_ID`.');
  }
  const snaps = await listSnapshots(root); if (snaps.length) console.log(`\nLocal technical snapshots available: ${snaps.length}. Latest: ${snaps[0].id}`);
}
async function listSnapshots(root) {
  const dir = path.join(localProjectDir(root), 'sessions'); if (!(await exists(dir))) return [];
  const files = (await fs.readdir(dir)).filter(x => x.endsWith('.json')).sort().reverse(), out = [];
  for (const file of files) { try { out.push(JSON.parse(await fs.readFile(path.join(dir, file), 'utf8'))); } catch {} } return out;
}
async function recover() {
  const root = projectRoot(), snaps = await listSnapshots(root); if (!snaps.length) { console.log('No local snapshots found.'); return; }
  const chosen = value('--id') ? snaps.find(x => x.id === value('--id')) : snaps[0];
  if (!chosen) { console.error('Snapshot ID not found.'); process.exitCode = 1; return; }
  console.log(`Snapshot ${chosen.id} (${chosen.createdAt})\n${JSON.stringify(chosen, null, 2)}\n\nRecovery is read-only: inspect metadata and use Git/editor tools deliberately. No source files are restored.`);
}
async function status() {
  const root = projectRoot(), dir = path.join(root, '.continuity');
  console.log(`Project: ${root}\nContinuity initialized: ${await exists(dir) ? 'yes' : 'no'}`);
  if (await exists(dir)) {
    const features = await exists(featureDir(root)) ? (await fs.readdir(featureDir(root))).filter(x => /^[a-z0-9][a-z0-9._-]{0,63}\.md$/i.test(x) && x.toLowerCase() !== 'index.md').length : 0;
    const sessions = await exists(sessionDir(root)) ? (await fs.readdir(sessionDir(root))).filter(x => x.endsWith('.md')).length : 0;
    console.log(`Feature records: ${features}\nSession records: ${sessions}\nPROJECT.md: ${await exists(path.join(dir, 'PROJECT.md')) ? 'present' : 'optional / absent'}`);
  }
  const g = runGit(root, ['status', '--short', '--branch']); console.log(`\nGit status:\n${g.ok ? g.stdout : g.stderr || 'Git unavailable'}`);
}
async function sync() {
  const root = projectRoot();
  if (sub === 'status' || !sub) { const r = runGit(root, ['status', '--short', '--branch']); console.log(r.ok ? r.stdout : r.stderr); return; }
  if (sub === 'pull') { const check = runGit(root, ['status', '--porcelain']); if (!check.ok || check.stdout) { console.error('Working tree is not clean. Commit or safely resolve changes before pulling.'); process.exitCode = 1; return; } const r = runGit(root, ['pull', '--ff-only']); console.log(r.stdout || r.stderr); if (!r.ok) process.exitCode = 1; return; }
  if (sub === 'push') { const branch = runGit(root, ['branch', '--show-current']), s = runGit(root, ['status', '--porcelain']); if (!branch.ok || !branch.stdout) { console.error('Cannot determine current branch.'); process.exitCode = 1; return; } if (!s.ok || s.stdout) { console.error('Working tree has uncommitted changes. Commit them explicitly before pushing.'); process.exitCode = 1; return; } const r = runGit(root, ['push', '-u', 'origin', branch.stdout]); console.log(r.stdout || r.stderr); if (!r.ok) process.exitCode = 1; return; }
  if (sub === 'commit') { const msg = value('--message', 'chore: save CAC continuity'); const s = runGit(root, ['status', '--porcelain']); if (!s.ok || !s.stdout) { console.log('No changes to commit.'); return; } const add = runGit(root, ['add', '.continuity']); if (!add.ok) { console.error(add.stderr); process.exitCode = 1; return; } const staged = runGit(root, ['diff', '--cached', '--name-only']), unexpected = staged.stdout.split('\n').filter(Boolean).some(x => !x.startsWith('.continuity/')); if (unexpected) { console.error('Staging includes files outside .continuity; refusing to commit automatically. Review with git status.'); process.exitCode = 1; return; } const c = runGit(root, ['commit', '-m', msg]); console.log(c.stdout || c.stderr); if (!c.ok) process.exitCode = 1; return; }
  console.error('Usage: cac sync [status|commit [--message "..."]|pull|push]'); process.exitCode = 1;
}
async function doctor() {
  const root = projectRoot(); console.log(`Cross-Agent Continuity ${VERSION}\nNode: ${process.version} (${platform()})\nGlobal directory: ${GLOBAL} (${await exists(GLOBAL) ? 'present' : 'not installed'})\nGit: ${runGit(process.cwd(), ['--version']).stdout || 'not found'}\nDetected agents: ${(await detectAgents()).map(x => x.label).join(', ') || 'none'}\nProject root: ${root}\nProject initialized: ${await exists(path.join(root, '.continuity', 'features', 'INDEX.md')) ? 'yes' : 'no'}`);
}
function help() {
  console.log(`Cross-Agent Continuity ${VERSION}\n\nCommands:\n  install [--agent all|claude-code,github-copilot] [--scope user]\n  init [--project-doc]\n  feature list\n  feature show --id FEATURE_ID\n  feature save --file <draft.md>\n  resume [--feature FEATURE_ID]\n  session save --feature FEATURE_ID --summary "..." [--done "..."] [--next "..."] [--blocker "..."]\n  status\n  recover [--id SESSION_ID]\n  sync status|commit|pull|push\n  doctor\n\nFeature Knowledge and current Development State live together in .continuity/features/<feature-id>.md.\nFeature discovery uses .continuity/features/INDEX.md; only selected Feature files are loaded.\nSession records live in .continuity/sessions/. PROJECT.md is optional. There is no global STATE.md or migration workflow.\nGit operations are manual and never run as a side effect of save.`);
}
switch (command) {
  case 'install': await installCommand(); break;
  case 'init': await init(); break;
  case 'session': if (sub === 'save') await save(); else { console.error('Usage: cac session save --feature FEATURE_ID --summary \"...\"'); process.exitCode = 1; } break;
  case 'save': await save(); break;
  case 'resume': await resume(); break;
  case 'recover': await recover(); break;
  case 'feature': await featureCommand(); break;
  case 'status': await status(); break;
  case 'sync': await sync(); break;
  case 'doctor': await doctor(); break;
  case '--version': case '-v': console.log(VERSION); break;
  case 'help': case '--help': case '-h': help(); break;
  default: console.error(`Unknown command: ${command}`); help(); process.exitCode = 1;
}
