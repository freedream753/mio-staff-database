/**
 * 生成武器展示页公开数据：docs/public/mio/武器/建模数据/manifest.js
 *
 * 数据源：src/建模数据/models/manifest.js（图鉴母清单，177 条）
 *       + scripts/config/weapon-keep.mjs（清单化保留裁决，站务指定）
 *       + 全物品文档WIKI（档案锚点反查）
 *
 * 输出结构（全局变量 WEAPON_PAGE_DATA，JSONP 形式可直接 <script> 引入）：
 *   weapons[]：按 武器型号清单.xlsx 行顺序排列
 *     - id        主图鉴 id（无模型时为 null）
 *     - title     展示名（主 id 图鉴标题；无模型时回退清单武器名）
 *     - kind      武器类别（手枪/步枪/…）
 *     - cover     封面 /mio/武器/*.webp（无图时 null）
 *     - skins[]   模型列表。站务指定：一行 = 一件武器 = 一个标号模型（一对一），
 *                 皮肤仅限清单「同样的模型」列明确列出的第二模型，
 *                 绝大多数武器只有 skins[0] 单模型，不做视角/世界模型分类
 *         { key: 模型数据键, label: 展示名, cover, stats: {verts,tris,meshes}|null }
 *     - link      武器档案库锚点 /weapons/archive#<slug>（标题命中物品条目时）
 *
 * 用法: node scripts/build-weapon-page-data.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { slugify } from './slugify.mjs';
import { WEAPON_ROWS, WEAPON_ARCHIVE_IDS } from './config/weapon-keep.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_MANIFEST = path.join(ROOT, 'src/RXSEND MIO服 WIKI/mio/武器/建模数据/models/manifest.js');
const PUB_DIR = path.join(ROOT, 'docs/public/mio/武器/建模数据');
const PUB_MODELS = path.join(PUB_DIR, 'models');
const ICON_DIR = path.join(ROOT, 'docs/public/mio/武器');
const ITEMS_DOC = path.join(ROOT, 'src/RXSEND MIO服 WIKI/RXSEND MIO服 全物品文档WIKI（MarkDown草版）.md');

// 母清单解析（全局赋值形式：WEAPON_MANIFEST = {...};）
const manRaw = fs.readFileSync(SRC_MANIFEST, 'utf8');
const src = JSON.parse(manRaw.slice(manRaw.indexOf('=') + 1, manRaw.lastIndexOf(';')));
const byId = new Map(src.list.map((x) => [x.id, x]));

// 物品条目名索引（###/#### 标题），供展示名反查武器档案库锚点
const itemNames = new Set([...fs.readFileSync(ITEMS_DOC, 'utf8').matchAll(/^#{3,4} (?!#)(.+)/gm)].map((m) => m[1].trim()));
const archiveLinkOf = (title) => (itemNames.has(title) ? `/weapons/archive#${slugify(title)}` : null);

// 模型文件存在性（以部署目录为准）
const hasModel = (key) => fs.existsSync(path.join(PUB_MODELS, key + '.js'));
// 标号模型文件：取 <id>.js（缺失时回退 <id>_world.js，站务指定一对一单模型）
const modelKeyOf = (id) => {
  if (hasModel(id)) return { key: id, stats: byId.get(id)?.slots?.view ?? null };
  const w = id + '_world';
  if (hasModel(w)) return { key: w, stats: byId.get(id)?.slots?.world ?? null };
  return null;
};
// 封面：图鉴相对路径 ../xxx.webp → /mio/武器/xxx.webp；无图时按 id 探测图标目录
const coverOf = (id, entry) => {
  if (entry?.cover) return '/mio/武器/' + encodeURIComponent(entry.cover.slice(3));
  const hit = fs.readdirSync(ICON_DIR).find((f) => f.toLowerCase() === id.toLowerCase() + '.webp');
  return hit ? '/mio/武器/' + encodeURIComponent(hit) : null;
};
const statOf = (s) => (s ? { verts: s.verts, tris: s.tris, meshes: s.meshes } : null);

// 皮肤展开：主模型（默认）+「同样的模型」列明确标注的第二模型（皮肤）。
// 绝大多数武器无 alias， skins 仅一项；别名 id 无 GLB 数据时不产出皮肤（如 kvd）
function expandSkins(row) {
  const skins = [];
  const push = (id, label, tip) => {
    const entry = byId.get(id);
    if (!entry) return false;
    const mk = modelKeyOf(id);
    if (!mk) return false;
    skins.push({
      key: mk.key,
      label,
      tip: tip ?? mk.key,
      cover: coverOf(id, entry),
      stats: statOf(mk.stats),
    });
    return true;
  };
  push(row.id, '默认');
  if (row.alias) push(row.alias, '皮肤 2', row.alias);
  return skins;
}

const weapons = [];
for (const row of WEAPON_ROWS) {
  const missing = [row.id, row.alias].filter((id) => id && !byId.has(id));
  for (const id of missing) {
    if (id === 'kvd') continue; // 已知：dmr25 的别名无 GLB 数据
    console.error(`警告：保留行 ${row.name} 引用了母清单中不存在的 id: ${id}`);
  }
  const primary = byId.get(row.id);
  const title = primary?.title ?? row.name;
  const kind = primary?.kind ?? null;
  const cover = primary ? coverOf(row.id, primary) : coverOf(row.name, null);
  const skins = expandSkins(row);
  if (row.id && !skins.length) console.error(`警告：保留行 ${row.name}（${row.id}）在部署目录中没有模型文件`);
  weapons.push({ id: row.id, name: row.name, title, kind, cover, skins, link: archiveLinkOf(title) });
}

// 保留完整性校验：母清单 id 必须全部落在 保留(行id∪别名) ∪ 归档 内（防止配置遗漏静默丢数据）
const keepAll = new Set(WEAPON_ROWS.flatMap((r) => [r.id, r.alias]).filter(Boolean));
const archiveAll = new Set(WEAPON_ARCHIVE_IDS);
const leaked = src.list.filter((x) => !keepAll.has(x.id) && !archiveAll.has(x.id)).map((x) => x.id);
if (leaked.length) {
  console.error('母清单中以下 id 未被保留/归档配置覆盖（数据会丢失）: ' + leaked.join(', '));
  process.exitCode = 1;
}

const data = {
  date: new Date().toISOString().slice(0, 10),
  total: weapons.length,
  withModel: weapons.filter((w) => w.skins.length).length,
  weapons,
};
fs.mkdirSync(PUB_DIR, { recursive: true });
fs.writeFileSync(
  path.join(PUB_DIR, 'manifest.js'),
  '// 自动生成（scripts/build-weapon-page-data.mjs）：武器展示页数据（清单化裁剪，站务指定一对一标号模型）\n'
  + 'WEAPON_PAGE_DATA = ' + JSON.stringify(data) + ';\n',
  'utf8'
);
console.log(`生成完成：${data.total} 件武器（含 3D 模型 ${data.withModel} 件，多皮肤武器 ${weapons.filter((w) => w.skins.length > 1).length} 件）`);
