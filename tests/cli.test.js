import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'src', 'cli.js');
test('help prints supported commands', () => {
  const r = spawnSync(process.execPath, [cli, 'help'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /resume/);
  assert.match(r.stdout, /sync/);
});
test('version is available', () => {
  const r = spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' });
  assert.equal(r.stdout.trim(), '0.1.2');
});

test('install command deploys all integrations in an isolated home', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-cli-install-'));

  try {
    const r = spawnSync(process.execPath, [cli, 'install'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        HOME: home
      }
    });

    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /Installed integrations: Claude Code, GitHub Copilot/);
    assert.match(r.stdout, /Detected before installation: none/);

    const globalDir = path.join(home, '.cross-agent-continuity');

    await fs.access(path.join(globalDir, 'app', 'src', 'cli.js'));
    await fs.access(path.join(home, '.claude', 'skills', 'continuity', 'SKILL.md'));
    await fs.access(path.join(home, '.config', 'github-copilot', 'continuity-instructions.md'));

    const manifest = JSON.parse(
      await fs.readFile(path.join(globalDir, 'install.json'), 'utf8')
    );

    assert.deepEqual(manifest.agents, ['claude-code', 'github-copilot']);
  } finally {
    await fs.rm(home, { recursive: true, force: true });
  }
});


test('init skips optional PROJECT.md by default and creates STATE.md', async () => {
  const project = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-optional-'));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-optional-home-'));
  try {
    const r = spawnSync(process.execPath, [cli, 'init'], { cwd: project, encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    await fs.access(path.join(project, '.continuity', 'STATE.md'));
    await assert.rejects(fs.access(path.join(project, '.continuity', 'PROJECT.md')));
    assert.match(r.stdout, /PROJECT.md: skipped/);
  } finally {
    await fs.rm(project, { recursive: true, force: true });
    await fs.rm(home, { recursive: true, force: true });
  }
});

test('init --project-doc creates the legacy structured PROJECT.md template', async () => {
  const project = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-template-'));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-home-'));
  try {
    const r = spawnSync(process.execPath, [cli, 'init', '--project-doc'], { cwd: project, encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    const projectMemory = await fs.readFile(path.join(project, '.continuity', 'PROJECT.md'), 'utf8');
    for (const heading of ['## 1. Project Goal','## 2. Architecture','## 3. Tech Stack','## 4. Development Rules','## 5. Important Constraints','## 6. Key Decisions']) assert.ok(projectMemory.includes(heading), `Missing heading: ${heading}`);
  } finally {
    await fs.rm(project, { recursive: true, force: true });
    await fs.rm(home, { recursive: true, force: true });
  }
});

test('repeated init preserves user-edited PROJECT.md', async () => {
  const project = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-preserve-'));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-init-preserve-home-'));

  try {
    const runInit = () => spawnSync(process.execPath, [cli, 'init'], {
      cwd: project,
      encoding: 'utf8',
      env: { ...process.env, HOME: home }
    });

    const first = spawnSync(process.execPath, [cli, 'init', '--project-doc'], { cwd: project, encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.equal(first.status, 0, first.stderr || first.stdout);
    const projectPath = path.join(project, '.continuity', 'PROJECT.md');
    await fs.writeFile(projectPath, '# My custom project memory\n\nKeep this exact content.\n');

    const second = runInit();
    assert.equal(second.status, 0, second.stderr || second.stdout);
    assert.equal(
      await fs.readFile(projectPath, 'utf8'),
      '# My custom project memory\n\nKeep this exact content.\n'
    );
  } finally {
    await fs.rm(project, { recursive: true, force: true });
    await fs.rm(home, { recursive: true, force: true });
  }
});

test('agent instructions require AI-generated checkpoint fields', async () => {
  const claude = await fs.readFile(path.join(root, 'templates', 'claude-code', 'SKILL.md'), 'utf8');
  const copilot = await fs.readFile(path.join(root, 'templates', 'github-copilot', 'continuity-instructions.md'), 'utf8');

  for (const instructions of [claude, copilot]) {
    assert.match(instructions, /AI-generated checkpoint workflow|AI agent/);
    assert.match(instructions, /Summary/);
    assert.match(instructions, /Blocker/);
    assert.match(instructions, /cac save --summary/);
    assert.match(instructions, /should not have to compose|Do not ask the user/);
    assert.match(instructions, /PROJECT\.md.*is optional/);
    assert.match(instructions, /cac feature update/);
  }
});
