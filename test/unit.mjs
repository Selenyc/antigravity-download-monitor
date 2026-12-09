import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { defaultDir, downloadUrl, findAria2, PLUGIN_ROOT } from '../src/aria2-manager.mjs';
import { formatBytes, formatEta, outputOptions, taskInfo } from '../src/downloads.mjs';

const BINARY = process.platform === 'win32' ? 'aria2c.exe' : 'aria2c';

async function withTempDir(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'agydl-unit-'));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { force: true, recursive: true, maxRetries: 3 });
  }
}

test('formatBytes 按 1024 换算并保留一位小数', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1023), '1023 B');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(1024 ** 2), '1.0 MB');
  assert.equal(formatBytes(1024 ** 3 * 2.5), '2.5 GB');
  assert.equal(formatBytes(1024 ** 6), '1024.0 PB');
  assert.equal(formatBytes(1536, 2), '1.50 KB');
});

test('formatEta 处理未知、秒、分和小时', () => {
  assert.equal(formatEta(null), '—');
  assert.equal(formatEta(0), '0s');
  assert.equal(formatEta(59), '59s');
  assert.equal(formatEta(60), '1m 0s');
  assert.equal(formatEta(125), '2m 5s');
  assert.equal(formatEta(3600), '1h 0m');
  assert.equal(formatEta(3661), '1h 1m');
});

test('downloadUrl 只接受 HTTP、HTTPS、FTP 和磁力链接', () => {
  assert.equal(downloadUrl('https://example.com/a%20b'), 'https://example.com/a%20b');
  assert.equal(downloadUrl('http://example.com'), 'http://example.com/');
  assert.equal(downloadUrl('ftp://example.com/file.bin'), 'ftp://example.com/file.bin');
  assert.equal(downloadUrl('magnet:?xt=urn:btih:0123456789abcdef'), 'magnet:?xt=urn:btih:0123456789abcdef');
  assert.throws(() => downloadUrl('file:///etc/passwd'), /仅支持/);
  assert.throws(() => downloadUrl('javascript:alert(1)'), /仅支持/);
  assert.throws(() => downloadUrl('不是链接'));
});

test('defaultDir 读取环境变量，缺省时落到用户下载目录', () => {
  const saved = process.env.AGYDL_DEFAULT_DIR;
  try {
    delete process.env.AGYDL_DEFAULT_DIR;
    assert.equal(defaultDir(), path.join(homedir(), 'Downloads'));
    process.env.AGYDL_DEFAULT_DIR = path.join(tmpdir(), 'custom-downloads');
    assert.equal(defaultDir(), path.join(tmpdir(), 'custom-downloads'));
  } finally {
    if (saved === undefined) delete process.env.AGYDL_DEFAULT_DIR;
    else process.env.AGYDL_DEFAULT_DIR = saved;
  }
});

test('outputOptions 区分目录、文件和待创建的目录', async () => {
  await withTempDir(async dir => {
    const existing = path.join(dir, 'existing');
    await mkdir(existing);
    const file = path.join(dir, 'a.bin');
    await writeFile(file, 'x');

    assert.deepEqual(await outputOptions(undefined, 'x.bin'),
      { dir: defaultDir(), out: 'x.bin' });
    assert.deepEqual(await outputOptions(existing), { dir: existing, out: undefined });
    assert.deepEqual(await outputOptions(`${existing}${path.sep}`), { dir: existing, out: undefined });
    assert.deepEqual(await outputOptions(existing, 'x.bin'), { dir: existing, out: 'x.bin' });
    assert.deepEqual(await outputOptions(file), { dir: dir, out: 'a.bin' });
    assert.deepEqual(await outputOptions(path.join(dir, 'b.bin')), { dir: dir, out: 'b.bin' });
    assert.deepEqual(await outputOptions(path.join(dir, 'new-dir', 'nested')),
      { dir: path.join(dir, 'new-dir', 'nested') });
  });
});

test('outputOptions 不带文件名时默认目录取自环境变量', async () => {
  const saved = process.env.AGYDL_DEFAULT_DIR;
  try {
    process.env.AGYDL_DEFAULT_DIR = path.join(tmpdir(), 'env-downloads');
    assert.deepEqual(await outputOptions(''), { dir: path.join(tmpdir(), 'env-downloads'), out: undefined });
  } finally {
    if (saved === undefined) delete process.env.AGYDL_DEFAULT_DIR;
    else process.env.AGYDL_DEFAULT_DIR = saved;
  }
});

test('taskInfo 汇总进度、速度和剩余时间', () => {
  const file = path.join(tmpdir(), 'sample.bin');
  const task = {
    gid: '0123456789abcdef', status: 'active', dir: tmpdir(),
    totalLength: '2048', completedLength: '1024', downloadSpeed: '512', connections: '4',
    files: [{ path: file, selected: 'true', uris: [{ uri: 'https://example.com/sample.bin' }] }],
  };
  assert.deepEqual(taskInfo(task), {
    gid: '0123456789abcdef', status: 'active', name: 'sample.bin', host: 'example.com', path: file,
    totalLength: 2048, completedLength: 1024, downloadSpeed: 512, connections: 4,
    percent: 50, eta: 2, errorCode: '', errorMessage: '',
  });
  const done = taskInfo({ ...task, status: 'complete', downloadSpeed: '0' });
  assert.equal(done.percent, 100);
  assert.equal(done.eta, null);
  const unknown = taskInfo({ gid: 'fedcba9876543210', status: 'waiting' });
  assert.equal(unknown.name, 'fedcba9876543210');
  assert.equal(unknown.percent, null);
  assert.equal(unknown.host, '');
});

test('findAria2 优先使用 ARIA2C_PATH', async () => {
  await withTempDir(async dir => {
    const binary = path.join(dir, BINARY);
    await writeFile(binary, '');
    const saved = process.env.ARIA2C_PATH;
    try {
      process.env.ARIA2C_PATH = `"${binary}"`;
      assert.equal(await findAria2(), path.resolve(binary));
    } finally {
      if (saved === undefined) delete process.env.ARIA2C_PATH;
      else process.env.ARIA2C_PATH = saved;
    }
  });
});

test('findAria2 找不到可执行文件时报错', async t => {
  const bundled = path.join(PLUGIN_ROOT, 'bin', BINARY);
  const userBin = path.join(homedir(), '.local', 'bin', BINARY);
  if (await stat(bundled).then(info => info.isFile(), () => false)) return t.skip('插件 bin/ 下已有 aria2c');
  if (await stat(userBin).then(info => info.isFile(), () => false)) return t.skip('~/.local/bin 下已有 aria2c');
  const saved = { aria: process.env.ARIA2C_PATH, path: process.env.PATH };
  try {
    process.env.ARIA2C_PATH = path.join(tmpdir(), 'missing-aria2c');
    process.env.PATH = '';
    await assert.rejects(findAria2(), new RegExp(BINARY.replace('.', '\\.')));
  } finally {
    if (saved.aria === undefined) delete process.env.ARIA2C_PATH;
    else process.env.ARIA2C_PATH = saved.aria;
    if (saved.path === undefined) delete process.env.PATH;
    else process.env.PATH = saved.path;
  }
});
