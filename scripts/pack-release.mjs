import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { crc32 } from 'node:zlib';
import { readLockfile, releaseFile, root, runtimeFiles } from './runtime-files.mjs';

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

// The plugin is small. Use standard ZIP32 entries with no compression, a fixed
// DOS date (1980-01-01) and UTF-8 filenames so the archive needs no dependency.
function makeZip(files) {
  const records = [];
  const directory = [];
  let offset = 0;
  for (const [name, data] of files) {
    const filename = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0x0021, 12);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26);
    records.push(local, filename, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 30); // Version needed through extra-field length.
    central.writeUInt32LE(offset, 42);
    directory.push(central, filename);
    offset += local.length + filename.length + data.length;
  }

  const centralDirectory = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...records, centralDirectory, end]);
}

function verifyZip(zip, files) {
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50, 'Missing ZIP end record');
  assert.equal(zip.readUInt16LE(end + 10), files.size, 'Unexpected ZIP file count');
  const centralOffset = zip.readUInt32LE(end + 16);
  assert.equal(centralOffset + zip.readUInt32LE(end + 12), end, 'Invalid ZIP directory size');

  let central = centralOffset;
  let local = 0;
  for (const [name, expectedData] of files) {
    assert.equal(zip.readUInt32LE(central), 0x02014b50, 'Invalid ZIP directory entry');
    const filenameLength = zip.readUInt16LE(central + 28);
    const nextCentral = central + 46 + filenameLength;
    assert.equal(zip.toString('utf8', central + 46, nextCentral), name, 'Unexpected ZIP path');
    assert.equal(zip.readUInt32LE(central + 42), local, 'Invalid ZIP entry offset');
    assert.equal(zip.readUInt32LE(local), 0x04034b50, 'Invalid ZIP file header');
    assert(zip.subarray(local + 4, local + 30).equals(zip.subarray(central + 6, central + 32)),
      'ZIP file header does not match its directory entry: ' + name);
    const dataStart = local + 30 + filenameLength;
    assert.equal(zip.toString('utf8', local + 30, dataStart), name, 'Unexpected local ZIP path');
    const dataEnd = dataStart + zip.readUInt32LE(central + 20);
    const data = zip.subarray(dataStart, dataEnd);
    assert(data.equals(expectedData), 'ZIP file contents differ: ' + name);
    assert.equal(crc32(data), zip.readUInt32LE(central + 16), 'ZIP CRC differs: ' + name);
    central = nextCentral;
    local = dataEnd;
  }
  assert.equal(central, end, 'Unexpected ZIP directory data');
  assert.equal(local, centralOffset, 'Unexpected ZIP file data');
}

function pack() {
  const { values } = parseArgs({
    options: {
      tag: { type: 'string' },
      'out-dir': { type: 'string', default: 'dist-release' },
    },
  });
  const pkg = JSON.parse(readFileSync(releaseFile(root, 'package.json')));
  const plugin = JSON.parse(readFileSync(releaseFile(root, 'plugin.json')));
  const lock = readLockfile();
  assert.equal(pkg.version, plugin.version, 'package.json and plugin.json versions must match');
  assert.equal(pkg.version, lock.version, 'package-lock.json version must match package.json');
  assert.equal(pkg.version, lock.packages?.['']?.version, 'Root package-lock.json version must match package.json');
  assert(typeof pkg.version === 'string' && pkg.version.match(versionPattern)?.[0] === pkg.version,
    'Manifest version must be stable SemVer (X.Y.Z)');
  if (values.tag !== undefined) {
    const version = values.tag.slice(1);
    assert(values.tag.startsWith('v') && version.match(versionPattern)?.[0] === version,
      '--tag must be stable SemVer (vX.Y.Z)');
    assert.equal(values.tag, 'v' + pkg.version, 'Tag must match the manifest version');
  }
  assert(readFileSync(releaseFile(root, 'dist/app.html')).length > 0, 'dist/app.html is empty. Run npm run build.');

  const zipName = 'antigravity-download-monitor-v' + pkg.version + '-windows-x64-plugin.zip';
  const outDir = resolve(values['out-dir']);
  mkdirSync(outDir, { recursive: true });
  const staging = mkdtempSync(join(outDir, '.pack-release-'));
  const stagedZip = join(staging, zipName);
  const stagedSums = join(staging, 'SHA256SUMS.txt');
  try {
    for (const file of ['package.json', 'package-lock.json']) {
      copyFileSync(releaseFile(root, file), join(staging, file));
    }
    const args = ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--fetch-timeout=20000', '--fetch-retries=1'];
    const options = { cwd: staging, stdio: 'inherit', timeout: 120000, windowsHide: true };
    const npm = process.platform === 'win32'
      ? spawnSync('npm.cmd ' + args.join(' '), { ...options, shell: true })
      : spawnSync('npm', args, options);
    if (npm.error) throw npm.error;
    assert.equal(npm.status, 0, 'Could not stage production dependencies');

    const files = new Map([...runtimeFiles(staging)].map(([name, file]) => [name, readFileSync(file)]));
    // The license notices travel with the ZIP and must still cover every shipped dependency.
    const notices = files.get('THIRD_PARTY_NOTICES.md');
    assert(notices?.length > 0, 'The release ZIP must include THIRD_PARTY_NOTICES.md');
    const noticesText = notices.toString('utf8');
    for (const name of Object.keys(lock.packages)) {
      if (name === '' || lock.packages[name].dev) continue;
      const dependency = name.split('node_modules/').filter(Boolean).at(-1);
      assert(noticesText.includes('`' + dependency + '`'),
        'THIRD_PARTY_NOTICES.md does not mention the dependency ' + dependency);
    }
    writeFileSync(stagedZip, makeZip(files));
    const zip = readFileSync(stagedZip);
    verifyZip(zip, files);
    const hash = createHash('sha256').update(zip).digest('hex');
    writeFileSync(stagedSums, hash + '  ' + zipName + '\n', 'utf8');
    renameSync(stagedZip, join(outDir, zipName));
    renameSync(stagedSums, join(outDir, 'SHA256SUMS.txt'));
    console.log('Packed ' + zipName + ' (' + files.size + ' files)');
    console.log('SHA-256: ' + hash);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

try {
  pack();
} catch (error) {
  console.error('pack-release: ' + error.message);
  process.exitCode = 1;
}
