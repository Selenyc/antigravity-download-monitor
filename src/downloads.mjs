import { stat } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { defaultDir } from './aria2-manager.mjs';

const STATUS_KEYS = ['gid', 'status', 'totalLength', 'completedLength', 'downloadSpeed', 'connections', 'dir', 'files', 'errorCode', 'errorMessage', 'bittorrent'];
export const STATUS_LABELS = { active: '下载中', waiting: '排队中', paused: '已暂停', complete: '已完成', error: '失败', removed: '已取消' };

export async function outputOptions(outputPath, filename) {
  if (!outputPath) return { dir: defaultDir(), out: filename };
  const target = path.resolve(outputPath);
  const info = await stat(target).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (filename || /[\\/]$/.test(outputPath) || info?.isDirectory()) return { dir: target, out: filename };
  const parent = await stat(path.dirname(target)).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (info?.isFile() || path.extname(target) || parent?.isDirectory()) {
    return { dir: path.dirname(target), out: path.basename(target) };
  }
  return { dir: target };
}

export function formatBytes(value, decimals = 1) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const index = value > 0 ? Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1) : 0;
  return `${(value / (1024 ** index)).toFixed(index ? decimals : 0)} ${units[index]}`;
}

export function formatEta(seconds) {
  if (seconds == null) return '—';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;
}

export function taskInfo(task) {
  const firstFile = task.files?.find(file => file.selected !== 'false') ?? task.files?.[0];
  const files = task.files?.filter(file => file.selected !== 'false' && file.path) ?? [];
  const uri = URL.parse(firstFile?.uris?.[0]?.uri ?? '');
  const torrentName = task.bittorrent?.info?.name;
  const location = files.length > 1 && torrentName ? path.join(task.dir, torrentName) : firstFile?.path;
  const finalPath = location ? path.normalize(location) : '';
  const name = torrentName || path.basename(finalPath) || (uri && path.posix.basename(uri.pathname)) || task.gid;
  const totalLength = Number(task.totalLength) || 0;
  const completedLength = Number(task.completedLength) || 0;
  const downloadSpeed = Number(task.downloadSpeed) || 0;
  return {
    gid: task.gid, status: task.status, name, host: uri?.hostname ?? '', path: finalPath,
    totalLength, completedLength, downloadSpeed, connections: Number(task.connections) || 0,
    percent: task.status === 'complete' ? 100 : totalLength > 0 ? Math.min(100, completedLength / totalLength * 100) : null,
    eta: downloadSpeed > 0 && totalLength > 0 ? Math.ceil(Math.max(0, totalLength - completedLength) / downloadSpeed) : null,
    errorCode: task.errorCode ?? '', errorMessage: task.errorMessage ?? '',
  };
}

export async function snapshot(engine) {
  const state = await engine.ensureAria2Running();
  const [global, active, waiting, stopped] = await engine.queue(STATUS_KEYS);
  return {
    engine: { running: true, version: state.version, port: state.port, defaultDir: state.defaultDir },
    global: Object.fromEntries(['downloadSpeed', 'numActive', 'numWaiting', 'numStopped'].map(key => [key, Number(global[key]) || 0])),
    active: active.map(taskInfo), waiting: waiting.map(taskInfo), stopped: stopped.map(taskInfo),
  };
}

export async function waitForDownload(engine, gid, { onProgress, signal } = {}) {
  let lastReport = -Infinity;
  let lastStatus;
  for (;;) {
    signal?.throwIfAborted();
    const raw = await engine.tellStatus(gid, [...STATUS_KEYS, 'followedBy']);
    if (raw.status === 'complete' && raw.followedBy?.length) {
      gid = raw.followedBy[0];
      lastStatus = undefined;
      continue;
    }
    const task = taskInfo(raw);
    const now = performance.now();
    if (task.status !== lastStatus || now - lastReport >= 3000) {
      onProgress?.(task);
      lastStatus = task.status;
      lastReport = now;
    }
    if (['complete', 'error', 'removed'].includes(task.status)) return task;
    await delay(500, undefined, { signal });
  }
}

export function describeSnapshot(view) {
  const heading = `aria2c ${view.engine.version}，${view.global.numActive} 项活跃，${view.global.numWaiting} 项排队或暂停，${view.global.numStopped} 项已停止，总速度 ${formatBytes(view.global.downloadSpeed)}/s`;
  const tasks = [...view.active, ...view.waiting, ...view.stopped];
  return [heading, ...tasks.slice(0, 12).map(task => {
    const detail = task.status === 'complete' ? task.path : task.errorMessage || `${formatBytes(task.completedLength)} / ${formatBytes(task.totalLength)}`;
    return `${task.gid}  ${STATUS_LABELS[task.status] ?? task.status}  ${task.name}  ${detail}`;
  }), ...(tasks.length > 12 ? ['其余任务见结构化结果。'] : [])].join('\n');
}
