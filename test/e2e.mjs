import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const exec = promisify(execFile);
// Never touch the machine's real download directory: pin the engine default to a temp folder.
const ownDefaultDir = !process.env.AGYDL_DEFAULT_DIR;
const defaultRoot = process.env.AGYDL_DEFAULT_DIR || await mkdtemp(path.join(tmpdir(), 'agydl-default-'));
process.env.AGYDL_DEFAULT_DIR = defaultRoot;
// The fixture server listens on loopback, which the plugin refuses by default.
process.env.AGYDL_ALLOW_PRIVATE_NET = '1';
const root = process.env.AGYDL_INSTALLED_ROOT || fileURLToPath(new URL('../', import.meta.url));
const { Aria2Manager, DEFAULT_DIR } = await import(pathToFileURL(path.join(root, 'src/aria2-manager.mjs')).href);
const uri = 'ui://download-monitor/app.html';
const mimeType = 'text/html;profile=mcp-app';

function listen(server, port = 0) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server.address().port));
  });
}

async function until(check, timeout = 9000) {
  const end = Date.now() + timeout;
  do {
    const result = await check();
    if (result) return result;
    await delay(100);
  } while (Date.now() < end);
  throw new Error('等待断言超时。');
}

test('Windows aria2c、agydl 与 stdio MCP', { timeout: 50000 }, async t => {
  const data = await mkdtemp(path.join(tmpdir(), 'agydl-test-'));
  await mkdir(DEFAULT_DIR, { recursive: true });
  const output = await mkdtemp(path.join(DEFAULT_DIR, 'agydl-test-'));
  const engine = new Aria2Manager(data);
  const bytes = randomBytes(768 * 1024);
  const ranges = [];
  let fail = true;
  const web = createServer((req, res) => {
    const pathname = req.url.split('?')[0];
    if (pathname === '/retry.bin' && fail || pathname === '/missing.bin') {
      res.writeHead(404).end();
      return;
    }
    if (pathname === '/header.bin' && req.headers['x-download-test'] !== 'passed') {
      res.writeHead(403).end();
      return;
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = Number(range?.[1] ?? 0);
    const end = range?.[2] ? Number(range[2]) : bytes.length - 1;
    if (pathname === '/slow.bin') ranges.push(start);
    res.writeHead(range ? 206 : 200, {
      'Content-Length': end - start + 1,
      'Accept-Ranges': 'bytes',
      ...(range && { 'Content-Range': `bytes ${start}-${end}/${bytes.length}` }),
    });
    if (pathname !== '/slow.bin' && pathname !== '/cancel.bin') {
      res.end(bytes.subarray(start, end + 1));
      return;
    }
    let offset = start;
    const interval = setInterval(() => {
      const next = Math.min(offset + 16 * 1024, end + 1);
      res.write(bytes.subarray(offset, next));
      offset = next;
      if (offset > end) res.end();
    }, 85);
    res.once('close', () => clearInterval(interval));
  });
  const httpPort = await listen(web);
  const occupied = createServer();
  const ownPort = await listen(occupied, 16800).catch(error => {
    if (error.code !== 'EADDRINUSE') throw error;
    return null;
  });

  const cli = (...args) => exec(process.execPath, [path.join(root, 'bin/agydl.mjs'), ...args], {
    env: { ...process.env, AGYDL_DATA_DIR: data, AGYDL_DEFAULT_DIR: DEFAULT_DIR, NO_PROXY: '127.0.0.1' },
    timeout: 22000, windowsHide: true,
  });
  const mcp = new Client({ name: 'download-monitor-e2e', version: '1.0.1' }, { capabilities: { extensions: {
    'io.modelcontextprotocol/ui': { mimeTypes: [mimeType] },
    'com.google.antigravity/ui': { entrypoints: ['aux_pane', 'global', 'file'] },
  } } });
  try {
    await t.test('并发自动启动、端口顺延、本地认证和状态查询', async () => {
      const [first, second] = await Promise.all([cli('status', '--json'), cli('status', '--json')]);
      const one = JSON.parse(first.stdout);
      const two = JSON.parse(second.stdout);
      const state = await engine.ensureAria2Running();
      assert.deepEqual(one.engine, two.engine);
      assert.equal(state.port, one.engine.port);
      assert.ok(state.port > 16800);
      assert.equal(state.defaultDir, DEFAULT_DIR);
      assert.match(state.secret, /^[a-f0-9]{48}$/);
      assert.deepEqual(one.active, []);
      const response = await fetch(`http://127.0.0.1:${state.port}/jsonrpc`, {
        method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'aria2.getVersion' }),
      });
      const denied = await response.json();
      assert.ok(denied.error);
      t.diagnostic(`aria2c ${state.version}，并发复用端口 ${state.port}，无密钥请求拒绝`);
    });

    await t.test('真实下载、暂停续传、进度、路径和退出码', async () => {
      const file = path.join(output, '断点', '文件.bin');
      const running = cli(`http://127.0.0.1:${httpPort}/slow.bin`, '-o', file, '--wait');
      // Keep a rejection handler attached while the other CLI processes run.
      running.catch(() => {});
      const task = await until(async () => (await engine.tellActive()).find(item => Number(item.completedLength) >= 65536));
      await cli('pause', task.gid);
      await until(async () => (await engine.tellStatus(task.gid)).status === 'paused');
      assert.ok((await stat(`${file}.aria2`)).size > 0);
      const partial = (await engine.tellStatus(task.gid)).completedLength;
      await cli('resume', task.gid);
      const { stdout } = await running;
      assert.match(stdout, /ETA/);
      assert.match(stdout, /\[100\.0%\]/);
      assert.ok(stdout.trimEnd().endsWith(file));
      assert.deepEqual(await readFile(file), bytes);
      assert.ok(ranges.some(start => start > 0), `Range: ${ranges}`);
      await assert.rejects(cli(`http://127.0.0.1:${httpPort}/missing.bin`, '-o', output, '--json'), error => {
        assert.equal(error.code, 1);
        assert.equal(JSON.parse(error.stdout).status, 'error');
        return true;
      });
      const cancel = cli(`http://127.0.0.1:${httpPort}/cancel.bin`, '-o', output, '--json');
      cancel.catch(() => {});
      const cancelling = await until(async () => (await engine.tellActive()).find(item => item.files?.[0]?.path.endsWith('cancel.bin')));
      await cli('cancel', cancelling.gid);
      await assert.rejects(cancel, error => {
        assert.equal(error.code, 1);
        assert.equal(JSON.parse(error.stdout).status, 'removed');
        return true;
      });
      t.diagnostic(`下载 ${bytes.length} 字节，暂停时已下载 ${partial} 字节，HTTP Range 起点 ${ranges.filter(Boolean).join(', ')}，成功 0／失败与取消 1`);
      t.diagnostic(stdout.trimEnd().split(/\r?\n/).filter(line => line.includes('ETA')).join(' | '));
    });

    await t.test('MCP initialize、工具和资源发现、界面资源、操作和队列共享', async () => {
      await mcp.connect(new StdioClientTransport({
        command: process.execPath, args: [path.join(root, 'src/server.mjs'), `--data-dir=${data}`],
        env: { ...process.env, AGYDL_DATA_DIR: data, AGYDL_DEFAULT_DIR: DEFAULT_DIR }, stderr: 'inherit',
      }));
      assert.equal(mcp.getServerVersion().name, 'download-monitor');
      assert.ok(mcp.getServerCapabilities().tools);
      assert.ok(mcp.getServerCapabilities().resources);
      const { tools } = await mcp.listTools();
      assert.equal(tools.length, 11);
      const opening = tools.find(tool => tool.name === 'open_download_monitor');
      assert.equal(opening._meta.ui.resourceUri, uri);
      assert.deepEqual(opening._meta['com.google.antigravity/ui'].entrypoints.map(item => item.type), ['aux_pane', 'global']);
      const starter = tools.find(tool => tool.name === 'start_download');
      assert.deepEqual(starter._meta['com.google.antigravity/ui'].entrypoints, [{ type: 'aux_pane', title: '新建下载' }]);
      for (const tool of tools.filter(item => item.name.startsWith('app_'))) assert.deepEqual(tool._meta.ui.visibility, ['app']);
      assert.deepEqual((await mcp.listResources()).resources.map(item => [item.uri, item.mimeType]), [[uri, mimeType]]);
      const { contents: [resource] } = await mcp.readResource({ uri });
      assert.equal(resource.mimeType, mimeType);
      assert.equal(resource._meta.ui.prefersBorder, false);
      assert.ok(Buffer.byteLength(resource.text) > 1000 && Buffer.byteLength(resource.text) < 1_048_576);
      assert.doesNotMatch(resource.text, /<script\b[^>]*\bsrc\s*=|<link\b[^>]*\bhref\s*=|@import\s+(?:url\(|["'])/i);
      const call = async (name, args = {}) => {
        const result = await mcp.callTool({ name, arguments: args });
        assert.ok(!result.isError, result.content?.[0]?.text);
        return result.structuredContent;
      };
      for (const name of ['open_download_monitor', 'app_poll_status', 'list_downloads']) {
        const view = await call(name);
        assert.equal(view.engine.port, (await engine.ensureAria2Running()).port);
        assert.ok(view.stopped.some(item => item.status === 'complete' && item.name === '文件.bin'));
      }
      const emptyStart = await call('start_download');
      assert.ok(emptyStart.engine.running);
      const completed = await call('start_download', {
        url: `http://127.0.0.1:${httpPort}/header.bin`, output_path: output,
        filename: 'header-check.bin', headers: ['X-Download-Test: passed'], wait: true,
      });
      assert.equal(completed.task.status, 'complete');
      const failed = await call('app_add_download', { url: `http://127.0.0.1:${httpPort}/retry.bin`, dir: output });
      await until(async () => (await engine.tellStatus(failed.gid)).status === 'error');
      fail = false;
      const retried = await call('app_retry', { gid: failed.gid });
      assert.notEqual(retried.gid, failed.gid);
      await until(async () => (await engine.tellStatus(retried.gid)).status === 'complete');
      assert.deepEqual(await readFile(path.join(output, 'retry.bin')), bytes);
      const cleared = await call('app_clear_stopped');
      assert.ok(cleared.stopped.some(item => item.status === 'error' && item.name === 'missing.bin'));
      assert.ok(!cleared.stopped.some(item => item.status === 'complete'));
      assert.deepEqual(await readFile(path.join(output, 'header-check.bin')), bytes);
      t.diagnostic(`MCP ${tools.length} 个工具，资源 ${resource.mimeType}，${Buffer.byteLength(resource.text)} 字节，无外链脚本或样式`);
    });

    await t.test('带凭据的任务不落盘，失败后也不能自动重试', async () => {
      const call = async (name, args = {}) => {
        const result = await mcp.callTool({ name, arguments: args });
        assert.ok(!result.isError, result.content?.[0]?.text);
        return result.structuredContent;
      };
      const started = await call('start_download', {
        url: `http://127.0.0.1:${httpPort}/missing.bin?token=secret-value`,
        output_path: output, headers: ['Authorization: Bearer secret-value'],
      });
      await until(async () => (await engine.tellStatus(started.gid)).status === 'error');
      const raw = await readFile(path.join(data, 'jobs', `${started.gid}.json`), 'utf8');
      assert.doesNotMatch(raw, /secret-value|Bearer/);
      const job = JSON.parse(raw);
      assert.equal(job.headers, undefined);
      assert.equal(job.proxy, undefined);
      assert.equal(job.credentials, true);
      assert.match(job.url, /token=REDACTED/);
      await assert.rejects(readFile(path.join(data, 'aria2.session')), { code: 'ENOENT' });
      const refused = await mcp.callTool({ name: 'app_retry', arguments: { gid: started.gid } });
      assert.ok(refused.isError, '带凭据的任务不应该自动重试');
      assert.match(refused.content[0].text, /凭据/);
      t.diagnostic('带请求头和签名参数的任务记录已脱敏，重试被拒绝');
    });
  } finally {
    await mcp.close();
    const state = await readFile(path.join(data, 'rpc-state.json'), 'utf8').then(JSON.parse).catch(() => undefined);
    if (state) {
      await fetch(`http://127.0.0.1:${state.port}/jsonrpc`, {
        method: 'POST', signal: AbortSignal.timeout(2500),
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'aria2.forceShutdown', params: [`token:${state.secret}`] }),
      }).catch(() => {});
      await until(async () => {
        try {
          await fetch(`http://127.0.0.1:${state.port}/jsonrpc`, { signal: AbortSignal.timeout(350) });
          return false;
        } catch { return true; }
      }, 3500).catch(error => t.diagnostic(`等待测试 RPC 退出：${error.message}`));
    }
    web.close();
    web.closeAllConnections();
    if (ownPort) occupied.close();
    for (const [base, target] of [[DEFAULT_DIR, output], [tmpdir(), data]]) {
      assert.match(path.relative(base, target), /^agydl-test-[\w-]+$/);
      await rm(target, { force: true, recursive: true, maxRetries: 3 });
    }
    if (ownDefaultDir) {
      assert.match(path.relative(tmpdir(), DEFAULT_DIR), /^agydl-default-[\w-]+$/);
      await rm(DEFAULT_DIR, { force: true, recursive: true, maxRetries: 3 });
    }
  }
});

test('只读工具在 aria2c 未运行时返回离线状态，不创建目录也不启动引擎', { timeout: 30000 }, async t => {
  const holder = await mkdtemp(path.join(tmpdir(), 'agydl-readonly-'));
  const fresh = path.join(holder, 'engine');
  const client = new Client({ name: 'download-monitor-readonly', version: '1.0.1' }, { capabilities: {} });
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [path.join(root, 'src/server.mjs'), `--data-dir=${fresh}`],
      env: { ...process.env, AGYDL_DATA_DIR: fresh, AGYDL_DEFAULT_DIR: DEFAULT_DIR }, stderr: 'inherit',
    }));
    for (const name of ['list_downloads', 'open_download_monitor', 'app_poll_status']) {
      const result = await client.callTool({ name, arguments: {} });
      assert.ok(!result.isError, result.content?.[0]?.text);
      const view = result.structuredContent;
      assert.equal(view.engine.running, false, name);
      assert.equal(view.engine.port, 0, name);
      assert.deepEqual(view.active, [], name);
      assert.deepEqual(view.waiting, [], name);
      assert.deepEqual(view.paused, [], name);
      assert.deepEqual(view.stopped, [], name);
    }
    await assert.rejects(stat(fresh), error => error.code === 'ENOENT');
    t.diagnostic('只读工具返回离线状态，没有创建数据目录，也没有启动 aria2c');
  } finally {
    await client.close();
    assert.match(path.relative(tmpdir(), holder), /^agydl-readonly-[\w-]+$/);
    await rm(holder, { force: true, recursive: true, maxRetries: 3 });
  }
});
