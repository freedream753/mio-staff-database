/**
 * 源数据监听：src/ 下任何 Markdown 变动后自动重跑 parse-wiki（500ms 防抖），
 * dev 体验与普通 Vite 项目对齐——改完源数据保存即见。
 * 用法: node scripts/watch.mjs   （另开终端跑，配合 npm run docs:dev 使用）
 *
 * 已知限制：增删页面改变侧边栏结构时仍需重启 docs:dev
 * （gen-sidebar 在 config 加载时运行，内容热更新不改侧边栏）。
 * 监听对象是 src/，parse-wiki 清空的是 docs/ 输出目录，监听句柄不受影响。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src');
let timer = null;
let running = false;
let dirty = false; // 重建期间再触发时合并为一次重建

const now = () => new Date().toLocaleTimeString('zh-CN', { hour12: false });

const rebuild = () => {
  running = true;
  console.log(`\n[${now()}] 源数据变更，重新生成…`);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/parse-wiki.mjs')], { stdio: 'inherit' });
  console.log(`[${now()}] 重建${r.status === 0 ? '完成' : `失败（exit ${r.status}）`}`);
  running = false;
  /* dirty 分支当前不可达：spawnSync 同步阻塞事件循环，watcher 回调只能在
     running 复位后处理（走下方防抖路径，行为等价）。保留此机制：
     未来 spawnSync 改为异步 spawn 时，重建期间的变更事件将依赖 dirty 合并 */
  if (dirty) {
    dirty = false;
    rebuild();
  }
};

fs.watch(SRC, { recursive: true }, (_event, filename) => {
  // filename 为 null 的事件（Windows 下目录级变更偶发）直接忽略：
  // 真实 .md 变更几乎总会伴随带文件名的事件触发重建，null 事件只带来无谓空转
  if (!filename || !String(filename).endsWith('.md')) return;
  if (running) {
    dirty = true;
    return;
  }
  clearTimeout(timer);
  timer = setTimeout(rebuild, 500);
});

console.log(`监听中：${SRC}`);
console.log('Ctrl+C 退出。增删页面（侧边栏结构变化）需重启 npm run docs:dev');
rebuild(); // 启动时先重建一次，保证与源数据一致
