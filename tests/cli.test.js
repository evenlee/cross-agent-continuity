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
  assert.equal(r.stdout.trim(), '0.1.0');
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
