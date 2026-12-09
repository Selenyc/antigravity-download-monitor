#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { Aria2Manager, defaultDir } from '../src/aria2-manager.mjs';
import { describeSnapshot, formatBytes, formatEta, outputOptions, snapshot, STATUS_LABELS, waitForDownload } from '../src/downloads.mjs';

const usage = `用法：
  agydl <url> [-o <文件路径或目录>] [--filename <文件名>] [--wait | --no-wait]
        [--header "K: V"] [--proxy <url>] [--json]
  agydl status [--json]
  agydl pause|resume|cancel <gid> [--json]
默认等待下载完成，保存到 ${defaultDir()}。
--json 时 JSON 走 stdout，进度走 stderr。`;

let json = process.argv.slice(2).includes('--json');
try {
  const { values, positionals, tokens } = parseArgs({
    allowPositionals: true, tokens: true,
    options: {
      output: { type: 'string', short: 'o' }, filename: { type: 'string' },
      wait: { type: 'boolean' }, 'no-wait': { type: 'boolean' }, header: { type: 'string', multiple: true },
      proxy: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  json = Boolean(values.json);
  const engine = new Aria2Manager();
  const [command, gid] = positionals;
  const controls = { pause: 'pause', resume: 'unpause', cancel: 'remove' };
  if (values.help) {
    console.log(usage);
  } else if (!command) {
    throw new Error(usage);
  } else if (command === 'status' || Object.hasOwn(controls, command)) {
    const unexpected = tokens.find(token => token.kind === 'option' && token.name !== 'json');
    if (unexpected) throw new Error(`${command} 不接受 ${unexpected.rawName}。`);
    if (command === 'status') {
      if (positionals.length !== 1) throw new Error('用法：agydl status [--json]');
      const view = await snapshot(engine);
      console.log(json ? JSON.stringify(view) : describeSnapshot(view));
    } else {
      if (positionals.length !== 2 || !/^[0-9a-f]{16}$/i.test(gid)) throw new Error(`用法：agydl ${command} <gid>`);
      const result = await engine[controls[command]](gid.toLowerCase());
      console.log(json ? JSON.stringify({ gid: result, action: command }) : result);
    }
  } else {
    if (positionals.length !== 1 || values.wait && values['no-wait']) throw new Error(usage);
    const output = await outputOptions(values.output, values.filename);
    const taskId = await engine.addUri(command, { ...output, headers: values.header, proxy: values.proxy });
    if (values['no-wait']) {
      console.log(json ? JSON.stringify({ gid: taskId }) : taskId);
    } else {
      const task = await waitForDownload(engine, taskId, {
        onProgress(current) {
          const percent = current.percent == null ? '—' : `${current.percent.toFixed(1)}%`;
          const line = `[${percent}] ${formatBytes(current.completedLength)} / ${formatBytes(current.totalLength)} | ${formatBytes(current.downloadSpeed)}/s | ETA ${formatEta(current.eta)} | ${STATUS_LABELS[current.status]}`;
          (json ? console.error : console.log)(line);
        },
      });
      if (json) console.log(JSON.stringify(task));
      if (task.status === 'complete') {
        if (!json) console.log(task.path);
      } else {
        console.error(task.errorMessage || STATUS_LABELS[task.status]);
        process.exitCode = 1;
      }
    }
  }
} catch (error) {
  if (json) console.log(JSON.stringify({ error: error.message }));
  else console.error(error.message);
  process.exitCode = 1;
}
