import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Aria2Manager } from './aria2-manager.mjs';
import { describeSnapshot, outputOptions, peekSnapshot, snapshot, STATUS_LABELS, waitForDownload } from './downloads.mjs';

const { values } = parseArgs({ options: { 'data-dir': { type: 'string' } } });
const engine = new Aria2Manager(values['data-dir']);
const server = new McpServer({ name: 'download-monitor', version: '1.0.1' }, { capabilities: { tools: {}, resources: {} } });
const uri = 'ui://download-monitor/app.html';
const mimeType = 'text/html;profile=mcp-app';
const resourceMeta = { ui: { prefersBorder: false, permissions: { clipboardWrite: {} } } };
const sidebar = { type: 'aux_pane', title: '下载监控' };
const startSidebar = { type: 'aux_pane', title: '新建下载' };
const fullPage = { type: 'global', title: '下载监控' };
const viewMeta = (...entrypoints) => ({ ui: { resourceUri: uri }, 'com.google.antigravity/ui': { entrypoints } });
const appMeta = { ui: { visibility: ['app'] } };
const gid = z.string().regex(/^[a-f0-9]{16}$/i).transform(value => value.toLowerCase());
const text = z.string().trim().min(1);

server.registerResource('下载监控', uri, { mimeType, _meta: resourceMeta }, async () => ({
  contents: [{ uri, mimeType, _meta: resourceMeta, text: await readFile(new URL('../dist/app.html', import.meta.url), 'utf8') }],
}));

function result(view, action = '') {
  return { content: [{ type: 'text', text: action ? `${action}\n${describeSnapshot(view)}` : describeSnapshot(view) }], structuredContent: view };
}

function tool(name, description, inputSchema, meta, callback, annotations) {
  server.registerTool(name, { description, inputSchema, _meta: meta, annotations }, callback);
}

const readOnly = { readOnlyHint: true, openWorldHint: false };
const controlMethods = { pause: 'pause', resume: 'unpause', cancel: 'remove', retry: 'retry' };
const controlLabels = { pause: '已暂停', resume: '已继续', cancel: '已取消', retry: '已重试' };
async function control(taskId, action) {
  const updated = await engine[controlMethods[action]](taskId);
  return result({ ...await snapshot(engine), gid: updated }, `${controlLabels[action]} ${updated}`);
}

// Read-only views never create directories and never start aria2c.
const inspect = async () => result(await peekSnapshot(engine));

tool('open_download_monitor', '打开侧边栏或全页下载监控，查看 aria2c 下载队列。只读：不会启动 aria2c，未运行时返回离线状态。', {}, viewMeta(sidebar, fullPage),
  inspect, readOnly);

tool('start_download', '使用 aria2c 下载 URL 并打开侧边栏。下载时提供 url，侧栏菜单可用空参数打开面板。默认入队即返回，wait 可等待下载结束。默认只能写入默认下载目录及其子目录，默认拒绝本机与内网地址。', {
  url: text.optional(), output_path: text.optional(), filename: text.optional(),
  headers: z.array(text).optional(), proxy: text.optional(), wait: z.boolean().default(false),
}, viewMeta(startSidebar), async ({ url, output_path, filename, headers, proxy, wait }, { signal }) => {
  if (!url) {
    if (output_path || filename || headers || proxy || wait) throw new Error('开始下载需要 URL。');
    return inspect();
  }
  const options = await outputOptions(output_path, filename);
  const taskId = await engine.addUri(url, { ...options, headers, proxy });
  if (!wait) return result({ ...await snapshot(engine), gid: taskId }, `已提交 ${taskId}`);
  const task = await waitForDownload(engine, taskId, { signal });
  return {
    ...result({ ...await snapshot(engine), gid: task.gid, task }, `${STATUS_LABELS[task.status]} ${task.path || task.name} ${task.errorMessage}`.trim()),
    isError: task.status !== 'complete',
  };
});

tool('list_downloads', '查看下载中、排队中、已暂停、已完成或失败的下载与全局速度。只读：不会启动 aria2c，未运行时返回离线状态。', {}, undefined,
  inspect, readOnly);

tool('control_download', '通过 GID 暂停、继续、取消或重试下载。', {
  gid, action: z.enum(['pause', 'resume', 'cancel', 'retry']),
}, undefined, async ({ gid: taskId, action }) => control(taskId, action));

tool('app_poll_status', '轮询下载监控数据。只读：不会启动 aria2c。', {}, appMeta, inspect, readOnly);
tool('app_add_download', '从下载面板提交 URL。保存目录必须在默认下载目录内。', { url: text, dir: text.optional() }, appMeta,
  async ({ url, dir }) => {
    const taskId = await engine.addUri(url, { dir });
    return result({ ...await snapshot(engine), gid: taskId }, `已提交 ${taskId}`);
  });
for (const [action, label] of Object.entries(controlLabels)) {
  tool(`app_${action}`, `${label.slice(1)}下载任务。`, { gid }, appMeta, async ({ gid: taskId }) => control(taskId, action));
}
tool('app_clear_stopped', '清空已完成的下载记录，保留失败任务和磁盘上的文件。', {}, appMeta, async () => {
  const stopped = await engine.tellStopped(0, 1000, ['gid', 'status']);
  let removed = 0;
  for (const task of stopped) {
    if (task.status !== 'complete') continue;
    try {
      await engine.removeDownloadResult(task.gid);
      removed++;
    } catch (error) {
      // A second open view may have cleared the same entry before this request.
      const current = await engine.tellStopped(0, 1000, ['gid']);
      if (current.some(item => item.gid === task.gid)) throw error;
    }
  }
  return result(await snapshot(engine), `已清空 ${removed} 条已完成记录`);
});

await server.connect(new StdioServerTransport());
