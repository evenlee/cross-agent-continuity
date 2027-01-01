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
  const v = spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' }); assert.equal(v.stdout.trim(), '0.3.2');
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
    const manifest = JSON.parse(await fs.readFile(path.join(globalDir, 'install.json'), 'utf8'));
    assert.deepEqual(manifest.agents, ['claude-code', 'github-copilot']);
    assert.equal(manifest.version, '0.3.2');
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
    assert.match(instructions, /Development History/); assert.match(instructions, /Do not create a `Development State` section/); assert.match(instructions, /sessions/);
    assert.match(instructions, /PROJECT\.md.*optional/); assert.match(instructions, /cac feature save/);
    assert.match(instructions, /cac session save --feature/); assert.match(instructions, /There is no global `STATE\.md`/);
    assert.match(instructions, /JIRA is optional/); assert.match(instructions, /feature-slug/); assert.match(instructions, /JIRA key is used for filename identification only/);
    assert.match(instructions, /The agent should also proactively update Development History/);
    assert.match(instructions, /Do not create or update a history entry while a task is still in progress/);
    assert.match(instructions, /When the user invokes `\/continuity save`/);
    assert.match(instructions, /do not close or end the current Session/i);
  }
});
