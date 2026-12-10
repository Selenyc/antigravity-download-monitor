import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import lockfile from 'proper-lockfile';

export const PLUGIN_ROOT = fileURLToPath(new URL('../', import.meta.url));
const HOST = '127.0.0.1';
const GEMINI = path.join(homedir(), '.gemini');
const ARIA2C = process.platform === 'win32' ? 'aria2c.exe' : 'aria2c';
const DESKTOP_DATA = process.env.AGYDL_DESKTOP_DATA_DIR ||
  path.join(GEMINI, 'antigravity', 'plugin_data', 'download-monitor');
const CLI_DATA = process.env.AGYDL_CLI_DATA_DIR ||
  path.join(GEMINI, 'antigravity-cli', 'plugin_data', 'download-monitor');
const INSTALLED_ROOT = process.env.AGYDL_INSTALLED_ROOT ||
  path.join(GEMINI, 'config', 'plugins', 'download-monitor');
const LOCK_OPTIONS = { stale: 12000, retries: { retries: 36, factor: 1, minTimeout: 350 } };

// Read the environment on every call so a wrapper script can still set AGYDL_DEFAULT_DIR late.
export function defaultDir() {
  return process.env.AGYDL_DEFAULT_DIR || path.join(homedir(), 'Downloads');
}

// Snapshot taken when the module loads; kept for callers that only need the startup value.
export const DEFAULT_DIR = defaultDir();

export async function findAria2() {
  const search = [
    process.env.ARIA2C_PATH?.replace(/^"|"$/g, ''),
    path.join(PLUGIN_ROOT, 'bin', ARIA2C),
    path.join(homedir(), '.local', 'bin', ARIA2C),
    ...(process.env.PATH ?? '').split(path.delimiter).filter(Boolean)
      .map(directory => path.join(directory.replace(/^"|"$/g, ''), ARIA2C)),
  ];
  for (const candidate of search.filter(Boolean)) {
    if ((await stat(candidate).catch(() => null))?.isFile()) return path.resolve(candidate);
  }
  const installHint = process.platform === 'win32' ? '可运行 winget install --id aria2.aria2 -e，或' : '请安装 aria2，或';
  throw new Error(`找不到 ${ARIA2C}。${installHint}设置 ARIA2C_PATH 指向 aria2 可执行文件。`);
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return undefined;
    throw error;
  }
}

async function writeJson(file, data) {
  const temporary = `${file}.${process.pid}.${randomBytes(5).toString('hex')}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(data), { mode: 0o600, flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

function samePath(left, right) {
  return path.relative(left, right) === '';
}

function validState(state) {
  return state && Number.isInteger(state.port) && state.port > 0 && state.port < 65536 &&
    /^[0-9a-f]{48}$/.test(state.secret) && Number.isInteger(state.pid) && typeof state.defaultDir === 'string';
}

class RpcError extends Error {}

// Connect directly to loopback even when Node or the caller runs with proxy variables.
function rpc(state, method, params, timeout = 4000) {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: HOST, port: state.port, family: 4, agent: false,
      method: 'POST', path: '/jsonrpc',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, response => {
      response.setEncoding('utf8');
      let json = '';
      response.on('data', chunk => { json += chunk; });
      response.on('error', reject);
      response.on('end', () => {
        try {
          const payload = JSON.parse(json);
          if (payload.error) throw new RpcError(payload.error.message);
          if (!Object.hasOwn(payload, 'result')) throw new Error('aria2c RPC 返回了无效响应。');
          resolve(payload.result);
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(timeout, () => req.destroy(new Error('aria2c RPC 请求超时。')));
    req.end(body);
  });
}

async function probe(state) {
  if (!validState(state)) return undefined;
  const info = await rpc(state, 'aria2.getVersion', [`token:${state.secret}`], 700).catch(() => null);
  if (typeof info?.version === 'string') return { ...state, version: info.version };
  return undefined;
}

async function availablePort(start) {
  for (let port = start; port < 17000; port++) {
    const free = await new Promise((resolve, reject) => {
      const listener = createServer();
      listener.once('error', error => {
        if (['EADDRINUSE', 'EACCES'].includes(error.code)) resolve(false);
        else reject(error);
      });
      listener.listen({ host: HOST, port, exclusive: true }, () => listener.close(() => resolve(true)));
    });
    if (free) return port;
  }
  throw new Error('找不到可用的本地 aria2c RPC 端口（16800–16999）。');
}

export function downloadUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:', 'ftp:', 'magnet:'].includes(url.protocol)) {
    throw new Error('下载地址仅支持 HTTP、HTTPS、FTP 和磁力链接。');
  }
  return url.href;
}

function engineEnvironment() {
  const env = { ...process.env };
  for (const name of ['http_proxy', 'https_proxy', 'all_proxy', 'no_proxy', 'ftp_proxy']) {
    const keys = Object.keys(env).filter(key => key.toLowerCase() === name);
    const value = env[name.toUpperCase()] || env[name] || env[keys[0]];
    for (const key of keys) delete env[key];
    if (value) env[name] = value;
  }
  return env;
}

export class Aria2Manager {
  constructor(dataDir = process.env.AGYDL_DATA_DIR || process.env.PLUGIN_DATA || path.join(PLUGIN_ROOT, 'data')) {
    this.dataDir = path.resolve(dataDir);
    // The desktop and terminal hosts supply separate plugin data directories.
    const installedFallback = path.join(INSTALLED_ROOT, 'data');
    this.engineDir = [CLI_DATA, installedFallback].some(dir => samePath(dir, this.dataDir))
      ? DESKTOP_DATA : this.dataDir;
    this.stateFile = path.join(this.engineDir, 'rpc-state.json');
    this.jobsDir = path.join(this.engineDir, 'jobs');
  }

  async ensureAria2Running() {
    this.starting ??= this.#ensure().finally(() => { this.starting = undefined; });
    return this.starting;
  }

  async #ensure() {
    if (this.connection) return this.connection;
    await mkdir(this.engineDir, { recursive: true });
    const current = await probe(await readJson(this.stateFile));
    if (current) return this.#remember(current);

    const release = await lockfile.lock(this.engineDir, LOCK_OPTIONS);
    try {
      const previous = await readJson(this.stateFile);
      const existing = await probe(previous);
      if (existing) return await this.#remember(existing);
      if (validState(previous)) {
        // A caller may have stopped during launch, or the engine may be temporarily busy.
        for (let attempt = 0; attempt < 8; attempt++) {
          try { process.kill(previous.pid, 0); } catch (error) {
            if (error.code === 'ESRCH') break;
          }
          await delay(250);
          const recovering = await probe(previous);
          if (recovering) return await this.#remember(recovering);
        }
      }
      await mkdir(defaultDir(), { recursive: true });
      const executable = await findAria2();
      const session = path.join(this.engineDir, 'aria2.session');
      await writeFile(session, '', { flag: 'a', mode: 0o600 });
      let startPort = 16800;
      for (let attempt = 0; attempt < 2; attempt++) {
        const port = await availablePort(startPort);
        const connection = await this.#launch(executable, session, port);
        if (connection) return await this.#remember(connection);
        startPort = port + 1;
      }
      throw new Error('aria2c 已退出，未能开启本地 RPC。请检查可执行文件和下载目录。');
    } finally {
      await release();
    }
  }

  async #remember(connection) {
    const { version, ...state } = connection;
    if (!samePath(this.engineDir, this.dataDir)) {
      await mkdir(this.dataDir, { recursive: true });
      const alias = path.join(this.dataDir, 'rpc-state.json');
      const stored = await readJson(alias);
      if (stored?.secret !== state.secret || stored?.port !== state.port) await writeJson(alias, state);
    }
    this.connection = { ...state, version };
    return this.connection;
  }

  async #launch(executable, session, port) {
    const secret = randomBytes(24).toString('hex');
    const dir = defaultDir();
    const args = [
      '--no-conf=true', '--enable-rpc=true', '--rpc-listen-all=false',
      `--rpc-listen-port=${port}`, `--rpc-secret=${secret}`, `--dir=${dir}`,
      '--continue=true', '--max-connection-per-server=16', '--split=16', '--min-split-size=1M',
      '--file-allocation=none', '--auto-file-renaming=true', '--max-concurrent-downloads=5',
      '--max-download-result=1000', `--input-file=${session}`, `--save-session=${session}`,
      '--save-session-interval=5',
    ];
    const child = spawn(executable, args, {
      detached: true, stdio: 'ignore', windowsHide: true, env: engineEnvironment(),
    });
    let exited = false;
    child.once('exit', () => { exited = true; });
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.on('error', reject);
    });
    child.unref();
    const state = { port, secret, pid: child.pid, defaultDir: dir };
    let ready = false;
    try {
      await writeJson(this.stateFile, state);
      const deadline = Date.now() + 4500;
      while (!exited && Date.now() < deadline) {
        const connection = await probe(state);
        if (connection) {
          ready = true;
          return connection;
        }
        await delay(125);
      }
    } finally {
      if (!ready && !exited) child.kill();
    }
    return undefined;
  }

  async #call(method, params = [], allowReconnect = true) {
    const state = await this.ensureAria2Running();
    try {
      return await rpc(state, `aria2.${method}`, [`token:${state.secret}`, ...params]);
    } catch (error) {
      if (error instanceof RpcError) throw error;
      this.connection = undefined;
      if (allowReconnect && (method.startsWith('tell') || method.startsWith('get'))) {
        return this.#call(method, params, false);
      }
      throw error;
    }
  }

  async queue(keys, allowReconnect = true) {
    const state = await this.ensureAria2Running();
    const token = `token:${state.secret}`;
    const calls = [
      ['getGlobalStat', []], ['tellActive', [keys]],
      ['tellWaiting', [0, 1000, keys]], ['tellStopped', [-1, 100, keys]],
    ].map(([method, params]) => ({ methodName: `aria2.${method}`, params: [token, ...params] }));
    try {
      const results = await rpc(state, 'system.multicall', [calls]);
      return results.map(result => {
        if (!Array.isArray(result)) throw new RpcError(result.faultString || '读取下载队列失败。');
        return result[0];
      });
    } catch (error) {
      if (error instanceof RpcError) throw error;
      this.connection = undefined;
      if (allowReconnect) return this.queue(keys, false);
      throw error;
    }
  }

  async addUri(value, { dir = defaultDir(), out, headers, proxy, split } = {}) {
    const url = downloadUrl(value);
    dir = path.resolve(dir);
    if (out && (out === '.' || out === '..' || /[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(out) ||
      /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(out))) {
      throw new Error('文件名无效：不能使用 < > : " / \\ | ? * 等保留字符，不能以点或空格结尾，也不能是 CON、PRN、NUL 这类保留名。');
    }
    if (headers?.some(header => !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+:[^\r\n\0]*$/.test(header))) {
      throw new Error('请求头格式应为“名称: 值”。');
    }
    if (split != null && (!Number.isInteger(split) || split < 1 || split > 16)) {
      throw new Error('并行分片数应为 1 到 16。');
    }
    const options = { dir };
    if (out) options.out = out;
    if (headers?.length) options.header = headers;
    if (proxy) {
      const address = new URL(proxy.includes('://') ? proxy : `http://${proxy}`);
      if (address.protocol !== 'http:' || address.pathname !== '/' || address.search || address.hash) {
        throw new Error('请使用 HTTP 代理地址，例如 http://127.0.0.1:8080。');
      }
      const credentials = address.username || address.password ? `${address.username}:${address.password}@` : '';
      const proxyUrl = `http://${credentials}${address.host}`;
      for (const name of ['all-proxy', 'http-proxy', 'https-proxy', 'ftp-proxy']) options[name] = proxyUrl;
      options['no-proxy'] = '';
    }
    if (split != null) options.split = String(split);
    await mkdir(dir, { recursive: true });
    await this.ensureAria2Running();
    await mkdir(this.jobsDir, { recursive: true });
    const gid = randomBytes(8).toString('hex');
    const jobFile = this.#jobFile(gid);
    await writeJson(jobFile, { url, dir, out, headers, proxy, split });
    try {
      return await this.#call('addUri', [[url], { ...options, gid }]);
    } catch (error) {
      if (error instanceof RpcError) await rm(jobFile, { force: true });
      throw error;
    }
  }

  #jobFile(gid) {
    if (!/^[a-f0-9]{16}$/i.test(gid)) throw new Error('GID 应为 16 位十六进制字符。');
    return path.join(this.jobsDir, `${gid.toLowerCase()}.json`);
  }

  tellActive(keys) { return this.#call('tellActive', keys ? [keys] : []); }
  tellWaiting(offset = 0, count = 1000, keys) { return this.#call('tellWaiting', keys ? [offset, count, keys] : [offset, count]); }
  tellStopped(offset = -1, count = 100, keys) { return this.#call('tellStopped', keys ? [offset, count, keys] : [offset, count]); }
  getGlobalStat() { return this.#call('getGlobalStat'); }
  tellStatus(gid, keys) { return this.#call('tellStatus', keys ? [gid, keys] : [gid]); }
  pause(gid) { return this.#call('pause', [gid]); }
  unpause(gid) { return this.#call('unpause', [gid]); }
  remove(gid) { return this.#call('remove', [gid]); }

  async removeDownloadResult(gid) {
    const file = this.#jobFile(gid);
    const result = await this.#call('removeDownloadResult', [gid]);
    await rm(file, { force: true });
    return result;
  }

  purgeDownloadResult() { return this.#call('purgeDownloadResult'); }

  async retry(gid) {
    await this.ensureAria2Running();
    const file = this.#jobFile(gid);
    const release = await lockfile.lock(file, { ...LOCK_OPTIONS, realpath: false });
    try {
      const task = await this.tellStatus(gid, ['status']);
      if (!['error', 'removed'].includes(task.status)) throw new Error('仅可重试失败或已取消的任务。');
      const job = await readJson(file);
      if (!job) throw new Error('找不到此任务的原始下载参数，请重新提交下载地址。');
      const newGid = await this.addUri(job.url, job);
      await this.removeDownloadResult(gid).catch(() => {});
      return newGid;
    } finally {
      await release();
    }
  }
}
