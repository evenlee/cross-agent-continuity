import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { install, resolveTargets } from '../src/installer.js';

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cac-installer-test-'));
  const sourceDir = path.join(root, 'source');
  const homeDir = path.join(root, 'home');

  const files = {
    'package.json': JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.1.0'
    }),
    'src/cli.js': '#!/usr/bin/env node\n',
    'src/snapshot-hook.js': '// test hook\n',
    'templates/claude-code/SKILL.md': '---\nname: continuity\ndescription: CAC test skill\n---\n# CAC Skill\n',
    'templates/github-copilot/continuity-instructions.md': '# CAC Copilot\n',
    'templates/github-copilot/skills/continuity/SKILL.md': '---\nname: continuity\ndescription: CAC Copilot skill\n---\n# CAC Copilot Skill\n',
    'protocol/state-schema.json': '{}\n'
  };

  for (const [name, content] of Object.entries(files)) {
    const target = path.join(sourceDir, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content);
  }

  return { root, sourceDir, homeDir };
}

test('all resolves to every supported agent', () => {
  assert.deepEqual(resolveTargets('all'), [
    'claude-code',
    'github-copilot'
  ]);
});

test('explicit agent selection works without agent detection', () => {
  assert.deepEqual(resolveTargets('claude-code'), ['claude-code']);
  assert.deepEqual(resolveTargets('github-copilot'), ['github-copilot']);
});

test('duplicate agent selections are removed', () => {
  assert.deepEqual(
    resolveTargets('claude-code,claude-code'),
    ['claude-code']
  );
});

test('unsupported agent is rejected', () => {
  assert.throws(
    () => resolveTargets('unknown-agent'),
    /Unsupported agent/
  );
});

test('installation deploys package and installs selected agent files', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const result = await install({
    agent: 'all',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.agents, ['claude-code', 'github-copilot']);

  assert.equal(
    await fs.readFile(path.join(result.appDir, 'src/cli.js'), 'utf8'),
    '#!/usr/bin/env node\n'
  );

  assert.equal(
    await fs.readFile(
      path.join(f.homeDir, '.claude/skills/continuity/SKILL.md'),
      'utf8'
    ),
    '---\nname: continuity\ndescription: CAC test skill\n---\n# CAC Skill\n'
  );

  assert.equal(
    await fs.readFile(
      path.join(f.homeDir, '.config/github-copilot/continuity-instructions.md'),
      'utf8'
    ),
    '# CAC Copilot\n'
  );

  assert.equal(
    await fs.readFile(
      path.join(f.homeDir, '.copilot/skills/continuity/SKILL.md'),
      'utf8'
    ),
    '---\nname: continuity\ndescription: CAC Copilot skill\n---\n# CAC Copilot Skill\n'
  );

  const manifest = JSON.parse(
    await fs.readFile(
      path.join(f.homeDir, '.cross-agent-continuity/install.json'),
      'utf8'
    )
  );

  assert.deepEqual(manifest.agents, ['claude-code', 'github-copilot']);
  assert.equal(manifest.version, '0.1.0');
});

test('deployment excludes backup files but keeps source files', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await fs.writeFile(
    path.join(f.sourceDir, 'src/installer.js'),
    '// current installer\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'src/installer.js.bak-20261229'),
    '// old backup\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'src/installer.js.pre-managed-upgrade'),
    '// previous version\n'
  );

  const result = await install({
    agent: 'all',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(
    await fs.readFile(path.join(result.appDir, 'src/installer.js'), 'utf8'),
    '// current installer\n'
  );

  for (const filename of [
    'installer.js.bak-20261229',
    'installer.js.pre-managed-upgrade'
  ]) {
    await assert.rejects(
      fs.access(path.join(result.appDir, 'src', filename)),
      { code: 'ENOENT' }
    );
  }
});

test('reinstallation backs up the previous app and preserves local data', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const first = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const localDir = path.join(
    f.homeDir,
    '.cross-agent-continuity',
    'local',
    'test-project'
  );

  await fs.mkdir(localDir, { recursive: true });
  await fs.writeFile(path.join(localDir, 'checkpoint.json'), '{"saved":true}');

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  const second = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.ok(second.backupDir);
  assert.equal(await fs.readFile(
    path.join(second.backupDir, 'package.json'),
    'utf8'
  ), JSON.stringify({
    name: 'cross-agent-continuity',
    version: '0.1.0'
  }));

  assert.equal(
    await fs.readFile(path.join(localDir, 'checkpoint.json'), 'utf8'),
    '{"saved":true}'
  );

  assert.notEqual(first.appDir, second.backupDir);

  const manifest = JSON.parse(
    await fs.readFile(
      path.join(f.homeDir, '.cross-agent-continuity/install.json'),
      'utf8'
    )
  );

  assert.equal(manifest.version, '0.2.0');
});

test('installation refuses an app directory symlink', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const globalDir = path.join(f.homeDir, '.cross-agent-continuity');
  const appDir = path.join(globalDir, 'app');
  const externalDir = path.join(f.root, 'external-app');

  await fs.mkdir(globalDir, { recursive: true });
  await fs.mkdir(externalDir);
  await fs.writeFile(path.join(externalDir, 'keep.txt'), 'untouched');

  await fs.symlink(externalDir, appDir);

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /non-directory app path/
  );

  assert.equal((await fs.lstat(appDir)).isSymbolicLink(), true);
  assert.equal(
    await fs.readFile(path.join(externalDir, 'keep.txt'), 'utf8'),
    'untouched'
  );
});

test('installation refuses a dangling app directory symlink', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const globalDir = path.join(f.homeDir, '.cross-agent-continuity');
  const appDir = path.join(globalDir, 'app');
  const missingDir = path.join(f.root, 'missing-app');

  await fs.mkdir(globalDir, { recursive: true });
  await fs.symlink(missingDir, appDir);

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /non-directory app path/
  );

  assert.equal((await fs.lstat(appDir)).isSymbolicLink(), true);
  await assert.rejects(fs.access(missingDir), { code: 'ENOENT' });
});

test('invalid scope is rejected', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await assert.rejects(
    install({
      agent: 'all',
      scope: 'project',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /Only --scope user/
  );
});

test('missing required package file is rejected without replacing old app', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const first = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  await fs.rm(path.join(f.sourceDir, 'src/snapshot-hook.js'));

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /Required package file missing/
  );

  assert.equal(
    await fs.readFile(path.join(first.appDir, 'src/snapshot-hook.js'), 'utf8'),
    '// test hook\n'
  );
});

test('failed first installation rolls back deployed app and agent files', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await fs.mkdir(f.homeDir, { recursive: true });

  // Force GitHub Copilot installation to fail after Claude Skill installation.
  await fs.writeFile(path.join(f.homeDir, '.config'), 'not-a-directory');

  await assert.rejects(
    install({
      agent: 'all',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    })
  );

  const globalDir = path.join(f.homeDir, '.cross-agent-continuity');

  assert.equal(
    await fs.access(path.join(globalDir, 'app')).then(() => true).catch(() => false),
    false,
    'Incomplete app deployment should be removed'
  );

  assert.equal(
    await fs.access(path.join(f.homeDir, '.claude/skills/continuity/SKILL.md'))
      .then(() => true).catch(() => false),
    false,
    'Partially installed Skill should be removed'
  );

  assert.equal(
    await fs.access(path.join(globalDir, 'install.json'))
      .then(() => true).catch(() => false),
    false,
    'Incomplete installation manifest should not exist'
  );
});

test('installation preserves existing user agent files', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const skillPath = path.join(
    f.homeDir,
    '.claude/skills/continuity/SKILL.md'
  );

  const copilotPath = path.join(
    f.homeDir,
    '.config/github-copilot/continuity-instructions.md'
  );

  const copilotSkillPath = path.join(
    f.homeDir,
    '.copilot/skills/continuity/SKILL.md'
  );

  await fs.mkdir(path.dirname(skillPath), { recursive: true });
  await fs.mkdir(path.dirname(copilotPath), { recursive: true });

  await fs.writeFile(skillPath, '# My customized Skill\n');
  await fs.writeFile(copilotPath, '# My customized Copilot instructions\n');
  await fs.mkdir(path.dirname(copilotSkillPath), { recursive: true });
  await fs.writeFile(copilotSkillPath, '# My customized Copilot Skill\n');

  await install({
    agent: 'all',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(
    await fs.readFile(skillPath, 'utf8'),
    '# My customized Skill\n'
  );

  assert.equal(
    await fs.readFile(copilotPath, 'utf8'),
    '# My customized Copilot instructions\n'
  );
  assert.equal(
    await fs.readFile(copilotSkillPath, 'utf8'),
    '# My customized Copilot Skill\n'
  );
});

test('failed upgrade restores previous app and manifest', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const first = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const globalDir = path.join(f.homeDir, '.cross-agent-continuity');
  const manifestPath = path.join(globalDir, 'install.json');
  const skillPath = path.join(
    f.homeDir,
    '.claude/skills/continuity/SKILL.md'
  );

  const originalManifest = await fs.readFile(manifestPath, 'utf8');
  const originalSkill = await fs.readFile(skillPath, 'utf8');

  const localCheckpoint = path.join(
    globalDir,
    'local',
    'test-project',
    'checkpoint.json'
  );

  await fs.mkdir(path.dirname(localCheckpoint), { recursive: true });
  await fs.writeFile(localCheckpoint, '{"saved":true}');

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  // Force Copilot installation to fail after the new app is deployed.
  await fs.writeFile(path.join(f.homeDir, '.config'), 'not-a-directory');

  await assert.rejects(
    install({
      agent: 'all',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    })
  );

  const restoredPackage = JSON.parse(
    await fs.readFile(path.join(first.appDir, 'package.json'), 'utf8')
  );

  assert.equal(restoredPackage.version, '0.1.0');

  assert.equal(
    await fs.readFile(manifestPath, 'utf8'),
    originalManifest,
    'Previous installation manifest should be restored'
  );

  assert.equal(
    await fs.readFile(skillPath, 'utf8'),
    originalSkill,
    'Existing user Skill should remain unchanged'
  );

  assert.equal(
    await fs.readFile(localCheckpoint, 'utf8'),
    '{"saved":true}',
    'Local checkpoint should remain untouched'
  );
});

test('reinstallation preserves local data and previous backups', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const first = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const globalDir = path.join(f.homeDir, '.cross-agent-continuity');
  const localDir = path.join(globalDir, 'local');
  const backupsDir = path.join(globalDir, 'backups');

  const checkpoint = path.join(localDir, 'project-a', 'checkpoint.json');

  await fs.mkdir(path.dirname(checkpoint), { recursive: true });
  await fs.writeFile(checkpoint, '{"checkpoint":1}');

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  const second = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.ok(await fs.access(first.appDir).then(() => true).catch(() => false));

  assert.ok(
    await fs.access(second.backupDir).then(() => true).catch(() => false)
  );

  assert.equal(
    await fs.readFile(checkpoint, 'utf8'),
    '{"checkpoint":1}'
  );

  const backups = await fs.readdir(backupsDir);
  assert.ok(backups.length >= 1);
});


test('installation refuses a global directory symlink', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const globalDir = path.join(
    f.homeDir,
    '.cross-agent-continuity'
  );

  const externalDir = path.join(f.root, 'external');
  await fs.mkdir(externalDir, { recursive: true });
  await fs.mkdir(f.homeDir, { recursive: true });
  await fs.symlink(externalDir, globalDir);

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /Refusing to use non-directory or symbolic-link global path/
  );

  assert.equal(
    (await fs.lstat(globalDir)).isSymbolicLink(),
    true
  );

  assert.deepEqual(
    await fs.readdir(externalDir),
    [],
    'External symlink target must remain untouched'
  );
});

test('installation refuses a lock directory symlink', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const globalDir = path.join(
    f.homeDir,
    '.cross-agent-continuity'
  );

  const lockDir = path.join(globalDir, 'install.lock');
  const externalDir = path.join(f.root, 'external-lock');

  await fs.mkdir(globalDir, { recursive: true });
  await fs.mkdir(externalDir, { recursive: true });
  await fs.symlink(externalDir, lockDir);

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /Another CAC installation is running/
  );

  assert.equal(
    (await fs.lstat(lockDir)).isSymbolicLink(),
    true
  );

  assert.deepEqual(
    await fs.readdir(externalDir),
    [],
    'External lock target must remain untouched'
  );
});

test('installation refuses to run when another install lock exists', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const globalDir = path.join(
    f.homeDir,
    '.cross-agent-continuity'
  );

  const lockDir = path.join(globalDir, 'install.lock');

  await fs.mkdir(lockDir, { recursive: true });

  await fs.writeFile(
    path.join(lockDir, 'owner.json'),
    JSON.stringify({
      pid: 12345,
      hostname: 'test-host',
      startedAt: new Date().toISOString()
    })
  );

  await assert.rejects(
    install({
      agent: 'all',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /Another CAC installation is running/
  );

  assert.equal(
    await fs.access(path.join(globalDir, 'app'))
      .then(() => true)
      .catch(() => false),
    false,
    'Installation must not deploy app while lock exists'
  );
});

test('installation releases lock after success', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const lockDir = path.join(
    f.homeDir,
    '.cross-agent-continuity',
    'install.lock'
  );

  assert.equal(
    await fs.access(lockDir).then(() => true).catch(() => false),
    false
  );
});



test('installation releases lock after failure', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await fs.mkdir(f.homeDir, { recursive: true });

  // Force Copilot installation to fail.
  await fs.writeFile(path.join(f.homeDir, '.config'), 'not-a-directory');

  await assert.rejects(
    install({
      agent: 'all',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    })
  );

  const lockDir = path.join(
    f.homeDir,
    '.cross-agent-continuity',
    'install.lock'
  );

  assert.equal(
    await fs.access(lockDir).then(() => true).catch(() => false),
    false,
    'Install lock must be released after installation failure'
  );
});


test('installation creates executable CAC launchers', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const binDir = path.join(f.homeDir, '.local', 'bin');

  const result = await install({
    agent: 'all',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir,
    binDir
  });

  assert.deepEqual(result.launchers, [
    path.join(binDir, 'cac'),
    path.join(binDir, 'cross-agent-continuity')
  ]);

  for (const launcher of result.launchers) {
    const content = await fs.readFile(launcher, 'utf8');
    const stat = await fs.stat(launcher);

    assert.match(content, /Managed by Cross-Agent Continuity/);
    assert.match(content, /app\/src\/cli\.js/);
    assert.equal(stat.mode & 0o777, 0o755);
  }

  const manifest = JSON.parse(
    await fs.readFile(
      path.join(f.homeDir, '.cross-agent-continuity', 'install.json'),
      'utf8'
    )
  );

  assert.deepEqual(manifest.launchers, result.launchers);
});

test('installation refuses to overwrite existing non-CAC launcher and rolls back earlier launcher', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const binDir = path.join(f.homeDir, '.local', 'bin');
  await fs.mkdir(binDir, { recursive: true });

  const conflictingLauncher = path.join(binDir, 'cross-agent-continuity');
  await fs.writeFile(conflictingLauncher, '#!/bin/sh\necho user command\n');

  await assert.rejects(
    install({
      agent: 'all',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir,
      binDir
    }),
    /will not be overwritten/
  );

  assert.equal(
    await fs.readFile(conflictingLauncher, 'utf8'),
    '#!/bin/sh\necho user command\n'
  );

  assert.equal(
    await fs.access(path.join(binDir, 'cac')).then(() => true).catch(() => false),
    false,
    'Earlier CAC launcher should be rolled back'
  );

  assert.equal(
    await fs.access(path.join(f.homeDir, '.cross-agent-continuity', 'app'))
      .then(() => true).catch(() => false),
    false,
    'Application deployment should be rolled back'
  );
});

test('reinstallation updates existing CAC-managed launchers', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const binDir = path.join(f.homeDir, '.local', 'bin');

  await install({
    agent: 'all',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir,
    binDir
  });

  const launcher = path.join(binDir, 'cac');

  await fs.writeFile(
    launcher,
    '#!/bin/sh\n# Managed by Cross-Agent Continuity.\necho old launcher\n'
  );
  await fs.chmod(launcher, 0o700);

  await install({
    agent: 'all',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir,
    binDir
  });

  const content = await fs.readFile(launcher, 'utf8');
  const stat = await fs.stat(launcher);

  assert.match(content, /app\/src\/cli\.js/);
  assert.doesNotMatch(content, /old launcher/);
  assert.equal(stat.mode & 0o777, 0o755);
});


test('failed upgrade restores previous CAC launcher content and permissions', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const binDir = path.join(f.homeDir, '.local', 'bin');

  const first = await install({
    agent: 'all',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir,
    binDir
  });

  const cacLauncher = path.join(binDir, 'cac');
  const conflictingLauncher = path.join(binDir, 'cross-agent-continuity');

  const originalContent =
    '#!/bin/sh\n# Managed by Cross-Agent Continuity.\necho original launcher\n';

  await fs.writeFile(cacLauncher, originalContent);
  await fs.chmod(cacLauncher, 0o700);

  const originalManifest = await fs.readFile(
    path.join(f.homeDir, '.cross-agent-continuity', 'install.json'),
    'utf8'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  await fs.writeFile(
    conflictingLauncher,
    '#!/bin/sh\necho user command\n'
  );

  await assert.rejects(
    install({
      agent: 'all',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir,
      binDir
    }),
    /will not be overwritten/
  );

  assert.equal(
    await fs.readFile(cacLauncher, 'utf8'),
    originalContent,
    'Previous CAC launcher content should be restored'
  );

  assert.equal(
    (await fs.stat(cacLauncher)).mode & 0o777,
    0o700,
    'Previous CAC launcher permissions should be restored'
  );

  assert.equal(
    await fs.readFile(
      path.join(f.homeDir, '.cross-agent-continuity', 'install.json'),
      'utf8'
    ),
    originalManifest,
    'Previous installation manifest should be restored'
  );

  assert.equal(
    JSON.parse(
      await fs.readFile(
        path.join(first.appDir, 'package.json'),
        'utf8'
      )
    ).version,
    '0.1.0',
    'Previous application version should be restored'
  );

  assert.equal(
    await fs.readFile(conflictingLauncher, 'utf8'),
    '#!/bin/sh\necho user command\n',
    'Existing user command should remain untouched'
  );
});

test('upgrade updates CAC-managed Skill when its content is unchanged', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const skillPath = path.join(
    f.homeDir,
    '.claude/skills/continuity/SKILL.md'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'templates/claude-code/SKILL.md'),
    '# CAC Skill v2\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(
    await fs.readFile(skillPath, 'utf8'),
    '# CAC Skill v2\n'
  );

  const manifest = JSON.parse(
    await fs.readFile(
      path.join(f.homeDir, '.cross-agent-continuity/install.json'),
      'utf8'
    )
  );

  assert.match(manifest.managedFiles['claude-code'], /^[a-f0-9]{64}$/);
});

test('upgrade preserves user-modified Skill and stops managing its hash', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const skillPath = path.join(
    f.homeDir,
    '.claude/skills/continuity/SKILL.md'
  );

  await fs.writeFile(skillPath, '# My customized Skill\n');

  await fs.writeFile(
    path.join(f.sourceDir, 'templates/claude-code/SKILL.md'),
    '# CAC Skill v2\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(
    await fs.readFile(skillPath, 'utf8'),
    '# My customized Skill\n'
  );

  const manifest = JSON.parse(
    await fs.readFile(
      path.join(f.homeDir, '.cross-agent-continuity/install.json'),
      'utf8'
    )
  );

  assert.equal(
    Object.hasOwn(manifest.managedFiles, 'claude-code'),
    false
  );
});

test('failed upgrade restores updated Skill and previous manifest', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const skillPath = path.join(
    f.homeDir,
    '.claude/skills/continuity/SKILL.md'
  );

  const manifestPath = path.join(
    f.homeDir,
    '.cross-agent-continuity/install.json'
  );

  const originalSkill = await fs.readFile(skillPath, 'utf8');
  const originalManifest = await fs.readFile(manifestPath, 'utf8');

  await fs.writeFile(
    path.join(f.sourceDir, 'templates/claude-code/SKILL.md'),
    '# CAC Skill v2\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  await fs.mkdir(f.homeDir, { recursive: true });
  await fs.writeFile(path.join(f.homeDir, '.config'), 'not-a-directory');

  await assert.rejects(
    install({
      agent: 'all',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    })
  );

  assert.equal(
    await fs.readFile(skillPath, 'utf8'),
    originalSkill
  );

  assert.equal(
    await fs.readFile(manifestPath, 'utf8'),
    originalManifest
  );
});

test('upgrade updates CAC-managed Copilot instructions', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await install({
    agent: 'github-copilot',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const instructionsPath = path.join(
    f.homeDir,
    '.config/github-copilot/continuity-instructions.md'
  );

  await fs.writeFile(
    path.join(
      f.sourceDir,
      'templates/github-copilot/continuity-instructions.md'
    ),
    '# Copilot Instructions v2\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  await install({
    agent: 'github-copilot',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(
    await fs.readFile(instructionsPath, 'utf8'),
    '# Copilot Instructions v2\n'
  );

  const manifest = JSON.parse(
    await fs.readFile(
      path.join(f.homeDir, '.cross-agent-continuity/install.json'),
      'utf8'
    )
  );

  assert.match(
    manifest.managedFiles['github-copilot'],
    /^[a-f0-9]{64}$/
  );
});

test('installation rejects manifest with invalid managedFiles type', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const first = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const manifestPath = path.join(
    f.homeDir,
    '.cross-agent-continuity',
    'install.json'
  );

  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  manifest.managedFiles = 'unexpected';

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /Invalid managedFiles/
  );

  assert.equal(
    JSON.parse(
      await fs.readFile(path.join(first.appDir, 'package.json'), 'utf8')
    ).version,
    '0.1.0'
  );
});

test('installation rejects manifest with invalid managed file hash', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const first = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const manifestPath = path.join(
    f.homeDir,
    '.cross-agent-continuity',
    'install.json'
  );

  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  manifest.managedFiles['claude-code'] = 'not-a-sha256-hash';

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /Invalid managed file hash/
  );

  assert.equal(
    JSON.parse(
      await fs.readFile(path.join(first.appDir, 'package.json'), 'utf8')
    ).version,
    '0.1.0'
  );
});

test('legacy manifest without managedFiles preserves existing Copilot instructions', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await install({
    agent: 'github-copilot',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const instructionsPath = path.join(
    f.homeDir,
    '.config/github-copilot/continuity-instructions.md'
  );

  const manifestPath = path.join(
    f.homeDir,
    '.cross-agent-continuity/install.json'
  );

  const originalInstructions = await fs.readFile(
    instructionsPath,
    'utf8'
  );

  const manifest = JSON.parse(
    await fs.readFile(manifestPath, 'utf8')
  );

  delete manifest.managedFiles;

  await fs.writeFile(
    manifestPath,
    JSON.stringify(manifest, null, 2) + '\n'
  );

  await fs.writeFile(
    path.join(
      f.sourceDir,
      'templates/github-copilot/continuity-instructions.md'
    ),
    '# Copilot Instructions v2\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  await install({
    agent: 'github-copilot',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(
    await fs.readFile(instructionsPath, 'utf8'),
    originalInstructions
  );
});

test('installation refuses to replace a Skill symlink', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const skillPath = path.join(
    f.homeDir,
    '.claude/skills/continuity/SKILL.md'
  );

  const externalPath = path.join(f.homeDir, 'my-custom-skill.md');

  await fs.writeFile(externalPath, '# My external Skill\n');
  await fs.rm(skillPath);
  await fs.symlink(externalPath, skillPath);

  await fs.writeFile(
    path.join(f.sourceDir, 'templates/claude-code/SKILL.md'),
    '# CAC Skill v2\n'
  );

  await fs.writeFile(
    path.join(f.sourceDir, 'package.json'),
    JSON.stringify({
      name: 'cross-agent-continuity',
      version: '0.2.0'
    })
  );

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /non-regular agent file/
  );

  const stat = await fs.lstat(skillPath);

  assert.equal(stat.isSymbolicLink(), true);
  assert.equal(
    await fs.readFile(externalPath, 'utf8'),
    '# My external Skill\n'
  );
});

test('installation refuses to follow a manifest symlink', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const first = await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  const manifestPath = path.join(
    f.homeDir,
    '.cross-agent-continuity',
    'install.json'
  );

  const externalPath = path.join(f.homeDir, 'external-manifest.json');
  const externalContent = '{"userData":"must remain untouched"}\n';

  await fs.writeFile(externalPath, externalContent);
  await fs.rm(manifestPath);
  await fs.symlink(externalPath, manifestPath);

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir
    }),
    /non-regular manifest/
  );

  const manifestStat = await fs.lstat(manifestPath);

  assert.equal(manifestStat.isSymbolicLink(), true);
  assert.equal(
    await fs.readFile(externalPath, 'utf8'),
    externalContent
  );

  assert.equal(
    JSON.parse(
      await fs.readFile(path.join(first.appDir, 'package.json'), 'utf8')
    ).version,
    '0.1.0'
  );
});

test('installation does not recursively remove a non-empty lock directory', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const globalDir = path.join(
    f.homeDir,
    '.cross-agent-continuity'
  );

  const lockDir = path.join(globalDir, 'install.lock');
  const binDir = path.join(lockDir, 'unexpected');

  await assert.rejects(
    install({
      agent: 'claude-code',
      sourceDir: f.sourceDir,
      homeDir: f.homeDir,
      binDir
    }),
    { code: 'ENOTEMPTY' }
  );

  assert.equal(
    await fs.access(lockDir).then(() => true).catch(() => false),
    true,
    'Non-empty lock directory must be preserved'
  );

  assert.equal(
    await fs.access(path.join(binDir, 'cac')).then(() => true).catch(() => false),
    true,
    'Unexpected directory contents must not be recursively deleted'
  );

  assert.equal(
    await fs.access(path.join(lockDir, 'owner.json')).then(() => true).catch(() => false),
    false,
    'Our owner file should still be cleaned up'
  );
});

test('installation preserves an existing legacy staging directory', async t => {
  const f = await fixture();
  t.after(() => fs.rm(f.root, { recursive: true, force: true }));

  const appDir = path.join(
    f.homeDir,
    '.cross-agent-continuity',
    'app'
  );

  const legacyStagingDir = `${appDir}.staging-${process.pid}`;
  const markerPath = path.join(legacyStagingDir, 'do-not-delete.txt');

  await fs.mkdir(legacyStagingDir, { recursive: true });
  await fs.writeFile(markerPath, 'preserve this directory');

  await install({
    agent: 'claude-code',
    sourceDir: f.sourceDir,
    homeDir: f.homeDir
  });

  assert.equal(
    await fs.readFile(markerPath, 'utf8'),
    'preserve this directory'
  );
});
