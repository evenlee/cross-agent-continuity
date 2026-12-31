import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'src', 'cli.js');

test('help exposes Feature-first commands and version', () => {
  const r = spawnSync(process.execPath, [cli, 'help'], { encoding: 'utf8' });
  assert.equal(r.status, 0); assert.match(r.stdout, /resume \[--feature FEATURE_ID\]/); assert.match(r.stdout, /sessions/); assert.doesNotMatch(r.stdout, /task add|handoff --feature/);
  const v = spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' }); assert.equal(v.stdout.trim(), '0.3.1');
});

test('install command deploys both integrations and the continuity skill', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-cli-install-'));
  try {
    const r = spawnSync(process.execPath, [cli, 'install'], { encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /Installed integrations: Claude Code, GitHub Copilot/);
    const globalDir = path.join(home, '.cross-agent-continuity');
    await fs.access(path.join(globalDir, 'app', 'src', 'cli.js'));
    await fs.access(path.join(home, '.claude', 'skills', 'continuity', 'SKILL.md'));
    await fs.access(path.join(home, '.config', 'github-copilot', 'continuity-instructions.md'));
    const copilotSkill = await fs.readFile(path.join(home, '.copilot', 'skills', 'continuity', 'SKILL.md'), 'utf8');
    assert.match(copilotSkill, /name: continuity/);
    assert.match(copilotSkill, /\/continuity init --global/);
    assert.match(copilotSkill, /do not pass it to the CLI/i);
    assert.match(r.stdout, /GitHub Copilot Skill: .*\.copilot.*skills.*continuity.*SKILL\.md/);
    const manifest = JSON.parse(await fs.readFile(path.join(globalDir, 'install.json'), 'utf8'));
    assert.deepEqual(manifest.agents, ['claude-code', 'github-copilot']);
    assert.equal(manifest.version, '0.3.1');
  } finally { await fs.rm(home, { recursive: true, force: true }); }
});

test('init creates the Feature-first structure and keeps PROJECT.md optional', async () => {
  const project = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-'));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-home-'));
  try {
    const r = spawnSync(process.execPath, [cli, 'init'], { cwd: project, encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    await fs.access(path.join(project, '.continuity', 'features', 'INDEX.md'));
    await fs.access(path.join(project, '.continuity', 'sessions'));
    await assert.rejects(fs.access(path.join(project, '.continuity', 'STATE.md')));
    await assert.rejects(fs.access(path.join(project, '.continuity', 'PROJECT.md')));
    assert.match(r.stdout, /PROJECT.md: skipped/);
  } finally { await fs.rm(project, { recursive: true, force: true }); await fs.rm(home, { recursive: true, force: true }); }
});

test('init --project-doc creates optional template and repeated init preserves it', async () => {
  const project = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-template-'));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-home-'));
  try {
    let r = spawnSync(process.execPath, [cli, 'init', '--project-doc'], { cwd: project, encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    const file = path.join(project, '.continuity', 'PROJECT.md');
    await fs.writeFile(file, '# User-owned project context\n');
    r = spawnSync(process.execPath, [cli, 'init'], { cwd: project, encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.equal(await fs.readFile(file, 'utf8'), '# User-owned project context\n');
  } finally { await fs.rm(project, { recursive: true, force: true }); await fs.rm(home, { recursive: true, force: true }); }
});

test('Agent instructions enforce selective discovery, Feature state, and Session workflow', async () => {
  const claude = await fs.readFile(path.join(root, 'templates', 'claude-code', 'SKILL.md'), 'utf8');
  const copilot = await fs.readFile(path.join(root, 'templates', 'github-copilot', 'continuity-instructions.md'), 'utf8');
  for (const instructions of [claude, copilot]) {
    assert.match(instructions, /Feature Knowledge Discovery/); assert.match(instructions, /Do not load every Feature/);
    assert.match(instructions, /Initialization is lightweight by default/);
    assert.match(instructions, /Do not perform a repository-wide source-code scan/);
    assert.match(instructions, /Optional: global project discovery/);
    assert.match(instructions, /only when the user explicitly requests it/);
    assert.match(instructions, /do not equate every module or folder with a Feature/i);
    assert.match(instructions, /Development State/); assert.match(instructions, /sessions/);
    assert.match(instructions, /PROJECT\.md.*optional/); assert.match(instructions, /cac feature save/);
    assert.match(instructions, /cac session save --feature FEATURE_ID/); assert.match(instructions, /There is no global `STATE\.md`/);
    assert.match(instructions, /JIRA issue key/); assert.match(instructions, /feature-slug/); assert.match(instructions, /lowercase form/);
    assert.match(instructions, /Feature maintenance is proactive/);
    assert.match(instructions, /Before implementation/);
    assert.match(instructions, /During implementation/);
    assert.match(instructions, /At meaningful milestones/);
    assert.match(instructions, /Before ending or handing off a session/);
    assert.match(instructions, /trivial refactor/);
    assert.match(instructions, /bug fix normally updates the affected existing Feature/i);
    assert.match(instructions, /event-driven checks.*not background monitoring/i);
    assert.match(instructions, /inspect available evidence/);
    assert.match(instructions, /save the Session separately afterward/);
  }
});


test('Copilot Skill exposes continuity subcommands and keeps global discovery AI-driven', async () => {
  const skill = await fs.readFile(
    path.join(root, 'templates', 'github-copilot', 'skills', 'continuity', 'SKILL.md'),
    'utf8'
  );
  assert.match(skill, /name: continuity/);
  for (const command of [
    '/continuity init',
    '/continuity init --global',
    '/continuity save',
    '/continuity resume',
    '/continuity status'
  ]) assert.ok(skill.includes(command), `Missing command ${command}`);
  assert.match(skill, /The `--global` option belongs to this Skill workflow/);
  assert.match(skill, /do not pass it to the CLI/i);
  assert.match(skill, /shallow, bounded global project discovery/);
  assert.match(skill, /A module or folder is not automatically a Feature/);
});
