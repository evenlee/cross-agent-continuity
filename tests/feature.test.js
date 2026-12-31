import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(project, 'src', 'cli.js');
async function fixture() {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-feature-'));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-feature-home-'));
  const run = command => spawnSync(process.execPath, [cli, ...command], { cwd, encoding: 'utf8', env: { ...process.env, HOME: home } });
  const init = run(['init']); assert.equal(init.status, 0, init.stderr || init.stdout);
  return { cwd, home, run, cleanup: async () => { await fs.rm(cwd, { recursive: true, force: true }); await fs.rm(home, { recursive: true, force: true }); } };
}
function draft({ id = 'payment', title = 'Payment Processing', status = 'active', keywords = '["payment", "refund", "Shift4"]', body = '# Payment\n\n## Knowledge\nProvider abstraction.\n\n## Development State\n### Current Objective\nImplement refunds.\n### Next Steps\nAdd integration tests.\n### Blockers\nNone.' } = {}) {
  return `---\nid: ${id}\ntitle: ${title}\nstatus: ${status}\nscope: ["src/payments/"]\nrelated_modules: ["src/orders/"]\nrelated_features: ["orders"]\nkeywords: ${keywords}\ndependencies: ["orders"]\nimpacts: ["Confirmed: refund updates payment state"]\ndecisions: ["Use provider abstraction"]\n---\n\n${body}\n`;
}
async function saveFeature(env, content) {
  const file = path.join(env.cwd, 'draft.md'); await fs.writeFile(file, content);
  return env.run(['feature', 'save', '--file', file]);
}

test('init creates Feature Index and sessions, leaves PROJECT optional, and creates no global state', async () => {
  const env = await fixture();
  try {
    const dir = path.join(env.cwd, '.continuity');
    await fs.access(path.join(dir, 'features', 'INDEX.md'));
    await fs.access(path.join(dir, 'sessions'));
    await assert.rejects(fs.access(path.join(dir, 'STATE.md')));
    await assert.rejects(fs.access(path.join(dir, 'PROJECT.md')));
    const config = JSON.parse(await fs.readFile(path.join(dir, 'config.json'), 'utf8'));
    assert.equal(config.version, 3);
  } finally { await env.cleanup(); }
});

test('Feature save validates, persists Knowledge plus Development State, and regenerates lightweight Index', async () => {
  const env = await fixture();
  try {
    let r = await saveFeature(env, draft());
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /Created Feature payment/);
    const file = path.join(env.cwd, '.continuity', 'features', 'payment.md');
    const stored = await fs.readFile(file, 'utf8');
    assert.match(stored, /## Development State/);
    assert.match(stored, /revision: 1/);
    const index = await fs.readFile(path.join(env.cwd, '.continuity', 'features', 'INDEX.md'), 'utf8');
    assert.match(index, /## Payment Processing/);
    assert.match(index, /Keywords: payment, refund, Shift4/);
    assert.match(index, /Related: orders/);
    r = env.run(['feature', 'list']); assert.equal(r.status, 0); assert.match(r.stdout, /payment\tactive\tPayment Processing/);
    r = env.run(['resume']); assert.equal(r.status, 0); assert.match(r.stdout, /FEATURE INDEX/); assert.doesNotMatch(r.stdout, /## Development State/);
    r = env.run(['resume', '--feature', 'payment']); assert.equal(r.status, 0); assert.match(r.stdout, /FEATURE: payment/); assert.match(r.stdout, /## Development State/);
  } finally { await env.cleanup(); }
});

test('Feature update preserves created timestamp and increments revision', async () => {
  const env = await fixture();
  try {
    let r = await saveFeature(env, draft()); assert.equal(r.status, 0, r.stderr || r.stdout);
    const file = path.join(env.cwd, '.continuity', 'features', 'payment.md');
    const before = await fs.readFile(file, 'utf8'); const created = before.match(/^created: (.*)$/m)?.[1];
    r = await saveFeature(env, draft({ title: 'Payment and Refunds', status: 'completed' })); assert.equal(r.status, 0, r.stderr || r.stdout);
    const after = await fs.readFile(file, 'utf8');
    assert.match(after, /title: Payment and Refunds/); assert.match(after, /status: completed/); assert.match(after, /revision: 2/);
    assert.match(after, new RegExp(`^created: ${created.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  } finally { await env.cleanup(); }
});

test('same-Feature lock prevents concurrent writes', async () => {
  const env = await fixture();
  try {
    const dir = path.join(env.cwd, '.continuity', 'features'); await fs.mkdir(path.join(dir, '.payment.lock'));
    const r = await saveFeature(env, draft()); assert.notEqual(r.status, 0); assert.match(r.stderr, /being updated by another process/);
  } finally { await env.cleanup(); }
});

test('Session save requires a known Feature and writes per-conversation history separately', async () => {
  const env = await fixture();
  try {
    let r = await saveFeature(env, draft()); assert.equal(r.status, 0, r.stderr || r.stdout);
    r = env.run(['session', 'save', '--feature', 'payment', '--summary', 'Implemented refund endpoint', '--done', 'Added endpoint', '--next', 'Add integration tests']);
    assert.equal(r.status, 0, r.stderr || r.stdout); assert.match(r.stdout, /Saved Session .* for Feature payment/);
    const sessions = path.join(env.cwd, '.continuity', 'sessions'); const files = (await fs.readdir(sessions)).filter(x => x.endsWith('.md'));
    assert.equal(files.length, 1); const content = await fs.readFile(path.join(sessions, files[0]), 'utf8');
    assert.match(content, /Feature: payment/); assert.match(content, /Implemented refund endpoint/);
    const localRoot = path.join(env.home, '.cross-agent-continuity', 'local'); const key = await fs.readdir(localRoot);
    assert.equal((await fs.readdir(path.join(localRoot, key[0], 'sessions'))).filter(x => x.endsWith('.json')).length, 1);
    r = env.run(['resume', '--feature', 'payment']); assert.equal(r.status, 0); assert.match(r.stdout, /LATEST SESSION FOR payment/);
  } finally { await env.cleanup(); }
});

test('Feature IDs and statuses are validated without legacy JSON workflows', async () => {
  const env = await fixture();
  try {
    let r = await saveFeature(env, draft({ id: '../escape' })); assert.notEqual(r.status, 0); assert.match(r.stderr, /Feature ID must be/);
    r = await saveFeature(env, draft({ status: 'archived' })); assert.notEqual(r.status, 0); assert.match(r.stderr, /Invalid Feature status/);
    r = env.run(['task', 'add', '--feature', 'x']); assert.notEqual(r.status, 0);
    r = env.run(['handoff', '--feature', 'x']); assert.notEqual(r.status, 0);
  } finally { await env.cleanup(); }
});


test('JIRA-backed Feature IDs are normalized to lowercase and JIRA tickets appear in the Index', async () => {
  const env = await fixture();
  try {
    const content = draft({ id: 'ABC-123', title: 'Payment Refund' }).replace('decisions: ["Use provider abstraction"]', 'decisions: ["Use provider abstraction"]\njira_tickets: ["ABC-123", "ABC-124"]');
    const r = await saveFeature(env, content);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    await fs.access(path.join(env.cwd, '.continuity', 'features', 'abc-123.md'));
    const featureFiles = await fs.readdir(
    path.join(env.cwd, '.continuity', 'features'));
    assert.ok(featureFiles.includes('abc-123.md'));
    assert.ok(!featureFiles.includes('ABC-123.md'));
    const stored = await fs.readFile(path.join(env.cwd, '.continuity', 'features', 'abc-123.md'), 'utf8');
    assert.match(stored, /id: abc-123/);
    assert.match(stored, /jira_tickets: \["ABC-123","ABC-124"\]/);
    const index = await fs.readFile(path.join(env.cwd, '.continuity', 'features', 'INDEX.md'), 'utf8');
    assert.match(index, /JIRA: ABC-123, ABC-124/);
  } finally { await env.cleanup(); }
});

test('Session filenames include second-precision UTC timestamp, Feature slug, and unique suffix', async () => {
  const env = await fixture();
  try {
    const r = await saveFeature(env, draft({ id: 'ABC-123', title: 'Payment Refund' }));
    assert.equal(r.status, 0, r.stderr || r.stdout);
    for (let i = 0; i < 2; i++) {
      const saved = env.run(['session', 'save', '--feature', 'abc-123', '--summary', `Session ${i + 1}`]);
      assert.equal(saved.status, 0, saved.stderr || saved.stdout);
    }
    const dir = path.join(env.cwd, '.continuity', 'sessions');
    const files = (await fs.readdir(dir)).filter(x => x.endsWith('.md')).sort();
    assert.equal(files.length, 2);
    for (const file of files) assert.match(file, /^\d{8}T\d{6}Z-abc-123-[a-f0-9]{8}\.md$/);
    assert.notEqual(files[0], files[1]);
    const content = await fs.readFile(path.join(dir, files[0]), 'utf8');
    assert.match(content, /Feature: abc-123/);
    const noGlobalLatest = env.run(['resume']);
    assert.equal(noGlobalLatest.status, 0, noGlobalLatest.stderr || noGlobalLatest.stdout);
    assert.match(noGlobalLatest.stdout, /No global latest Session is selected/);
    assert.doesNotMatch(noGlobalLatest.stdout, /LATEST SESSION \(/);
  } finally { await env.cleanup(); }
});
