import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  Aria2Manager, assertNetworkAllowed, blockedHost, defaultDir, downloadUrl, findAria2, jobRecord,
  PLUGIN_ROOT, redactUrl, resolveDownloadDir,
} from '../src/aria2-manager.mjs';
import { formatBytes, formatEta, offlineSnapshot, outputOptions, peekSnapshot, taskInfo } from '../src/downloads.mjs';

const BINARY = process.platform === 'win32' ? 'aria2c.exe' : 'aria2c';

async function withTempDir(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'agydl-unit-'));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { force: true, recursive: true, maxRetries: 3 });
  }
}

// Environment flags are read on every call, so each test restores what it touched.
async function withEnv(values, run) {
  const saved = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  try {
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    return await run();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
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
  await withTempDir(async dir => withEnv({ AGYDL_DEFAULT_DIR: dir, AGYDL_ALLOW_ANY_DIR: undefined }, async () => {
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
  }));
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

test('保存目录默认只能落在默认下载目录内', async () => {
  await withTempDir(async root => withEnv({ AGYDL_DEFAULT_DIR: root, AGYDL_ALLOW_ANY_DIR: undefined }, async () => {
    const nested = path.join(root, 'a', 'b');
    assert.equal(await resolveDownloadDir(root), root);
    assert.equal(await resolveDownloadDir(nested), nested);

    // 路径穿越、绝对路径和别的盘符都要拒绝。
    await assert.rejects(resolveDownloadDir(path.join(root, '..', 'escape')), /超出默认下载目录/);
    await assert.rejects(resolveDownloadDir(path.join(root, 'a', '..', '..', '..', 'escape')), /超出默认下载目录/);
    await assert.rejects(resolveDownloadDir(path.join(tmpdir(), 'somewhere-else')), /超出默认下载目录/);
    await assert.rejects(outputOptions(path.join(tmpdir(), 'somewhere-else', 'x.bin')), /超出默认下载目录/);

    // 没有在拒绝之前顺手把目录建出来。
    await assert.rejects(stat(path.join(tmpdir(), 'somewhere-else')), error => error.code === 'ENOENT');
  }));
});

test('AGYDL_ALLOW_ANY_DIR=1 才允许写到默认下载目录之外', async () => {
  await withTempDir(async root => withEnv({ AGYDL_DEFAULT_DIR: root }, async () => {
    const outside = path.join(tmpdir(), 'agydl-allowed-outside');
    await assert.rejects(resolveDownloadDir(outside), /超出默认下载目录/);
    process.env.AGYDL_ALLOW_ANY_DIR = '1';
    assert.equal(await resolveDownloadDir(outside), outside);
  }));
});

test('符号链接或目录联接不能把保存目录带出默认下载目录', async t => {
  await withTempDir(async root => {
    const outside = await mkdtemp(path.join(tmpdir(), 'agydl-outside-'));
    const link = path.join(root, 'link');
    try {
      await symlink(outside, link, 'junction');
    } catch (error) {
      await rm(outside, { force: true, recursive: true });
      return t.skip(`无法创建目录联接：${error.code}`);
    }
    try {
      await withEnv({ AGYDL_DEFAULT_DIR: root, AGYDL_ALLOW_ANY_DIR: undefined }, async () => {
        await assert.rejects(resolveDownloadDir(link), /符号链接或目录联接/);
        await assert.rejects(resolveDownloadDir(path.join(link, 'x.bin')), /符号链接或目录联接/);
      });
    } finally {
      await rm(outside, { force: true, recursive: true });
    }
  });
});

test('blockedHost 拦截回环、内网和链路本地地址', () => {
  for (const host of [
    'localhost', 'sub.localhost', '127.0.0.1', '127.5.5.5', '10.1.2.3', '172.16.0.1', '172.31.255.255',
    '192.168.1.1', '169.254.1.1', '0.0.0.0', '100.64.0.1', '[::1]', '[::]', '[fc00::1]', '[fd12:3456::1]',
    '[fe80::1]', '[::ffff:127.0.0.1]', '[::ffff:10.0.0.1]',
  ]) {
    assert.equal(blockedHost(host), true, host);
  }
  for (const host of ['example.com', '8.8.8.8', '172.32.0.1', '192.169.0.1', '[2001:4860:4860::8888]']) {
    assert.equal(blockedHost(host), false, host);
  }
});

test('默认拒绝下载本机与内网地址，磁力链接和显式开关除外', async () => {
  await withEnv({ AGYDL_ALLOW_PRIVATE_NET: undefined }, async () => {
    await assert.rejects(assertNetworkAllowed('http://127.0.0.1:8080/a.bin'), /本机与内网/);
    await assert.rejects(assertNetworkAllowed('https://localhost/a.bin'), /本机与内网/);
    await assert.rejects(assertNetworkAllowed('http://192.168.0.5/a.bin'), /本机与内网/);
    await assert.rejects(assertNetworkAllowed('http://[::1]/a.bin'), /本机与内网/);
    await assert.doesNotReject(assertNetworkAllowed('magnet:?xt=urn:btih:0123456789abcdef'));
  });
  await withEnv({ AGYDL_ALLOW_PRIVATE_NET: '1' }, async () => {
    await assert.doesNotReject(assertNetworkAllowed('http://127.0.0.1:8080/a.bin'));
    await assert.doesNotReject(assertNetworkAllowed('http://10.0.0.1/a.bin'));
  });
});

test('只读查询不创建目录，也不拉起 aria2c', async () => {
  await withTempDir(async dir => {
    const data = path.join(dir, 'data');
    const engine = new Aria2Manager(data);
    const view = await peekSnapshot(engine);
    assert.deepEqual(view, offlineSnapshot());
    assert.equal(view.engine.running, false);
    assert.equal(view.engine.port, 0);
    await assert.rejects(stat(data), error => error.code === 'ENOENT');
    await assert.rejects(stat(path.join(data, 'rpc-state.json')), error => error.code === 'ENOENT');
  });
});

test('redactUrl 抹掉 URL 里的凭据', () => {
  assert.deepEqual(redactUrl('https://example.com/a.bin'), { url: 'https://example.com/a.bin', redacted: false });
  const signed = redactUrl('https://example.com/a.bin?X-Amz-Signature=abc123&token=t0ken&file=keep&part=1');
  assert.equal(signed.redacted, true);
  assert.match(signed.url, /^https:\/\/example\.com\/a\.bin\?/);
  assert.match(signed.url, /X-Amz-Signature=REDACTED/);
  assert.match(signed.url, /token=REDACTED/);
  assert.doesNotMatch(signed.url, /abc123|secret-value|file=keep|part=1/);
  assert.deepEqual(redactUrl('magnet:?xt=urn:btih:sample'), {
    url: 'magnet:?xt=urn:btih:sample', redacted: false,
  });
  assert.doesNotMatch(redactUrl('https://example.com/a.bin#opaque').url, /opaque/);
  const camel = redactUrl('https://example.com/a.bin?accessToken=abc123');
  assert.equal(camel.redacted, true);
  assert.equal(camel.url, 'https://example.com/a.bin?accessToken=REDACTED');
  const basic = redactUrl('https://alice:hunter2@example.com/a.bin');
  assert.equal(basic.redacted, true);
  assert.doesNotMatch(basic.url, /hunter2|alice/);
});

test('任务记录不保存请求头和代理，只留脱敏后的地址', () => {
  const plain = jobRecord({ url: 'https://example.com/a.bin', dir: '/d', out: 'a.bin' });
  assert.deepEqual(plain, { url: 'https://example.com/a.bin', dir: '/d', out: 'a.bin', split: undefined, credentials: false });

  const authenticated = jobRecord({
    url: 'https://example.com/a.bin?sig=abc123', dir: '/d',
    headers: ['Authorization: Bearer abc123'], proxy: 'http://user:pw@127.0.0.1:8080',
  });
  assert.equal(authenticated.headers, undefined);
  assert.equal(authenticated.proxy, undefined);
  assert.equal(authenticated.credentials, true);
  assert.doesNotMatch(authenticated.url, /abc123/);
  assert.doesNotMatch(JSON.stringify(authenticated), /Bearer|user:pw/);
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
