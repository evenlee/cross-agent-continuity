import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const SUPPORTED_AGENTS = ['claude-code', 'github-copilot'];

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function atomicWriteFile(target, content, expectedStat) {
  const temporary = `${target}.tmp-${process.pid}-${crypto.randomUUID()}`;

  try {
    await fs.writeFile(temporary, content, {
      flag: 'wx',
      mode: 0o600
    });

    let currentStat = null;

    try {
      currentStat = await fs.lstat(target);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    if (expectedStat === null) {
      if (currentStat) {
        throw new Error(`File appeared during installation: ${target}`);
      }
    } else {
      if (
        !currentStat ||
        !currentStat.isFile() ||
        currentStat.isSymbolicLink() ||
        currentStat.dev !== expectedStat.dev ||
        currentStat.ino !== expectedStat.ino
      ) {
        throw new Error(`File changed during installation: ${target}`);
      }
    }

    await fs.rename(temporary, target);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}


const LAUNCHER_MARKER = '# Managed by Cross-Agent Continuity.';

function launcherContent() {
  return [
    '#!/bin/sh',
    LAUNCHER_MARKER,
    'exec node "$HOME/.cross-agent-continuity/app/src/cli.js" "$@"',
    ''
  ].join('\n');
}

function getLauncherNames() {
  return ['cac', 'cross-agent-continuity'];
}

async function installLauncher(binDir, name) {
  await fs.mkdir(binDir, { recursive: true });

  const target = path.join(binDir, name);
  let previous = null;

  try {
    const stat = await fs.lstat(target);

    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error(`Refusing to replace non-regular launcher: ${target}`);
    }

    const content = await fs.readFile(target, 'utf8');

    if (!content.includes(LAUNCHER_MARKER)) {
      throw new Error(
        `A non-CAC file already exists at ${target}. It will not be overwritten.`
      );
    }

    previous = {
      content: await fs.readFile(target),
      mode: stat.mode & 0o777
    };
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  const temporary = `${target}.tmp-${process.pid}-${Date.now()}`;

  try {
    await fs.writeFile(temporary, launcherContent(), {
      flag: 'wx',
      mode: 0o755
    });

    await fs.chmod(temporary, 0o755);
    await fs.rename(temporary, target);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => { });
    throw error;
  }

  return {
    path: target,
    previous
  };
}

async function rollbackLauncher(change) {
  if (change.previous) {
    const temporary = `${change.path}.rollback-${process.pid}-${Date.now()}`;

    try {
      await fs.writeFile(temporary, change.previous.content, {
        flag: 'wx',
        mode: change.previous.mode
      });

      await fs.chmod(temporary, change.previous.mode);
      await fs.rename(temporary, change.path);
    } catch (error) {
      await fs.rm(temporary, { force: true }).catch(() => { });
      throw error;
    }
  } else {
    await fs.rm(change.path, { force: true });
  }
}


export function resolveTargets(agent = 'all') {
  if (agent === 'all') return [...SUPPORTED_AGENTS];

  const requested = agent.split(',').map(x => x.trim()).filter(Boolean);
  const invalid = requested.filter(x => !SUPPORTED_AGENTS.includes(x));

  if (invalid.length) {
    throw new Error(`Unsupported agent: ${invalid.join(', ')}`);
  }

  return [...new Set(requested)];
}

async function deployPackage(sourceDir, appDir, backupsDir) {
  const stagingDir = `${appDir}.staging-${process.pid}-${crypto.randomUUID()}`;
  const backupDir = path.join(backupsDir, `app-${timestamp()}-${crypto.randomUUID()}`);

  let previousAppStat = null;

  try {
    previousAppStat = await fs.lstat(appDir);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  if (
    previousAppStat &&
    (!previousAppStat.isDirectory() || previousAppStat.isSymbolicLink())
  ) {
    throw new Error(`Refusing to replace non-directory app path: ${appDir}`);
  }

  const hadPrevious = previousAppStat !== null;

  await fs.mkdir(stagingDir);

  try {
    await fs.cp(sourceDir, stagingDir, {
      recursive: true,
      filter(source) {
        const relative = path.relative(sourceDir, source);
        const parts = relative.split(path.sep);
        const basename = path.basename(source);

        const excludedDirectory = parts.some(part =>
          ['.git', 'node_modules', 'tests', '.continuity'].includes(part)
        );

        const backupFile =
          /\.bak(?:-|$)/.test(basename) ||
          /\.pre-[^/]+$/.test(basename);

        return !excludedDirectory &&
          !backupFile &&
          !source.endsWith('.tgz');
      }
    });

    for (const required of [
      'package.json',
      'src/cli.js',
      'src/snapshot-hook.js',
      'templates/claude-code/SKILL.md',
      'templates/github-copilot/continuity-instructions.md',
      'templates/github-copilot/skills/continuity/SKILL.md'
    ]) {
      if (!(await exists(path.join(stagingDir, required)))) {
        throw new Error(`Required package file missing: ${required}`);
      }
    }

    if (hadPrevious) {
      await fs.rename(appDir, backupDir);
    }

    try {
      await fs.rename(stagingDir, appDir);
    } catch (deploymentError) {
      if (hadPrevious) {
        try {
          await fs.rename(backupDir, appDir);
        } catch (restoreError) {
          throw new AggregateError(
            [deploymentError, restoreError],
            'Deployment failed and the previous app could not be restored.'
          );
        }
      }

      throw deploymentError;
    }

    const deployedAppStat = await fs.lstat(appDir);

    if (
      !deployedAppStat.isDirectory() ||
      deployedAppStat.isSymbolicLink()
    ) {
      throw new Error(
        `Deployed app path is not a regular directory: ${appDir}`
      );
    }

    return {
      backupDir: hadPrevious ? backupDir : null,
      appIdentity: {
        dev: deployedAppStat.dev,
        ino: deployedAppStat.ino
      }
    };
  } catch (error) {
    try {
      await fs.rm(stagingDir, { recursive: true, force: true });
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        'Deployment failed and staging cleanup was incomplete.'
      );
    }

    throw error;
  }
}

async function fileHash(target) {
  const content = await fs.readFile(target);
  return crypto.createHash('sha256').update(content).digest('hex');
}

async function installManagedFile(source, target, previousManagedHash = null) {
  await fs.mkdir(path.dirname(target), { recursive: true });

  const sourceContent = await fs.readFile(source);

  let targetStat = null;

  try {
    targetStat = await fs.lstat(target);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  if (targetStat && (!targetStat.isFile() || targetStat.isSymbolicLink())) {
    throw new Error(`Refusing to replace non-regular agent file: ${target}`);
  }

  if (!targetStat) {
    const temporary = `${target}.tmp-${process.pid}-${crypto.randomUUID()}`;

    try {
      await fs.writeFile(temporary, sourceContent, {
        flag: 'wx',
        mode: 0o644
      });

      const appeared = await fs.lstat(target).then(() => true).catch(error => {
        if (error.code === 'ENOENT') return false;
        throw error;
      });

      if (appeared) {
        throw new Error(`Agent file appeared during installation: ${target}`);
      }

      await fs.rename(temporary, target);
    } catch (error) {
      await fs.rm(temporary, { force: true }).catch(() => {});
      throw error;
    }

    return {
      path: target,
      action: 'created',
      hash: crypto.createHash('sha256').update(sourceContent).digest('hex')
    };
  }

  // Legacy or untracked files are preserved.
  if (!previousManagedHash) {
    return { path: target, action: 'preserved', hash: null };
  }

  const currentContent = await fs.readFile(target);
  const currentHash = crypto.createHash('sha256')
    .update(currentContent)
    .digest('hex');

  if (currentHash !== previousManagedHash) {
    return { path: target, action: 'preserved', hash: null };
  }

  const previous = {
    content: currentContent,
    mode: targetStat.mode & 0o777
  };

  const temporary = `${target}.tmp-${process.pid}-${crypto.randomUUID()}`;

  try {
    await fs.writeFile(temporary, sourceContent, {
      flag: 'wx',
      mode: previous.mode
    });

    await fs.chmod(temporary, previous.mode);

    // Recheck immediately before replacement to avoid overwriting a
    // file that was changed or replaced while the update was prepared.
    const latestStat = await fs.lstat(target);

    if (!latestStat.isFile() || latestStat.isSymbolicLink()) {
      throw new Error(`Refusing to replace non-regular agent file: ${target}`);
    }

    const latestContent = await fs.readFile(target);
    const latestHash = crypto.createHash('sha256')
      .update(latestContent)
      .digest('hex');

    if (latestHash !== previousManagedHash) {
      throw new Error(`Agent file changed during installation: ${target}`);
    }

    await fs.rename(temporary, target);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }

  return {
    path: target,
    action: 'updated',
    previous,
    hash: crypto.createHash('sha256').update(sourceContent).digest('hex')
  };
}

async function rollbackInstalledFile(change) {
  if (change.action === 'created') {
    await fs.rm(change.path, { force: true });
    return;
  }

  if (change.action === 'updated') {
    const temporary = `${change.path}.rollback-${process.pid}-${Date.now()}`;

    try {
      await fs.writeFile(temporary, change.previous.content, {
        flag: 'wx',
        mode: change.previous.mode
      });

      await fs.chmod(temporary, change.previous.mode);
      await fs.rename(temporary, change.path);
    } catch (error) {
      await fs.rm(temporary, { force: true }).catch(() => {});
      throw error;
    }
  }
}

async function installSkill(sourceDir, homeDir, previousManagedHash) {
  const source = path.join(sourceDir, 'templates', 'claude-code', 'SKILL.md');
  const target = path.join(homeDir, '.claude', 'skills', 'continuity', 'SKILL.md');
  return installManagedFile(source, target, previousManagedHash);
}

async function installCopilotSkill(sourceDir, homeDir, previousManagedHash) {
  const source = path.join(
    sourceDir,
    'templates',
    'github-copilot',
    'skills',
    'continuity',
    'SKILL.md'
  );

  const target = path.join(
    homeDir,
    '.copilot',
    'skills',
    'continuity',
    'SKILL.md'
  );

  return installManagedFile(source, target, previousManagedHash);
}

async function installCopilotInstructions(sourceDir, homeDir, previousManagedHash) {
  const source = path.join(
    sourceDir,
    'templates',
    'github-copilot',
    'continuity-instructions.md'
  );

  const target = path.join(
    homeDir,
    '.config',
    'github-copilot',
    'continuity-instructions.md'
  );

  return installManagedFile(source, target, previousManagedHash);
}

function validatePreviousManifest(data, manifestPath) {
  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error(`Invalid installation manifest structure: ${manifestPath}`);
  }

  // Older manifests did not contain managedFiles.
  if (!Object.hasOwn(data, 'managedFiles')) {
    return {};
  }

  const managedFiles = data.managedFiles;

  if (
    managedFiles === null ||
    typeof managedFiles !== 'object' ||
    Array.isArray(managedFiles)
  ) {
    throw new Error(`Invalid managedFiles in installation manifest: ${manifestPath}`);
  }

  for (const [agent, hash] of Object.entries(managedFiles)) {
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/i.test(hash)) {
      throw new Error(
        `Invalid managed file hash for ${agent} in installation manifest: ${manifestPath}`
      );
    }
  }

  return managedFiles;
}

async function installUnlocked({
  agent = 'all',
  scope = 'user',
  sourceDir,
  homeDir = os.homedir(),
  binDir = path.join(homeDir, '.local', 'bin')
} = {}) {
  if (scope !== 'user') {
    throw new Error('Only --scope user is currently supported.');
  }

  if (!sourceDir) {
    throw new Error('sourceDir is required.');
  }

  const source = path.resolve(sourceDir);

  if (!(await exists(path.join(source, 'package.json')))) {
    throw new Error(`Invalid package directory: ${source}`);
  }

  const targets = resolveTargets(agent);
  const globalDir = path.join(homeDir, '.cross-agent-continuity');
  const appDir = path.join(globalDir, 'app');
  const localDir = path.join(globalDir, 'local');
  const backupsDir = path.join(globalDir, 'backups');
  const manifestPath = path.join(globalDir, 'install.json');

  await fs.mkdir(localDir, { recursive: true });
  await fs.mkdir(backupsDir, { recursive: true });

  let previousManifestStat = null;

  try {
    previousManifestStat = await fs.lstat(manifestPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  if (
    previousManifestStat &&
    (!previousManifestStat.isFile() || previousManifestStat.isSymbolicLink())
  ) {
    throw new Error(`Refusing to replace non-regular manifest: ${manifestPath}`);
  }

  const previousManifestExists = previousManifestStat !== null;
  const previousManifest = previousManifestExists
    ? await fs.readFile(manifestPath)
    : null;

  const previousManifestData = previousManifestExists
    ? JSON.parse(previousManifest.toString('utf8'))
    : {};

  const previousManagedFiles = validatePreviousManifest(
    previousManifestData,
    manifestPath
  );
  const managedFiles = { ...previousManagedFiles };

  const hadPreviousApp = await exists(appDir);

  const deployment = await deployPackage(
    source,
    appDir,
    backupsDir
  );

  const installedFiles = [];
  const launcherChanges = [];
  const agentFileChanges = [];

  try {
    for (const target of targets) {
      let result;

      if (target === 'claude-code') {
        result = await installSkill(
          appDir,
          homeDir,
          previousManagedFiles['claude-code']
        );
      }

      if (target === 'github-copilot') {
        const copilotFiles = [
          {
            key: 'github-copilot',
            install: () => installCopilotInstructions(
              appDir,
              homeDir,
              previousManagedFiles['github-copilot']
            )
          },
          {
            key: 'github-copilot-skill',
            install: () => installCopilotSkill(
              appDir,
              homeDir,
              previousManagedFiles['github-copilot-skill']
            )
          }
        ];

        for (const file of copilotFiles) {
          const fileResult = await file.install();
          agentFileChanges.push(fileResult);
          if (fileResult.action === 'created' || fileResult.action === 'updated') {
            managedFiles[file.key] = fileResult.hash;
          } else {
            delete managedFiles[file.key];
          }
        }
        continue;
      }

      if (result) {
        agentFileChanges.push(result);

        if (result.action === 'created' || result.action === 'updated') {
          managedFiles[target] = result.hash;
        } else {
          delete managedFiles[target];
        }
      }
    }

    for (const name of getLauncherNames()) {
      const change = await installLauncher(binDir, name);
      launcherChanges.push(change);
    }

    const packageInfo = JSON.parse(
      await fs.readFile(path.join(appDir, 'package.json'), 'utf8')
    );

    const manifest = {
      version: packageInfo.version,
      installedAt: new Date().toISOString(),
      scope,
      agents: targets,
      appDir,
      binDir,
      launchers: launcherChanges.map(change => change.path),
      managedFiles,
      backupDir: deployment.backupDir
    };

    await atomicWriteFile(
      manifestPath,
      JSON.stringify(manifest, null, 2) + '\n',
      previousManifestStat
    );

    return {
      success: true,
      globalDir,
      appDir,
      agents: targets,
      installedFiles,
      backupDir: deployment.backupDir,
      binDir,
      launchers: launcherChanges.map(change => change.path),
    };
  } catch (error) {

    const rollbackErrors = [];

    for (const change of launcherChanges.reverse()) {
      try {
        await rollbackLauncher(change);
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    // Restore agent files changed by this installation attempt.
    for (const change of agentFileChanges.reverse()) {
      try {
        await rollbackInstalledFile(change);
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }

    // Remove any legacy files created by this installation attempt.
    for (const file of installedFiles.reverse()) {
      await fs.rm(file, { force: true }).catch(() => {});
    }

    // Restore the previous application, or remove a failed first install.
    try {
      let currentAppStat = null;

      try {
        currentAppStat = await fs.lstat(appDir);
      } catch (statError) {
        if (statError.code !== 'ENOENT') throw statError;
      }

      if (currentAppStat) {
        const isOurDeployedApp =
          currentAppStat.isDirectory() &&
          !currentAppStat.isSymbolicLink() &&
          currentAppStat.dev === deployment.appIdentity.dev &&
          currentAppStat.ino === deployment.appIdentity.ino;

        if (!isOurDeployedApp) {
          throw new Error(
            `Refusing to remove app directory that is not owned by this installation: ${appDir}`
          );
        }

        await fs.rm(appDir, { recursive: true });
      }

      if (deployment.backupDir && await exists(deployment.backupDir)) {
        await fs.rename(deployment.backupDir, appDir);
      } else if (hadPreviousApp) {
        throw new Error(
          `Previous app backup is missing; cannot restore: ${appDir}`
        );
      }
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }

    // Restore the previous manifest without following symlinks.
    try {
      let currentManifestStat = null;

      try {
        currentManifestStat = await fs.lstat(manifestPath);
      } catch (statError) {
        if (statError.code !== 'ENOENT') throw statError;
      }

      if (previousManifestExists) {
        if (
          !currentManifestStat ||
          !currentManifestStat.isFile() ||
          currentManifestStat.isSymbolicLink()
        ) {
          throw new Error(`Cannot safely restore manifest: ${manifestPath}`);
        }

        await atomicWriteFile(
          manifestPath,
          previousManifest,
          currentManifestStat
        );
      } else if (currentManifestStat) {
        if (
          !currentManifestStat.isFile() ||
          currentManifestStat.isSymbolicLink()
        ) {
          throw new Error(`Refusing to remove non-regular manifest: ${manifestPath}`);
        }

        await fs.rm(manifestPath);
      }
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }

    if (rollbackErrors.length > 0) {
      throw new AggregateError(
        [error, ...rollbackErrors],
        'Installation failed and rollback was incomplete.'
      );
    }

    throw error;
  }
}

export async function install(options = {}) {
  const homeDir = options.homeDir ?? os.homedir();
  const globalDir = path.join(
    homeDir,
    '.cross-agent-continuity'
  );

  const lockDir = path.join(globalDir, 'install.lock');
  const ownerPath = path.join(lockDir, 'owner.json');

  await fs.mkdir(globalDir, { recursive: true });

  const globalStat = await fs.lstat(globalDir);

  if (
    !globalStat.isDirectory() ||
    globalStat.isSymbolicLink()
  ) {
    throw new Error(
      `Refusing to use non-directory or symbolic-link global path: ${globalDir}`
    );
  }

  try {
    await fs.mkdir(lockDir);
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error(
        'Another CAC installation is running, or a stale install lock exists. ' +
        'Check running installation processes before removing: ' +
        lockDir
      );
    }

    throw error;
  }

  const lockStat = await fs.lstat(lockDir);

  let ownerStat = null;
  let result;
  let operationError = null;
  let cleanupError = null;

  try {
    const owner = {
      pid: process.pid,
      hostname: os.hostname(),
      startedAt: new Date().toISOString()
    };

    await fs.writeFile(
      ownerPath,
      JSON.stringify(owner, null, 2) + '\n',
      {
        flag: 'wx',
        mode: 0o600
      }
    );

    ownerStat = await fs.lstat(ownerPath);

    if (!ownerStat.isFile() || ownerStat.isSymbolicLink()) {
      throw new Error(`Unexpected installation lock owner file: ${ownerPath}`);
    }

    result = await installUnlocked(options);
  } catch (error) {
    operationError = error;
  }

  try {
    const currentLockStat = await fs.lstat(lockDir);

    const stillOwnsLock =
      currentLockStat.isDirectory() &&
      !currentLockStat.isSymbolicLink() &&
      currentLockStat.dev === lockStat.dev &&
      currentLockStat.ino === lockStat.ino;

    if (stillOwnsLock) {
      let currentOwnerStat = null;

      try {
        currentOwnerStat = await fs.lstat(ownerPath);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }

      if (currentOwnerStat) {
        const stillOwnsOwner =
          ownerStat &&
          currentOwnerStat.isFile() &&
          !currentOwnerStat.isSymbolicLink() &&
          currentOwnerStat.dev === ownerStat.dev &&
          currentOwnerStat.ino === ownerStat.ino;

        if (!stillOwnsOwner) {
          throw new Error(
            `Refusing to remove a replaced installation lock owner file: ${ownerPath}`
          );
        }

        await fs.unlink(ownerPath);
      }

      // Only remove an empty lock directory. Never recursively delete it.
      await fs.rmdir(lockDir);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      cleanupError = error;
    }
  }

  if (operationError && cleanupError) {
    throw new AggregateError(
      [operationError, cleanupError],
      'Installation failed and lock cleanup was incomplete.'
    );
  }

  if (operationError) throw operationError;
  if (cleanupError) throw cleanupError;

  return result;
}
