import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(project, 'src', 'cli.js');

async function runInProject(args) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-feature-'));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-feature-home-'));
  const run = (command) => spawnSync(process.execPath, [cli, ...command], {
    cwd, encoding: 'utf8', env: { ...process.env, HOME: home }
  });
  try {
    const init = run(['init']);
    assert.equal(init.status, 0, init.stderr || init.stdout);
    return { cwd, home, run, cleanup: async () => {
      await fs.rm(cwd, { recursive: true, force: true });
      await fs.rm(home, { recursive: true, force: true });
    } };
  } catch (error) {
    await fs.rm(cwd, { recursive: true, force: true });
    await fs.rm(home, { recursive: true, force: true });
    throw error;
  }
}

test('feature lifecycle supports independent tasks and explicit handoff', async () => {
  const env = await runInProject([]);
  try {
    let r = env.run(['feature', 'create', '--id', 'checkout-v2', '--title', 'Checkout v2', '--owner', 'Feature Owner',
      '--goal', 'Deliver checkout', '--acceptance', 'Payment succeeds\nReceipt is generated', '--next', 'Review API']);
    assert.equal(r.status, 0, r.stderr || r.stdout);

    r = env.run(['task', 'add', '--feature', 'checkout-v2', '--id', 'api', '--title', 'Checkout API',
      '--owner', 'Agent A', '--files', 'src/api.js,tests/api.test.js']);
    assert.equal(r.status, 0, r.stderr || r.stdout);

    r = env.run(['task', 'update', '--feature', 'checkout-v2', '--id', 'api', '--status', 'in_progress', '--next', 'Add tests']);
    assert.equal(r.status, 0, r.stderr || r.stdout);

    r = env.run(['handoff', '--feature', 'checkout-v2', '--task', 'api', '--to', 'Agent B',
      '--summary', 'Transfer API task', '--done', 'Endpoint implemented', '--next', 'Run integration tests']);
    assert.equal(r.status, 0, r.stderr || r.stdout);

    const featurePath = path.join(env.cwd, '.continuity', 'features', 'checkout-v2.json');
    const feature = JSON.parse(await fs.readFile(featurePath, 'utf8'));
    assert.equal(feature.status, 'planned');
    assert.equal(feature.owner, 'Feature Owner');
    assert.deepEqual(feature.acceptanceCriteria, ['Payment succeeds', 'Receipt is generated']);
    assert.equal(feature.tasks[0].owner, 'Agent B');
    assert.equal(feature.tasks[0].status, 'in_progress');
    assert.equal(feature.handoffs.length, 1);
    assert.equal(feature.handoffs[0].from, 'Agent A');
    assert.equal(feature.handoffs[0].to, 'Agent B');
    assert.equal(feature.handoffs[0].taskId, 'api');

    r = env.run(['feature', 'update', '--id', 'checkout-v2', '--status', 'active', '--next', 'Integrate UI']);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    r = env.run(['feature', 'show', '--id', 'checkout-v2']);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /"status": "active"/);
    r = env.run(['feature', 'list']);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /checkout-v2\tactive\tFeature Owner\tCheckout v2/);
    r = env.run(['resume']);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /===== FEATURES \(1\) =====/);
    assert.match(r.stdout, /checkout-v2\tactive\tFeature Owner\tCheckout v2/);
  } finally {
    await env.cleanup();
  }
});

test('feature IDs and statuses are validated', async () => {
  const env = await runInProject([]);
  try {
    let r = env.run(['feature', 'create', '--id', '../escape', '--title', 'Bad', '--owner', 'A', '--goal', 'Bad']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Feature ID must be/);

    r = env.run(['feature', 'create', '--id', 'f1', '--title', 'Feature', '--owner', 'A', '--goal', 'Goal']);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    r = env.run(['feature', 'update', '--id', 'f1', '--status', 'unknown']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Invalid feature status/);
  } finally {
    await env.cleanup();
  }
});

test('feature updates fail safely when a same-feature lock exists', async () => {
  const env = await runInProject([]);
  try {
    let r = env.run(['feature', 'create', '--id', 'f1', '--title', 'Feature', '--owner', 'A', '--goal', 'Goal']);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    const lock = path.join(env.cwd, '.continuity', 'features', '.f1.lock');
    await fs.mkdir(lock);
    r = env.run(['feature', 'update', '--id', 'f1', '--status', 'active']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /being updated by another process/);
  } finally {
    await env.cleanup();
  }
});


test('rapid successive saves create distinct semantic and local snapshots', async () => {
  const env = await runInProject([]);
  try {
    let r = env.run(['save', '--summary', 'First checkpoint']);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    r = env.run(['save', '--summary', 'Second checkpoint']);
    assert.equal(r.status, 0, r.stderr || r.stdout);

    const semantic = (await fs.readdir(path.join(env.cwd, '.continuity', 'checkpoints'))).filter(x => x.endsWith('.md'));
    assert.equal(semantic.length, 2);

    const localRoot = path.join(env.home, '.cross-agent-continuity', 'local');
    const projectKeys = await fs.readdir(localRoot);
    const local = (await fs.readdir(path.join(localRoot, projectKeys[0], 'checkpoints'))).filter(x => x.endsWith('.json'));
    assert.equal(local.length, 2);
  } finally {
    await env.cleanup();
  }
});
