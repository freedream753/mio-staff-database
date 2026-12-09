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
 *     - skins[]   皮肤列表（站务指定：一对多模型全部保留，按皮肤展示，不做视角/世界分类）
 *         { key: 模型数据键, label: 展示名, cover, stats: {verts,tris,meshes}|null }
 *     - link      武器档案库锚点 /weapons/archive#<slug>（标题命中物品条目时）
 *
 * 用法: node scripts/build-weapon-page-data.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { slugify } from './slugify.mjs';
import { WEAPON_KEEP_GROUPS } from './config/weapon-keep.mjs';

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

// 模型文件存在性（以部署目录为准，缺文件的皮肤不输出）
const hasModel = (key) => fs.existsSync(path.join(PUB_MODELS, key + '.js'));
// 封面：图鉴相对路径 ../xxx.webp → /mio/武器/xxx.webp；无图时按 id 探测图标目录
const coverOf = (id, entry) => {
  if (entry?.cover) return '/mio/武器/' + encodeURIComponent(entry.cover.slice(3));
  const hit = fs.readdirSync(ICON_DIR).find((f) => f.toLowerCase() === id.toLowerCase() + '.webp');
  return hit ? '/mio/武器/' + encodeURIComponent(hit) : null;
};

// 皮肤展开：组内每个 id 的 基础模型 → _world → 可选文件变体（一对多保留为不同皮肤）
// 展示名不区分视角/世界（站务指定）：首个皮肤「默认」，其余「皮肤 N」，原始键放 tooltip 字段
function expandSkins(ids) {
  const skins = [];
  for (const id of ids) {
    const entry = byId.get(id);
    if (!entry) continue;
    const push = (key, stats) => {
      if (!hasModel(key)) return;
      skins.push({
        key,
        label: skins.length === 0 ? '默认' : `皮肤 ${skins.length + 1}`,
        tip: key,
        cover: coverOf(id, entry),
        stats: stats ? { verts: stats.verts, tris: stats.tris, meshes: stats.meshes } : null,
      });
    };
    push(id, entry.slots?.view ?? null);
    push(id + '_world', entry.slots?.world ?? null);
    for (const v of entry.variants ?? []) push(v.key, { verts: v.verts, tris: v.tris, meshes: v.meshes });
  }
  return skins;
}

const weapons = [];
for (const g of WEAPON_KEEP_GROUPS) {
  const ids = g.ids.filter((id) => byId.has(id));
  const missing = g.ids.filter((id) => !byId.has(id));
  if (missing.length) console.error(`警告：保留组 ${g.name} 引用了母清单中不存在的 id: ${missing.join(',')}`);
  const primary = byId.get(ids[0]);
  const title = primary?.title ?? g.name;
  const kind = primary?.kind ?? null;
  const cover = ids.length ? coverOf(ids[0], primary) : coverOf(g.name, null);
  const skins = expandSkins(ids);
  if (ids.length && !skins.length) console.error(`警告：保留组 ${g.name}（${ids.join(',')}）在部署目录中没有模型文件`);
  weapons.push({
    id: ids[0] ?? null,
    name: g.name,
    title,
    kind,
    cover,
    skins,
    link: archiveLinkOf(title),
  });
}

// 保留完整性校验：母清单 id 必须全部落在 保留 ∪ 归档 内（防止配置遗漏静默丢数据）
const keepAll = new Set(WEAPON_KEEP_GROUPS.flatMap((g) => g.ids));
import { WEAPON_ARCHIVE_IDS } from './config/weapon-keep.mjs';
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
  '// 自动生成（scripts/build-weapon-page-data.mjs）：武器展示页数据（清单化裁剪 + 皮肤展开）\n'
  + 'WEAPON_PAGE_DATA = ' + JSON.stringify(data) + ';\n',
  'utf8'
);
console.log(`生成完成：${data.total} 件武器（含 3D 模型 ${data.withModel} 件，皮肤总数 ${weapons.reduce((n, w) => n + w.skins.length, 0)} 个）`);
