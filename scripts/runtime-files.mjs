import assert from 'node:assert/strict';
import { constants, copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));

const pluginFiles = [
  'plugin.json',
  'mcp_config.json',
  'package.json',
  'package-lock.json',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  'README.md',
  'README.zh-CN.md',
  'CHANGELOG.md',
  'assets/logo.svg',
  'bin/agydl.cmd',
  'bin/agydl.mjs',
  'dist/app.html',
  'rules/AGENTS.md',
  'scripts/install.ps1',
  'scripts/runtime-files.mjs',
  'skills/download-monitor/SKILL.md',
  'src/aria2-manager.mjs',
  'src/downloads.mjs',
  'src/server.mjs',
];

export function releaseFile(base, name) {
  for (let directory = dirname(name); directory !== '.'; directory = dirname(directory)) {
    assert(lstatSync(join(base, directory)).isDirectory(), 'Expected a real directory: ' + directory);
  }
  const file = join(base, name);
  assert(lstatSync(file).isFile(), 'Expected a regular file: ' + name);
  return file;
}

export function readLockfile() {
  return JSON.parse(readFileSync(releaseFile(root, 'package-lock.json'), 'utf8'));
}

function* packageFiles(dir, prefix) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
    const name = entry.name;
    // Nested packages are added separately from the lockfile.
    if (/^(?:node_modules|test|tests|__tests__|coverage|data|jobs|temp|tmp|cache)$/i.test(name) ||
        /^\./.test(name) || /(?:\.(?:tmp|log|lock|session|aria2)$|^rpc-state\.json$|^aria2c(?:\.exe)?$)/i.test(name)) {
      continue;
    }
    const path = join(dir, name);
    const relative = prefix + '/' + name;
    if (entry.isDirectory()) yield* packageFiles(path, relative);
    else {
      assert(entry.isFile(), 'Expected a regular dependency file: ' + relative);
      yield [relative, path];
    }
  }
}

export function runtimeFiles(dependencyRoot) {
  const files = new Map(pluginFiles.map(name => [name, releaseFile(root, name)]));
  assert(lstatSync(files.get('dist/app.html')).size > 0, 'dist/app.html is empty. Run npm run build.');
  assert(lstatSync(files.get('THIRD_PARTY_NOTICES.md')).size > 0, 'THIRD_PARTY_NOTICES.md is empty.');
  const lock = readLockfile();
  for (const name of Object.keys(lock.packages).sort()) {
    const entry = lock.packages[name];
    if (name === '' || entry.dev) continue;
    assert(/^(?:node_modules\/(?:@[a-z\d][a-z\d._-]*\/)?[a-z\d][a-z\d._-]*\/)*node_modules\/(?:@[a-z\d][a-z\d._-]*\/)?[a-z\d][a-z\d._-]*$/i.test(name),
      'Invalid dependency path: ' + name);
    const manifest = join(dependencyRoot, name, 'package.json');
    if (entry.optional && !lstatSync(manifest, { throwIfNoEntry: false })) continue;
    const file = releaseFile(dependencyRoot, name + '/package.json');
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).version, entry.version, 'Dependency version mismatch: ' + name);
    for (const [relative, source] of packageFiles(dirname(file), name)) files.set(relative, source);
  }
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [destination] = process.argv.slice(2);
    assert(destination, 'Expected an installation staging directory');
    for (const [name, source] of runtimeFiles(root)) {
      const target = join(destination, name);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target, constants.COPYFILE_EXCL);
    }
  } catch (error) {
    console.error('runtime-files: ' + error.message);
    process.exitCode = 1;
  }
}
