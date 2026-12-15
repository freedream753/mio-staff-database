/**
 * 生成武器展示页公开数据：docs/public/mio/武器/建模数据/manifest.js
 *
 * 数据源：外部数据归档 models_native/manifest_native.js（原生模型编号索引，站务指定权威）
 *       + scripts/config/weapon-keep.mjs（清单 169 行：武器名 + 模型编号）
 *       + src/.../collection.json（图鉴条目，按模型文件路径精确匹配后才采用展示数据）
 *
 * 绑定规则（站务确认）：
 *   - 每行武器严格使用编号对应的原生模型文件（GLB JSONP，与渲染器同格式），禁止代入；
 *   - 一行 = 一件武器 = 一个编号文件，无皮肤；
 *   - 图鉴展示名/类别/封面/档案链接仅在编号文件的 mdl 路径与图鉴条目
 *     model.viewmodel.file / worldmodel.file 精确一致时采用，否则回退清单武器名。
 *
 * 输出（全局变量 WEAPON_PAGE_DATA，JSONP 可直接 <script> 引入）：
 *   weapons[]：按清单行顺序，{ title, name, kind, cover, link,
 *               skins: [{ key, label, tip, cover, stats }] }
 *
 * 用法: node scripts/build-weapon-page-data.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { slugify } from './slugify.mjs';
import { WEAPON_ROWS } from './config/weapon-keep.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const NATIVE_MANIFEST = path.join(ROOT, '归档文件/非必要模型数据/建模数据/models_native/manifest_native.js');
const COLLECTION = path.join(ROOT, 'src/RXSEND MIO服 WIKI/mio/武器/建模数据/collection.json');
const PUB_DIR = path.join(ROOT, 'docs/public/mio/武器/建模数据');
const PUB_MODELS = path.join(PUB_DIR, 'models');
const ICON_DIR = path.join(ROOT, 'docs/public/mio/武器');
const ITEMS_DOC = path.join(ROOT, 'src/RXSEND MIO服 WIKI/RXSEND MIO服 全物品文档WIKI（MarkDown草版）.md');

// 原生编号索引（编号 → { path, key, stem, state, verts, tris, meshes }）
const natRaw = fs.readFileSync(NATIVE_MANIFEST, 'utf8');
const native = JSON.parse(natRaw.slice(natRaw.indexOf('=') + 1, natRaw.lastIndexOf(';')));
const byN = new Map();
for (const a of native.addons) for (const d of a.dirs) for (const f of d.files) byN.set(f.n, f);

// 图鉴条目按模型文件路径索引（小写 mdl 路径 → album，文件级精确匹配，禁止名称推断）
const colRaw = fs.readFileSync(COLLECTION, 'utf8');
const collection = JSON.parse(colRaw.trim().startsWith('WEAPON') ? colRaw.slice(colRaw.indexOf('=') + 1, colRaw.lastIndexOf(';')) : colRaw);
const albumByFile = new Map();
for (const album of collection.albums) {
  for (const f of [album.model?.viewmodel?.file, album.model?.worldmodel?.file]) {
    if (typeof f === 'string' && f) albumByFile.set(f.toLowerCase(), album);
  }
}

// 物品条目名索引（###/#### 标题），供武器档案库锚点反查
const itemNames = new Set([...fs.readFileSync(ITEMS_DOC, 'utf8').matchAll(/^#{3,4} (?!#)(.+)/gm)].map((m) => m[1].trim()));
const archiveLinkOf = (title) => (itemNames.has(title) ? `/weapons/archive#${slugify(title)}` : null);

/* 展示名/类目与原武器页一致（站务指定）：源文档武器索引（H3 武器名 → H2 类目）。
   类目名单与 parse-wiki.mjs 的 WEAPON_CATS 一一对应，新增武器分类需同步两处 */
const WEAPON_CATS = new Set([
  '手枪', '冲锋枪', '步枪', '狙击与精确步枪', '机枪', '霰弹枪', '重武器', '特殊与专属武器', '投掷武器',
]);
const normKey = (s) => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
let docCat = null;
const weaponDoc = new Map(); // 归一化武器名 → { name, kind }（真名 + 源文档 H2 类目）
for (const line of fs.readFileSync(ITEMS_DOC, 'utf8').split(/\r?\n/)) {
  let m = line.match(/^## (?!#)(.+)/);
  if (m) { docCat = WEAPON_CATS.has(m[1].trim()) ? m[1].trim() : null; continue; }
  m = line.match(/^### (?!#)(.+)/);
  if (m && docCat) { const name = m[1].trim(), k = normKey(name); if (!weaponDoc.has(k)) weaponDoc.set(k, { name, kind: docCat }); }
}
/* 两级匹配：全名归一精确命中优先；未命中再按前导拉丁段唯一命中
   （源文档名常带中文后缀，如「AEK-971突击步枪」，与技术 ID 同段即视为同一件）。
   拉丁段重复出现视为歧义（置 null），宁可回退也不误绑 */
const latTok = (s) => { const m = normKey(s).match(/^[a-z0-9]+/); return m ? m[0] : null; };
const latIdx = new Map(); // 前导拉丁段 → 条目（重复段为 null）
for (const v of weaponDoc.values()) { const k = latTok(v.name); if (k) latIdx.set(k, latIdx.has(k) ? null : v); }
const docLookup = (title) => weaponDoc.get(normKey(title)) ?? (latIdx.get(latTok(title)) ?? null);

/* 枪械参数（站务指定 2026-12-11）：数据源 src/RXSEND MIO服 WIKI/RXSEND MIO服 全枪械数据WIKI（MarkDown草版）.md，
   H3 枪名 → 「N. 标题」小节 + 属性/基准两列表格。标准化接入接口（展示页通用渲染，
   后续新增枪械只填 md 即自动适配左右分栏，无需改布局逻辑）：
   params = [{ title, items: [{ label, value }] }]；基准列全留空的枪不发 params，展示页据此跳过参数栏 */
const GUN_DATA = path.join(ROOT, 'src/RXSEND MIO服 WIKI/RXSEND MIO服 全枪械数据WIKI（MarkDown草版）.md');
const paramsByGun = new Map(); // 归一化枪名 → params
{
  let gunKey = null, sec = null;
  for (const line of fs.readFileSync(GUN_DATA, 'utf8').split(/\r?\n/)) {
    let m = line.match(/^### (?!#)(.+)/);
    if (m) { gunKey = normKey(m[1].trim()); sec = null; paramsByGun.set(gunKey, []); continue; }
    if (!gunKey) continue;
    m = line.match(/^\s*\d+\.\s*(.+)/);
    if (m) { sec = { title: m[1].trim(), items: [] }; paramsByGun.get(gunKey).push(sec); continue; }
    m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*$/);
    if (m && sec) {
      const [label, value] = [m[1], m[2]];
      if (label === '属性' || /^[:\-\s]*$/.test(label)) continue; // 表头/对齐行
      if (value) sec.items.push({ label, value });
    }
  }
  for (const [k, params] of paramsByGun) {
    const filled = params.filter((s) => s.items.length);
    if (filled.length) paramsByGun.set(k, filled);
    else paramsByGun.delete(k);
  }
}
/* 类目后缀规则（站务指定：xlsx 展示名自带类目后缀，如「M250机枪」「MORS大狙」）：
   原武器页未命中时按名称后缀归类，判定顺序不可调换（狙击/栓动名内含「步枪」字样） */
const kindOfName = (name) => {
  if (/狙击|大狙|栓动|精确步枪/.test(name)) return '狙击与精确步枪';
  if (name === '莫辛纳甘') return '狙击与精确步枪'; // 栓动步枪，源文档无条目，按枪械属性归类（站务指定）
  if (/机枪/.test(name)) return '机枪';
  if (/冲锋/.test(name)) return '冲锋枪';
  if (/霰弹|散弹/.test(name)) return '霰弹枪';
  if (/手枪/.test(name)) return '手枪';
  if (/火箭筒|发射器|榴弹/.test(name)) return '重武器';
  if (/步枪/.test(name)) return '步枪';
  return null;
};
const hasModel = (key) => fs.existsSync(path.join(PUB_MODELS, key + '.js'));
const ICONS = fs.readdirSync(ICON_DIR);
const iconOf = (name) => {
  // 展示名常带中文后缀（如「L85突击步枪」）：先按全名找图标，再按前导拉丁段回退（l85.webp）
  const hit = ICONS.find((f) => f.toLowerCase() === name.toLowerCase() + '.webp')
    ?? ICONS.find((f) => f.toLowerCase() === (name.toLowerCase().match(/^[a-z0-9]+/)?.[0] ?? '') + '.webp');
  return hit ? '/mio/武器/' + encodeURIComponent(hit) : null;
};

const weapons = [];
const problems = [];
const excluded = [];
/* 单件取景微调（站务指定 2026-12-10）：dist 系数乘数，>1 缩小取景中的模型 */
const ZOOM_HINTS = {
  'M134机枪': 2.6, // 六管加特林模型体量偏大，取景缩小（1.3/1.8 仍偏大，继续加大）
};
/* 类目级取景微调（站务指定 2026-12-10）：整类缩放，单件 ZOOM_HINTS 优先 */
const KIND_ZOOM = {
  '手枪': 1.5, // 手枪体量小，统一缩小取景
};
/* 仅保留枪械（站务指定 2026-12-10）：排除投掷物/爆炸物、近战武器与道具等非枪械模型。
   三层判定：清单 ID 黑名单（逐项经模型文件路径核实）；
   源文档类目「投掷武器」；图鉴 kind 属投掷/爆炸/近战一族 */
const NON_GUN_ALBUM_KINDS = new Set(['投掷物/爆炸物', '战术投掷物', '近战武器']);
const NON_GUN_IDS = new Set([
  'C4', // 炸药（rx_mio/qiutian/c4），非枪械；清单 2026-12-10 更新后以展示名留存
]);
const nonGunReason = (row, docHit, album) => {
  if (NON_GUN_IDS.has(row.name)) return '清单 ID 黑名单（非枪械道具/投掷物/近战）';
  if (docHit?.kind === '投掷武器') return '源文档类目「投掷武器」';
  if (NON_GUN_ALBUM_KINDS.has(album?.kind ?? '')) return '图鉴 kind 属投掷/爆炸/近战';
  return null;
};
for (const row of WEAPON_ROWS) {
  const file = byN.get(row.n);
  if (!file || file.state !== 'converted') {
    problems.push(`${row.name}: 编号 #${row.n} 不存在或未转换`);
    continue;
  }
  const album = albumByFile.get(file.path.toLowerCase());
  // 展示名（站务指定 2026-12-10）：xlsx 武器列展示名为权威——先按清单名对齐原武器页
  // （命中原武器页条目时用其真名与 H2 类目），未命中直接用清单展示名；
  // 图鉴标题不再作为名称来源，仅其 kind 参与枪械过滤
  const docHit = docLookup(row.name) ?? docLookup(album?.title ?? '');
  // 仅保留枪械（站务指定）：非枪械模型跳过，不进展示页也不部署
  const reason = nonGunReason(row, docHit, album);
  if (reason) { excluded.push(`${row.name}(${reason})`); continue; }
  if (!hasModel(file.key)) {
    problems.push(`${row.name}: 编号文件 ${file.key}.js 未部署到 public/models`);
    continue;
  }
  const title = docHit?.name ?? row.name;
  const kind = docHit?.kind ?? kindOfName(row.name);
  const params = paramsByGun.get(normKey(row.name)) ?? paramsByGun.get(normKey(title)) ?? null;
  weapons.push({
    id: album?.id ?? null,
    name: row.name,
    num: row.n,
    title,
    kind,
    zoom: ZOOM_HINTS[row.name] ?? KIND_ZOOM[kind] ?? null,
    cover: album?.cover ? '/mio/武器/' + encodeURIComponent(album.cover.slice(3)) : iconOf(row.name),
    link: archiveLinkOf(title),
    skins: [{
      key: file.key,
      label: '默认',
      tip: file.path,
      stats: { verts: file.verts, tris: file.tris, meshes: file.meshes },
    }],
    ...(params ? { params } : {}),
  });
}

/* 排序（站务指定 2026-12-10）：切换顺序按索引列表走——武器按类目分组排序
   （WEAPON_CATS 顺序，组内保持清单行序），左右切换/滚轮顺序与侧边栏目录完全一致 */
const CAT_ORDER = ['手枪', '冲锋枪', '步枪', '狙击与精确步枪', '机枪', '霰弹枪', '重武器', '特殊与专属武器'];
weapons.sort((a, b) => CAT_ORDER.indexOf(a.kind) - CAT_ORDER.indexOf(b.kind));

/* 重名检测：页面哈希路由按武器名直达（findIndex 恒命中首件），重名的第二件只能靠索引点击
   或编号搜索到达。展示名权威在清单 xlsx，区分名需站务改表——此处仅告警不中止 */
const nameCount = new Map();
for (const w of weapons) nameCount.set(w.name, (nameCount.get(w.name) ?? 0) + 1);
const dupNames = [...nameCount.entries()].filter(([, c]) => c > 1).map(([n, c]) => `${n} ×${c}`);
if (dupNames.length) console.warn('重名告警（哈希直达只命中首件，建议清单中区分展示名）：\n  ' + dupNames.join('\n  '));

if (problems.length) {
  console.error('绑定异常（中止生成）:\n  ' + problems.join('\n  '));
  process.exitCode = 1;
}

const data = {
  date: new Date().toISOString().slice(0, 10),
  source: '武器型号清单.xlsx 编号绑定（native.html 虚拟编号，站务指定）',
  total: weapons.length,
  withModel: weapons.length,
  weapons,
};
fs.mkdirSync(PUB_DIR, { recursive: true });
fs.writeFileSync(
  path.join(PUB_DIR, 'manifest.js'),
  '// 自动生成（scripts/build-weapon-page-data.mjs）：武器展示页数据（编号严格绑定，站务指定单模型无皮肤）\n'
  + 'WEAPON_PAGE_DATA = ' + JSON.stringify(data) + ';\n',
  'utf8'
);
console.log(`生成完成：${data.total} 件枪械，全部按编号绑定单模型（图鉴级展示 ${weapons.filter((w) => w.id).length} 件）`);
if (excluded.length) console.log(`排除非枪械 ${excluded.length} 件：\n  ` + excluded.join('\n  '));
