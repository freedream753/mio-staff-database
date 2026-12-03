/**
 * golden 快照测试：比对 parse-wiki 当前输出与基线快照（scripts/golden/baseline）。
 * 任何影响生成结果的脚本改动（迁移映射、重构规则表等）跑一次即可确认输出零漂移。
 * 用法:
 *   node scripts/golden-check.mjs            重建 .current 并与基线逐字节比对
 *   node scripts/golden-check.mjs --update   重建基线（差异确认无误后 git 提交）
 *
 * 基线目录 git 跟踪；.current 为临时产物，已在 .gitignore 中排除。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const GOLDEN_DIR = path.join(ROOT, 'scripts/golden');
const BASELINE = path.join(GOLDEN_DIR, 'baseline');
const CURRENT = path.join(GOLDEN_DIR, '.current');
// 快照覆盖范围：五个生成目录 + factions.json（gen-sidebar 的侧边栏数据源）
const SCOPE = ['characters', 'factions', 'events', 'items', '5k'];

const runParse = (outDir) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/parse-wiki.mjs'), `--out=${outDir}`], {
    stdio: 'inherit',
  });
  if (r.status !== 0) {
    console.error('golden-check：parse-wiki 运行失败，中止比对');
    process.exit(1);
  }
};

/** 递归收集相对路径集合（快照范围内全部文件） */
function listFiles(dir, rel = '') {
  const out = new Map(); // 相对路径 → 绝对路径
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${f.name}` : f.name;
    if (f.isDirectory()) for (const [k, v] of listFiles(path.join(dir, f.name), r)) out.set(k, v);
    else out.set(r.replaceAll('\\', '/'), path.join(dir, f.name));
  }
  return out;
}

const update = process.argv.includes('--update');
if (update) {
  runParse(BASELINE);
  console.log('\n基线已重建：scripts/golden/baseline');
  console.log('请人工审查差异后提交：git status → git add scripts/golden/baseline → git diff --cached scripts/golden/baseline');
  process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
  console.error('基线不存在，请先运行：npm run golden:update');
  process.exit(1);
}

runParse(CURRENT);

const base = listFiles(BASELINE);
const cur = listFiles(CURRENT);
const onlyInBase = [...base.keys()].filter((k) => !cur.has(k));
const onlyInCur = [...cur.keys()].filter((k) => !base.has(k));
const changed = [...base.keys()].filter((k) => cur.has(k) && !fs.readFileSync(base.get(k)).equals(fs.readFileSync(cur.get(k))));

if (!onlyInBase.length && !onlyInCur.length && !changed.length) {
  console.log(`golden-check 通过：${cur.size} 个文件与基线完全一致`);
  process.exit(0);
}

const firstDiffLine = (a, b) => {
  const la = fs.readFileSync(a, 'utf8').split(/\r?\n/);
  const lb = fs.readFileSync(b, 'utf8').split(/\r?\n/);
  for (let i = 0; i < Math.max(la.length, lb.length); i++) if (la[i] !== lb[i]) return `第 ${i + 1} 行`;
  return '';
};
console.log(`golden-check 失败：基线 ${base.size} 个 / 当前 ${cur.size} 个文件，存在差异`);
for (const k of onlyInBase) console.log(`  仅基线有:   ${k}`);
for (const k of onlyInCur) console.log(`  仅当前有:   ${k}`);
for (const k of changed) console.log(`  内容不同:   ${k}（${firstDiffLine(base.get(k), cur.get(k))}起）`);
console.log('确认差异为预期后重建基线：npm run golden:update');
process.exit(1);
