import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';

const app = new App({ name: '下载监控', version: '1.0.1' });
const byId = id => document.getElementById(id);
const labels = { active: '下载中', waiting: '排队中', paused: '已暂停', complete: '已完成', error: '失败', removed: '已取消' };
const actionLabels = { pause: '暂停', resume: '继续', cancel: '取消', retry: '重试' };
const busy = new Set();
let view, timer, connected, polling, refreshPending, generation = 0;

function bytes(value) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit ? 1 : 0)} ${units[unit]}`;
}

function eta(seconds) {
  if (seconds == null) return '—';
  if (seconds < 60) return `${seconds} 秒`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
  return `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds % 3600 / 60)} 分`;
}

function node(tag, className, text) {
  const value = document.createElement(tag);
  if (className) value.className = className;
  if (text != null) value.textContent = text;
  return value;
}

function feedback(message, error = false) {
  const el = byId('feedback');
  el.hidden = !message;
  el.textContent = message;
  el.classList.toggle('error', error);
}

async function copyPath(button, path) {
  try {
    await navigator.clipboard.writeText(path);
    feedback('已复制保存路径。');
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(button);
    selection.removeAllRanges();
    selection.addRange(range);
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Keep the selection for manual copying. */ }
    if (copied) selection.removeAllRanges();
    feedback(copied ? '已复制保存路径。' : '已选中保存路径，可按 Ctrl+C 复制。');
  }
}

function card(stopped) {
  const root = node('article', 'task');
  const top = node('div', 'task-top');
  const name = node('strong', 'task-name');
  const badge = node('span', 'badge');
  top.append(name, badge);
  const host = node('p', 'dim');
  const progressLine = node('div', 'progress-line');
  const track = node('div', 'track');
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  const fill = node('div', 'fill');
  track.append(fill);
  const percent = node('span', 'percent');
  progressLine.append(track, percent);
  const bottom = node('div', 'task-bottom');
  const metrics = node('div', 'metrics');
  const size = node('span');
  const speed = node('span');
  const remaining = node('span');
  const connections = node('span');
  metrics.append(size, speed, remaining, connections);
  const actions = node('div', 'actions');
  const buttons = Object.fromEntries(Object.entries(actionLabels).map(([action, title]) => {
    const button = node('button', '', title);
    button.type = 'button';
    button.addEventListener('click', () => mutate(`app_${action}`, { gid: root.dataset.gid }, root.dataset.gid));
    actions.append(button);
    return [action, button];
  }));
  bottom.append(metrics, actions);
  const copy = node('button', 'copy');
  copy.type = 'button';
  copy.title = '复制保存路径';
  copy.addEventListener('click', () => copyPath(copy, copy.textContent));
  const failure = node('p', 'failure');
  root.append(top, host, progressLine, bottom, failure, copy);
  root.update = task => {
    root.dataset.gid = task.gid;
    name.textContent = task.name;
    badge.textContent = labels[task.status] ?? task.status;
    badge.className = `badge ${task.status}`;
    host.textContent = task.host;
    host.hidden = stopped || !task.host;
    progressLine.hidden = stopped;
    track.setAttribute('aria-label', `${task.name} 下载进度`);
    if (task.percent == null) track.removeAttribute('aria-valuenow');
    else track.setAttribute('aria-valuenow', task.percent.toFixed(1));
    fill.style.width = `${task.percent ?? 0}%`;
    percent.textContent = task.percent == null ? '—' : `${task.percent.toFixed(1)}%`;
    size.textContent = stopped ? bytes(task.completedLength) : `${bytes(task.completedLength)} / ${task.totalLength ? bytes(task.totalLength) : '—'}`;
    speed.textContent = `${bytes(task.downloadSpeed)}/s`;
    remaining.textContent = `剩余 ${eta(task.eta)}`;
    connections.textContent = `${task.connections} 个连接`;
    speed.hidden = remaining.hidden = connections.hidden = stopped;
    buttons.pause.hidden = stopped || task.status === 'paused';
    buttons.resume.hidden = stopped || task.status !== 'paused';
    buttons.cancel.hidden = stopped;
    buttons.retry.hidden = task.status !== 'error';
    for (const button of Object.values(buttons)) button.disabled = busy.has(task.gid);
    failure.textContent = task.status === 'error' ? task.errorMessage || `aria2c 错误 ${task.errorCode || '未知'}` : '';
    failure.hidden = !failure.textContent;
    copy.hidden = task.status !== 'complete' || !task.path;
    if (copy.textContent !== task.path) copy.textContent = task.path;
  };
  return root;
}

function list(id, tasks, stopped) {
  const list = byId(`${id}-list`);
  const previous = new Map([...list.children].map(child => [child.dataset.gid, child]));
  let next = list.firstElementChild;
  for (const task of tasks) {
    const row = previous.get(task.gid) ?? card(stopped);
    previous.delete(task.gid);
    row.update(task);
    if (row !== next) list.insertBefore(row, next);
    next = row.nextElementSibling;
  }
  for (const row of previous.values()) row.remove();
  byId(`${id}-empty`).hidden = tasks.length > 0;
}

function render(next) {
  if (!next?.engine || !next.global) return;
  view = next;
  const { engine, global } = next;
  const active = next.active ?? [];
  const waiting = next.waiting ?? [];
  const paused = next.paused ?? [];
  const stopped = next.stopped ?? [];
  byId('engine-dot').className = engine.running ? 'online' : 'offline';
  byId('engine').textContent = engine.running ? `aria2c ${engine.version} 在线` : 'aria2c 未运行，提交下载后会自动启动';
  byId('default-dir').textContent = engine.defaultDir;
  byId('directory').placeholder = engine.defaultDir;
  byId('speed').textContent = `${bytes(global.downloadSpeed)}/s`;
  byId('counts').textContent = `${active.length} / ${waiting.length} / ${paused.length}`;
  byId('submit').disabled = !connected || busy.has('add');
  byId('clear').disabled = !connected || busy.has('clear') || !stopped.some(task => task.status === 'complete');
  list('active', active, false);
  list('waiting', waiting, false);
  list('paused', paused, false);
  list('stopped', stopped, true);
}

function call(name, args) {
  return app.callServerTool({ name, arguments: args }).then(response => {
    if (response.isError) throw new Error(response.content[0]?.text || '操作失败。');
    return response.structuredContent;
  });
}

function schedule(ms) {
  clearTimeout(timer);
  if (connected) timer = setTimeout(poll, ms);
}

function refresh() {
  if (polling) refreshPending = true;
  else schedule(0);
}

async function poll() {
  if (polling || !connected) return;
  polling = true;
  const current = generation;
  try {
    const next = await call('app_poll_status', {});
    if (current === generation) render(next);
  } catch {
    if (current === generation) {
      byId('engine-dot').className = 'offline';
      byId('engine').textContent = 'aria2c 连接中断，正在重试…';
    }
  } finally {
    polling = false;
    schedule(refreshPending ? 0 : view?.global.numActive > 0 ? 1000 : 3000);
    refreshPending = false;
  }
}

async function mutate(name, args, key) {
  if (!connected || busy.has(key)) return false;
  busy.add(key);
  byId('submit').disabled = busy.has('add');
  render(view);
  feedback('');
  try {
    const result = await call(name, args);
    generation++;
    render(result);
    return true;
  } catch (error) {
    feedback(error.message, true);
    return false;
  } finally {
    busy.delete(key);
    byId('submit').disabled = false;
    render(view);
    refresh();
  }
}

function applyContext(context) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
}

app.ontoolinput = ({ arguments: args }) => {
  if (args?.url && !byId('url').value) byId('url').placeholder = '也可以粘贴新的下载地址';
};
app.ontoolresult = result => {
  if (result.isError) feedback(result.content[0]?.text || '操作失败。', true);
  else {
    generation++;
    render(result.structuredContent);
    refresh();
  }
};
app.onhostcontextchanged = applyContext;
app.onteardown = async () => {
  connected = false;
  clearTimeout(timer);
  return {};
};

byId('add').addEventListener('submit', async event => {
  event.preventDefault();
  const url = byId('url');
  const value = url.value.trim();
  const dir = byId('directory').value.trim();
  if (value && await mutate('app_add_download', { url: value, ...(dir && { dir }) }, 'add')) {
    if (url.value.trim() === value) url.value = '';
    feedback('已加入下载队列。');
  }
});
byId('clear').addEventListener('click', async () => {
  if (await mutate('app_clear_stopped', {}, 'clear')) feedback('已清空已完成记录。');
});

async function connect() {
  try {
    await app.connect();
    connected = true;
    applyContext(app.getHostContext());
    byId('submit').disabled = false;
    render(view);
    refresh();
  } catch (error) {
    byId('engine-dot').className = 'offline';
    byId('engine').textContent = '无法连接 Antigravity';
    feedback(error.message, true);
  }
}
void connect();
