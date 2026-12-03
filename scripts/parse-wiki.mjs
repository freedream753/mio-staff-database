/**
 * 从 src/RXSEND MIO服 WIKI 的 Markdown 数据源重建站点内容。
 * 用法: node scripts/parse-wiki.mjs [--out=<目录>]
 *   --out  输出根目录（默认 docs，golden 快照测试重定向到 scripts/golden/.current 等目录）
 *
 * 输入:
 *   RXSEND MIO服 全角色文档WIKI（MarkDown草版）.md        H1大类 → H2阵营 → H3角色
 *   RXSEND MIO服 全角色文档WIKI 5K模式（MarkDown草版）.md   H3分组/独立角色 → H4角色
 *   RXSEND MIO服 全事件文档WIKI（MarkDown草版）.md         H2分类 → 事件表格
 *   RXSEND MIO服 全物品文档WIKI（MarkDown草版）.md         H2类别 → H3物品
 * 输出: <输出根目录>/characters、factions、events、items、5k 下的 Markdown + <输出根目录>/.vitepress/factions.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { slugify } from './slugify.mjs';
import { FACTION_TAG_LINKS, FACTION_TAG_NO_LINK, factionTagPattern } from './faction-tags.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src/RXSEND MIO服 WIKI');
// --out=<dir>：输出根目录重定向（供 golden 快照测试使用），默认 docs。
// 注意：/mio/ 资源大小写索引（MIO_DIR）始终指向真实 docs/public/mio，不随输出目录变化
const outArg = process.argv.slice(2).find((a) => a.startsWith('--out='));
const outRoot = outArg ? path.resolve(ROOT, outArg.slice('--out='.length)) : path.join(ROOT, 'docs');
const OUT = {
  chars: path.join(outRoot, 'characters'),
  factions: path.join(outRoot, 'factions'),
  events: path.join(outRoot, 'events'),
  items: path.join(outRoot, 'items'),
  fivek: path.join(outRoot, '5k'),
};
for (const d of Object.values(OUT)) fs.mkdirSync(d, { recursive: true });

const readRaw = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const sanitize = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '').replace(/^[.]+/, '');
const enc = encodeURIComponent;
// YAML 双引号转义（角色名含 " 时必须转义，否则 frontmatter 解析失败）
const yamlStr = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
// 源数据中个别图片引用与实际文件名不符的修正表（源路径 → 实际路径）
const IMG_FIX = {
  '/mio/武器/famas%20(2).webp': '/mio/武器/famas.webp',
  '/mio/武器/famas%20(2': '/mio/武器/famas.webp',
};

// /mio/ 资源真实文件名索引：对引用做大小写校正。
// Windows 文件系统大小写不敏感，源数据的错误大小写在本地难以察觉；
// 但 VitePress dev 的模块解析与 GitHub Pages 的文件服务均区分大小写，
// 错误大小写会导致 dev 下整页 404（import 失败）或生产环境图片 404。
const MIO_DIR = path.join(ROOT, 'docs/public/mio');
const mioFileIndex = new Map(); // 小写相对路径 → 实际相对路径
(function indexMio(dir, rel = '') {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${f.name}` : f.name;
    if (f.isDirectory()) indexMio(path.join(dir, f.name), r);
    else mioFileIndex.set(r.toLowerCase().replaceAll('\\', '/'), r.replaceAll('\\', '/'));
  }
})(MIO_DIR);
const correctMioCase = (url) => {
  const m = url.match(/^\/mio\/(.+)$/);
  if (!m) return url;
  const rel = decodeURIComponent(m[1]).replaceAll('\\', '/');
  const fixed = mioFileIndex.get(rel.toLowerCase());
  // 命中实际文件时按真实大小写返回；未命中（资源确实缺失）保持原样，交由 audit 报告
  return fixed ? '/mio/' + fixed.replace(/ /g, '%20') : url;
};
const read = (f) =>
  readRaw(f)
    .replaceAll('mio/武器/famas%20(2).webp', 'mio/武器/famas.webp') // 源引用错误：URL 缺闭合括号、以 (2 结尾
    .replaceAll('mio/武器/famas%20(2)', 'mio/武器/famas.webp')
    // 站务指定：所有展示给用户看的中文弯引号统一替换为英文引号（仅正文展示层，
    // 标题行无弯引号，不影响页面路径与锚点）
    .replaceAll('“', '"')
    .replaceAll('”', '"');
const fixImg = (t) =>
  t
    .replaceAll('](mio/', '](/mio/')
    // 路径内允许一层成对括号（如 g36%20(2).webp）
    .replace(/\]\((\/mio\/(?:[^()\s]|\([^)]*\))+)\)/g, (m, p) => {
      const mapped = IMG_FIX[p] ?? p;
      return '](' + correctMioCase(mapped) + ')';
    });

// ---------------- 通用解析工具 ----------------

function splitCells(line) {
  return line
    .replace(/^\s*\|/, '')
    .replace(/\|\s*$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replaceAll('\\|', '|'));
}

/** 收集以 lines[i] 开始的完整表格。先把行内的 Obsidian 双链转掉，避免未转义的 | 破坏分列 */
function collectTable(lines, i) {
  const raw = [];
  while (i < lines.length && lines[i].trim().startsWith('|')) raw.push(fixImg(convertLinks(lines[i++])));
  const rows = raw.map(splitCells).filter((r) => !r.every((c) => /^-{2,}$/.test(c) || c === ''));
  if (rows.length < 2) return { table: null, next: i };
  return { table: { header: rows[0], rows: rows.slice(1) }, next: i };
}

const CALLOUT_MAP = { 注意: 'warning', 警告: 'danger', 危险: 'danger', 提示: 'tip', 技巧: 'tip' };

/** "> [!X]" callout 块 → {type, title, content} */
function parseCallout(lines) {
  const first = lines[0]?.match(/^>\s*\[!(.+?)\]\s*(.*)$/);
  if (!first) return null;
  const title = first[1].trim();
  const body = [first[2], ...lines.slice(1).map((l) => l.replace(/^>\s?/, ''))].filter(Boolean);
  return { type: CALLOUT_MAP[title] ?? 'info', title, content: body };
}

const renderCallout = (c) =>
  [`::: ${c.type}${c.title && c.title !== '注意' ? ' ' + c.title : ''}`, c.content.join('\n'), ':::'].join('\n');

/** 引用块收集：「> 数据引用：/引用数据：」标签行（链接可在标签行内或后续 > 续行上，
    源数据存在「引用数据」词序变体与多行链接块两种形态），返回消费到的行号 */
const grabRefBlock = (lines, i, push) => {
  const body = lines[i].replace(/^>\s*/, '').trim().replace(/^(?:数据引用|引用数据)[:：]\s*/, '').trim();
  if (body) push(body);
  let j = i;
  while (j + 1 < lines.length && /^>\s*\S/.test(lines[j + 1]) && !/^>\s*\[!/.test(lines[j + 1])) {
    j++;
    const t = lines[j].replace(/^>\s*/, '').trim();
    // 续行中出现新的引用标签或数据来源行时终止消费，交回主循环处理
    if (/^(?:数据引用|引用数据)[:：]/.test(t) || /^数据来源/.test(t)) { j--; break; }
    if (t) push(t);
  }
  return j;
};

/** HTML 属性转义：阵营名 / 图片说明含双引号时会截断 img 标签，必须转义后输出 */
const escAttr = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** 把 Markdown 图例图片统一转为固定尺寸的 <img class="legend">（旧站 |100 / |60 尺寸语义 → 统一 96×96） */
const mdImgToHtml = (t, cls = 'legend') =>
  t.replace(
    /!\[([^|\]]*)(?:\|(\d+))?\]\(((?:[^()\s]|\([^)]*\))+)\)/g,
    (m, alt, size, src) => `<img class="${cls}" src="${escAttr(src)}" alt="${escAttr((alt || '').trim())}" loading="lazy">`
  );

// ---------------- 第一遍：解析结构 ----------------

const factions = []; // {group, label, blocks}
const chars = [];    // {name, group, factionLabel, lines}

function parseDoc(file, mode) {
  const lines = read(file).split(/\r?\n/);
  let target = null;
  const flush = () => { if (target) (target.type === 'char' ? chars : factions).push(target); target = null; };
  // mode 'main': H1大类→H2阵营→H3角色；mode '5k': H2分组→H3分组或独立角色→H4角色
  // 特例：main 模式下 H1「事件特殊角色」内没有 H2 阵营层，H2 直接是角色，H1 自身内容作为阵营页
  // 特例（站务指定：一个角色一张卡片）：main 模式下含「单个角色列表」的 H3 节是「子阵营」
  // 而非角色（事件板块 10 个子阵营 + UIU特工小组特种干员），转换为阵营页，
  // 其后 #### 标题为具体角色，各自独立成页（与 5K 模式的 H3→阵营 + H4→角色结构同构）
  let h1 = null, h2 = null, h3 = null, h1Intro = null;
  const SPECIAL_H1 = '事件特殊角色';
  for (const line of lines) {
    let m;
    if (mode === 'main' && (m = line.match(/^# (?!#)(.+)/))) {
      flush();
      if (h1 === SPECIAL_H1 && h1Intro?.length) factions.push({ type: 'faction', group: h1, label: h1, blocks: h1Intro });
      h1 = m[1].trim(); h2 = null;
      h1Intro = h1 === SPECIAL_H1 ? [] : null;
    } else if ((m = line.match(/^## (?!#)(.+)/))) {
      flush();
      if (mode === 'main' && h1 === SPECIAL_H1) {
        target = { type: 'char', group: h1, factionLabel: h1, name: m[1].trim(), lines: [] };
      } else if (mode === 'main') { h2 = m[1].trim(); target = { type: 'faction', group: h1, label: h2, blocks: [] }; }
      else h2 = m[1].trim();
    } else if ((m = line.match(/^### (?!#)(.+)/))) {
      flush();
      h3 = m[1].trim();
      if (mode === 'main') target = { type: 'char', group: h1, factionLabel: h2, name: h3, h3ref: h3, lines: [] };
      else target = { type: 'char', group: '5K模式', factionLabel: h2 ? `5K模式 · ${h2}` : '5K模式', name: h3, lines: [], h3ref: h3 };
    } else if (target && (mode === '5k' || mode === 'main') && target.type === 'char' && /单个角色列表/.test(line)) {
      // H3「子阵营」转换：含「单个角色列表」的 H3 节是阵营而非角色，其后 #### 标题为具体角色。
      // main 模式记录所属 H2（parent），供侧边栏还原「事件/父阵营 → 子阵营 → 角色」层级
      target.type = 'faction'; target.label = target.h3ref; target.group = mode === '5k' ? '5K模式' : h1;
      if (mode === 'main') target.parent = h2;
      target.blocks = target.lines;
      delete target.lines; delete target.name; delete target.factionLabel;
    } else if ((m = line.match(/^#### (?!#)(.+)/)) && (mode === '5k' || mode === 'main')) {
      flush();
      target = mode === '5k'
        ? { type: 'char', group: '5K模式', factionLabel: h3, name: m[1].trim(), lines: [] }
        : { type: 'char', group: h1, factionLabel: h3, name: m[1].trim(), lines: [] };
    } else if (target) {
      if (target.type === 'char') target.lines.push(line); else target.blocks.push(line);
    } else if (h1Intro && line.trim() && !/^---\s*$/.test(line)) {
      h1Intro.push(line);
    }
  }
  flush();
  if (mode === 'main' && h1 === SPECIAL_H1 && h1Intro?.length) factions.push({ type: 'faction', group: h1, label: h1, blocks: h1Intro });
}

parseDoc('RXSEND MIO服 全角色文档WIKI（MarkDown草版）.md', 'main');
parseDoc('RXSEND MIO服 全角色文档WIKI 5K模式（MarkDown草版）.md', '5k');

const eventCats = [];
let eventIntro = []; // 文档级说明（首个 ## 之前的正文行，如来源与分类统计）
{
  const lines = read('RXSEND MIO服 全事件文档WIKI（MarkDown草版）.md').split(/\r?\n/);
  let cat = null;
  for (const line of lines) {
    const m = line.match(/^## (?!#)(.+)/);
    if (m) { cat = { name: m[1].trim().replace(/（\d+）$/, ''), rows: [] }; eventCats.push(cat); continue; }
    if (!cat) {
      // 首个分类之前的说明行（blockquote 与正文）原样保留，标题行与分隔线排除
      if (line.trim() && !/^---\s*$/.test(line) && !/^#{1,6} /.test(line)) eventIntro.push(line);
      continue;
    }
    if (cat && line.trim().startsWith('|') && !/^\s*\|[\s-|]+\|\s*$/.test(line)) cat.rows.push(line);
  }
}

const itemCats = [];
{
  const lines = read('RXSEND MIO服 全物品文档WIKI（MarkDown草版）.md').split(/\r?\n/);
  let cat = null, item = null;
  const flush = () => { if (item) { cat.items.push(item); item = null; } };
  for (const line of lines) {
    let m;
    if ((m = line.match(/^## (?!#)(.+)/))) { flush(); cat = { name: m[1].trim(), intro: [], items: [] }; itemCats.push(cat); }
    else if ((m = line.match(/^### (?!#)(.+)/))) { flush(); item = { name: m[1].trim(), subs: [], lines: [] }; }
    else if ((m = line.match(/^#### (?!#)(.+)/))) {
      // 四级子条目（权限卡/ID卡细分规格）：既作为锚点索引收录，也保留在正文行中
      // 继续渲染为物品一览页的四级标题
      if (item) { item.subs.push(m[1].trim()); item.lines.push(line); }
    }
    else if (item) item.lines.push(line);
    else if (cat && line.trim() && !/^#{1,3} /.test(line)) cat.intro.push(line);
  }
  flush();
}
// 过滤空分类（如「目录」）
for (let i = itemCats.length - 1; i >= 0; i--) if (!itemCats[i].items.length) itemCats.splice(i, 1);

/* 事件索引：事件名 → { desc, slug }（站务指定：事件阵营页「事件「X」」同步介绍字段、
   事件档案引用指向事件档案库内该事件锚点）。
   事件名取表格首列：obsidian 链接取 #锚点（如 [[...#事件「脆弱的防线」|脆弱的防线]]），
   纯文本取名称本身；说明列取表头「说明」所在列（缺失时回退末列，个别类别为三列/四列表）。
   链接别名（如「精锐小队」）一并收录，供阵营页按内名反查 */
const eventRowKey = (cell) => {
  const s = String(cell ?? '');
  const h = s.indexOf('#');
  return s.startsWith('[[') && h !== -1 ? s.slice(h + 1).split(/\\|\|/)[0].trim() : s.trim();
};
const eventIndex = new Map();
for (const cat of eventCats) {
  const t = parseTableSafe(cat.rows);
  if (!t) continue;
  const iDesc = t.header.map((h) => h.trim()).lastIndexOf('说明');
  for (const r of t.rows) {
    const cell = r[0] ?? '';
    const key = eventRowKey(cell);
    if (!key) continue;
    const entry = { desc: (r[iDesc >= 0 ? iDesc : r.length - 1] ?? '').trim(), slug: slugify(key) };
    if (!eventIndex.has(key)) eventIndex.set(key, entry);
    const aliasM = String(cell).match(/^\[\[[^\][]*?\|\s*([^\][]+?)\s*\]\]$/);
    if (aliasM && !eventIndex.has(aliasM[1].trim())) eventIndex.set(aliasM[1].trim(), entry);
  }
}
/* 事件阵营页 label 与事件文档键名不一致的特例：事件「战术应对二部」对应
   事件文档中以阵营锚点（Site-19战术应对二部）收录的行 */
const EVENT_FACTION_KEY_FALLBACK = { '事件「战术应对二部」': 'Site-19战术应对二部' };
/* 事件表格首列锚点：与事件索引同键生成 span id（evt-<slug>），供阵营页深链定位 */
const eventAnchorSpan = (cell) => {
  const slug = eventIndex.get(eventRowKey(cell))?.slug ?? slugify(eventRowKey(cell));
  return slug ? `<span id="evt-${slug}"></span>` : '';
};

// ---------------- 路径索引（供 Obsidian [[#链接]] 解析） ----------------

/* 5K模式独立板块（站务指定）：阵营页与角色页迁移至 /5k/ 命名空间，导航入口「5K」。
   角色归属判定用 group（H4 角色的 factionLabel 为 H3 名，不含「5K模式」前缀）；
   阵营页判定用 group/label（合成阵营「5K模式 · X」的 label 带前缀而 group 同为 5K模式） */
const is5K = (v) => v === '5K模式' || String(v).startsWith('5K模式 ·');
const is5KChar = (c) => c.group === '5K模式' || is5K(c.factionLabel);
const is5KFaction = (f) => is5K(f.group) || is5K(f.label);
const charPathOf = (c) => is5KChar(c)
  ? `/5k/${enc(sanitize(c.factionLabel))}/${enc(sanitize(c.name))}`
  : `/characters/${enc(sanitize(c.factionLabel))}/${enc(sanitize(c.name))}`;
const factionPathOf = (f) => is5KFaction(f)
  ? `/5k/${enc(sanitize(f.label))}`
  : `/factions/${enc(sanitize(f.label))}`;
/* 物品统一跳转到物品一览页锚点（物品/事件采用单页长滚动布局），
   锚点由 slugify(item.name) 生成，与 VitePress 渲染的标题 id 一致 */
const itemPathOf = (it) => `/items/#${slugify(it.name)}`;

const charIndex = new Map(), factionIndex = new Map(), itemIndex = new Map();
/* 角色名 → 页面路径索引（first-wins，B5 固化）：重名角色写盘时依次加 -1/-2 后缀
   保证文件共存（见下方 usedPaths），但名称链接（convertLinks / 阵营角色列表）
   始终指向首个出现的同名角色——第二实例仅可经完整 URL 直达，站内链接不可达；
   audit 重名守护会输出「需人工确认」提示 */
for (const c of chars) if (!charIndex.has(c.name)) charIndex.set(c.name, charPathOf(c));
for (const f of factions) if (!factionIndex.has(f.label)) factionIndex.set(f.label, factionPathOf(f));
/* 物品锚点索引：### 主条目与 #### 子条目（权限卡/ID卡等细分规格）均可作为跳转目标 */
for (const cat of itemCats) for (const it of cat.items) {
  if (!itemIndex.has(it.name)) itemIndex.set(it.name, slugify(it.name));
  for (const sub of it.subs) if (!itemIndex.has(sub)) itemIndex.set(sub, slugify(sub));
}
/* 宽松回退索引：源数据引用的物品名可能存在空格变体（如「SR-2Veresk冲锋枪」缺空格），
   命中变体时仍按物品真名生成规范锚点，避免漏链 */
const itemIndexLoose = new Map();
for (const [name, slug] of itemIndex) {
  const key = name.replaceAll(' ', '').toLowerCase();
  if (!itemIndexLoose.has(key)) itemIndexLoose.set(key, slug);
}

/* 阵营关系表 #标签 引用（映射见 faction-tags.mjs）：与角色列表 tag 同款站内链接，
   保留 # 前缀；链接文字包一层 .faction-tag 供样式层渲染暗红圆底胶囊；
   免链接标签（站务指定，如 #基金会单位）同样套胶囊样式但仅纯文本不带链接；
   未命中映射 / 目标阵营缺失时原样保留 */
const factionTagRe = factionTagPattern();
function convertFactionTags(text) {
  return text.replace(factionTagRe, (tag) => {
    if (FACTION_TAG_NO_LINK.includes(tag)) return `<span class="faction-tag">${tag}</span>`;
    const url = factionIndex.get(FACTION_TAG_LINKS[tag]);
    return url ? `[<span class="faction-tag">${tag}</span>](${url})` : tag;
  });
}

function convertLinks(text) {
  // 兼容 [[target]]、[[target|alias]] 以及表格内未转义的 [[target | alias]]
  return text.replace(/\[\[([^\[\]]+?)\]\]/g, (_, inner) => {
    const parts = inner.split('|');
    const rawTarget = parts[0].trim().replace(/\\$/, '');
    const alias = (parts[1] ?? parts[0]).trim();
    const [rawDoc, rawAnchor] = rawTarget.includes('#') ? rawTarget.split('#') : [null, rawTarget];
    // 不带锚点的整文档引用（如 [[全事件文档WIKI|别名]]）：目标本身就是文档名，直接按文档别名判定
    const docType = rawDoc ? (DOC_ALIASES[rawDoc.trim()] ?? null) : (DOC_ALIASES[rawAnchor.trim()] ?? null);
    const anchor = rawAnchor.trim();
    const label = alias || anchor;
    if (!docType || docType === 'chars') {
      if (charIndex.has(anchor)) return `[${label}](${charIndex.get(anchor)})`;
      if (factionIndex.has(anchor)) return `[${label}](${factionIndex.get(anchor)})`;
    } else if (docType === 'items') {
      const slug = itemIndex.get(anchor) ?? itemIndexLoose.get(anchor.replaceAll(' ', '').toLowerCase());
      if (slug) return `[${label}](/items/#${slug})`;
    } else if (docType === 'events') {
      // 事件文档整体引用（如阵营页「事件档案」行）：指向事件档案库页
      return `[${label}](/events/)`;
    }
    return label;
  });
}

const DOC_ALIASES = {
  'RXSEND MIO服 全角色文档WIKI（MarkDown草版）': 'chars',
  'RXSEND MIO服 全物品文档WIKI（MarkDown草版）': 'items',
  'RXSEND MIO服 全事件文档WIKI（MarkDown草版）': 'events',
};

// 阵营标识：仅使用 docs/public/mio/阵营图标/ 根目录下的 5K 规格图标，
// 禁止使用 icon / 其他 子目录内的资源；未命中的阵营不显示标识
const FACTION_ICONS = {
  'SCP': 'SCP',
  'D级人员': 'D级人员',
  '转生D级人员': 'D级人员',
  '安保部门': '安保部门',
  '转生安保部门': '安保部门',
  '科研部门': '科研部门',
  '转生科研部门': '科研部门',
  '特殊科研人员': '特殊科研人员',
  'MEG专家组': 'MEG专家组',
  '快速反应小组': '快速反应小组',
  '机动特遣队Epsilon-11NineTailedFox九尾狐': 'Epsilon-11Nine Tailed Fox九尾狐',
  '机动特遣队Nu-7落锤特战营A连': 'Nu-7 落锤 特战营A连',
  '机动特遣队Nu-7落锤特战营B连': 'Nu-7 落锤 特战营B连',
  '机动特遣队GAMMA13阿西莫夫执法队': 'GAMMA13阿西莫夫执法队',
  '机动特遣队GAMMA13快速反应部队': 'GAMMA13快速反应部队',
  "机动特遣队Omega-1'律法左手'调查小队": 'Omega-1 律法左手',
  'P部门': 'P部门',
  'P-035近卫分遣队': 'P部门',
  'ChildrenofTheScarletKing深红王之子': '深红王之子',
  '全球超自然联盟': '全球超自然联盟',
  'FBI特异事故处': 'FBI特异事故处',
  'UIU特工小组': 'UIU特工小组',
  '蛇之手': '蛇之手',
  '混沌分裂者': 'CI',
  'AR-安德森机器人-回收小组': 'AR',
  'AR-安德森机器人-猎鹰小组': 'AR',
  'SKP异界探索C组': 'SKP异常特遣队',
  '事件「脆弱的防线」': 'CI',
  '事件「外围战事」': 'CI-机动部队',
  '事件「极限维修」': 'NU-7 落锤特战B连 维修3组',
  '事件「支援协商」': 'GOC-HEOF-支援',
  // 事件板块 H3 子阵营与 UIU特工小组特种干员（站务指定：拆分为独立阵营页，一角色一卡片）；
  // P-422 传送石分遣队属 P 系列阵营，沿用 P部门 标识（与 P-035 近卫分遣队一致）
  'CI-突袭部队': 'CI',
  'CI-机动部队': 'CI-机动部队',
  'P-422传送石分遣队': 'P部门',
  'Site-19战术应对二部': 'MTF',
  'GOC危险环境作战部队': 'GOC-HEOF-主力',
  'GOC侦查小队': 'GOC-HEOF-侦查',
  'GOC火力支援部队': 'GOC-HEOF-支援',
  'QRT-德尔塔防御部队': 'MTF-德尔塔部队',
  '机动特遣队NU-7落锤特战B连维修3组': 'NU-7 落锤特战B连 维修3组',
  '精锐-快速反应部队': '快速反应小组',
  'UIU特工小组特种干员': 'UIU特工小组',
  // 事件容器页图标（站务指定）：H2 事件着陆页与子阵营页标识保持一致
  '事件「未完全失败的传送」': 'P部门',
  '事件「战术应对二部」': 'MTF',
  '事件「精锐快反」': '快速反应小组',
  // 今日补全的阵营图标（仅限根目录与 5K 子目录内的合规资源）
  'CI-护送小组': 'CI',
  'GOC奇术打击2组': '5K/GOC奇术打击2组',
  'GRU-CI偿还者增援部队': '5K/GRU-CI',
  'GRU-CI救援小队': 'GRU-CI救援小队',
  'STS-5队清理者': '5K/STS-5队 清理者',
  'Site-19战术应对部门': 'MTF',
  '机动特遣队Alpha-9最后的希望': '5K/Alpha-9 最后的希望',
  '机动特遣队Nu-22火箭侠': '5K/Nu-22 火箭侠',
  '蛇之手折跃小队': '5K/蛇之手 折跃小队',
  '转生战术应对一部': 'MTF',
};
/* 特定角色专属图标特例：factionLabel 相同但各角色图标不同（多为事件阵营成员）。
   仅收录阵营图标根目录 / 5K 子目录内的合规资源；未命中的角色回退阵营级图标 */
const CHAR_ICONS = {
  'Alpha-9 SCP-105': '5K/Alpha-9 最后的希望',
  'UIU联络专员': 'UIU特工小组',
  '强壮?D级人员': 'D级人员',
};
const iconUrl = (key) => '/mio/阵营图标/' + key.split('/').map(enc).join('/') + '.webp';
const factionIconOf = (dir, name) => {
  const key = (name && CHAR_ICONS[name]) || FACTION_ICONS[dir];
  // 路径按段编码：5K 子目录的「/」必须保留为路径分隔符，不能被整体编码成 %2F
  return key ? iconUrl(key) : null;
};
/* 单阵营特例（站务指定，仅事件「外围战事」）：主标识之外并排追加的阵营图标，
   值为图标键名（不含 .webp）；未命中不追加 */
const FACTION_EXTRA_ICONS = { '事件「外围战事」': ['MTF-德尔塔部队'] };

// ---------------- 角色渲染 ----------------

const BADGE_KEYS = ['阵营', '等级', '角色类型', '项目等级'];
const HIDDEN_KEYS = [...BADGE_KEYS, '抗性-头部', '抗性-躯干', '抗性-手臂', '抗性-腿部'];

/* ---------------- 角色特例规则表（D1 重构，站务指定模式：c.name / c.factionLabel 守卫） ----------------
   extractChar 主流程保持通用；角色级差异全部收敛到下列三张表，新增特例只需加表项。

   ① 行预处理器：解析前对原始行做修正（修复源数据引用错误 / 批量补链接）。
      既有 wiki 引用先转占位符再替换纯文本，避免替换命中链接语法内部产生嵌套破坏 */
const CHAR_LINE_PREPROCESSORS = {
  // SCP-542：描述中「医生」的文档内跳转不需要引用，还原为纯文本
  'SCP-542': (lines) => lines.map((l) => l.replaceAll('[[#医生|医生]]', '医生')),
  // D级人员摔跤手：注意事项中 SCP-049 的文档内跳转引用错误，还原为纯文本
  'D级人员摔跤手': (lines) => lines.map((l) => l.replaceAll('[[#SCP-049|SCP-049]]', 'SCP-049')),
};
const FACTION_LINE_PREPROCESSORS = {
  // D级人员阵营档案：批量补引用——「道德伦理执行官 / 道德伦理检察官」指向
  // 伦理道德检察官角色页，「科研人员」指向科研部门阵营页
  'D级人员': (lines) => {
    const R = '[科研人员](/factions/科研部门)';
    const E = '[道德伦理执行官](/characters/科研部门/伦理道德检察官)';
    const M = '[道德伦理检察官](/characters/科研部门/伦理道德检察官)';
    return lines.map((l) => l
      .replaceAll('[[#科研人员|科研人员]]', '\u0000R\u0000')
      .replaceAll('[[#道德伦理执行官|道德伦理执行官]]', '\u0000E\u0000')
      .replaceAll('[[#道德伦理检察官|道德伦理检察官]]', '\u0000M\u0000')
      .replaceAll('科研人员', R)
      .replaceAll('道德伦理执行官', E)
      .replaceAll('道德伦理检察官', M)
      .replaceAll('\u0000R\u0000', R)
      .replaceAll('\u0000E\u0000', E)
      .replaceAll('\u0000M\u0000', M));
  },
};

/* ② 表格处理器：按数组顺序匹配，首个 when 命中者接管该表格（未命中走 extractChar
   内的通用装备/信息表兜底）。handle 的 ctx 携带解析中间态：
   out（抽取结果）、pendingLabel（紧邻表格的加粗分组标签）、grpBuf（SCP-2012 分形态暂存区） */
const CHAR_TABLE_RULES = [
  {
    // SCP-973（站务指定）：严格按源数据顺序渲染——分支标签、注意事项、升级项表、
    // 技能表按源排列进「技能」模块；表头兼容加粗变体（**图例** 等）
    when: (c) => c.name === 'SCP-973',
    handle: (c, t, ctx) => {
      const out = ctx.out;
      const hdr = t.header.map((h) => h.replaceAll('*', ''));
      const col = (h) => hdr.findIndex((x) => x === h);
      if (hdr[0] === '属性') {
        for (const r of t.rows) if (r[0] && r[1]) out.stats.push([r[0], convertLinks(r[1])]);
      } else if (hdr[0] === '图例' && hdr.includes('技能')) {
        const iName = col('技能'), iKey = col('快捷键'), iDesc = col('简介'), iCd = col('冷却'), iRage = col('消耗怒气'), iUses = col('可用次数');
        const cards = [];
        for (const r of t.rows) {
          const icon = r[0]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
          cards.push({
            icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
            name: r[iName] || null,
            key: iKey >= 0 && r[iKey] && r[iKey] !== '-' ? r[iKey] : null,
            desc: r[iDesc] ? convertLinks(r[iDesc]) : null,
            rage: iRage >= 0 && r[iRage] && r[iRage] !== '-' ? r[iRage] : null,
            uses: iUses >= 0 && r[iUses] && r[iUses] !== '-' ? r[iUses] : null,
            cd: iCd >= 0 && r[iCd] && r[iCd] !== '-' ? r[iCd] : null,
          });
        }
        out.seq.push({ type: 'abilities', items: cards });
      } else if (hdr[0] === '升级项') {
        out.seq.push({ type: 'table', md: tblMd({ header: hdr, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }) });
      } else {
        out.extras.push({ label: ctx.pendingLabel, md: tblMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }) });
        ctx.pendingLabel = null;
      }
    },
  },
  {
    // 全球超自然联盟特工（站务指定）：严格按源数据顺序——注意事项 → 装备说明表
    // （保留表头，附分组标签）→ 分甲型（轻/中/重）技能分组；
    // 技能表表头为「类型|图例|技能|...」变体
    when: (c) => c.name === '全球超自然联盟特工',
    handle: (c, t, ctx) => {
      const out = ctx.out;
      if (t.header[0] === '属性') {
        for (const r of t.rows) if (r[0] && r[1]) out.stats.push([r[0], convertLinks(r[1])]);
      } else if (t.header.includes('图例') && t.header.includes('技能')) {
        const col = (h) => t.header.findIndex((x) => x === h);
        const iIcon = col('图例'), iName = col('技能'), iDesc = col('简介'), iCd = col('冷却');
        const groups = t.rows.map((r) => {
          const icon = r[iIcon]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
          return {
            label: r[0] || null,
            desc: null,
            items: [{
              icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
              name: r[iName] || null,
              key: null,
              desc: r[iDesc] ? convertLinks(r[iDesc]) : null,
              cd: iCd >= 0 && r[iCd] && r[iCd] !== '-' ? r[iCd] : null,
            }],
          };
        });
        out.seq.push({ type: 'abilities', title: '技能', groups });
      } else {
        out.seq.push({
          type: 'table',
          title: '补充信息',
          label: ctx.pendingLabel,
          md: tblMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }),
        });
        ctx.pendingLabel = null;
      }
    },
  },
  {
    // 通用技能表：首列名兼容「图例/图标」两种写法（如 Ruprecht 的图标表）；
    // 按表头名定位列，兼容有无「快捷键」列的变体。
    // SCP-2012 分形态：技能按源数据形态分段（剑/盾剑/弩），暂存区的形态标签
    // 与说明文字随本表输出为分组
    when: (c, t) => (t.header[0] === '图例' || t.header[0] === '图标') && t.header.includes('技能'),
    handle: (c, t, ctx) => {
      const col = (h) => t.header.findIndex((x) => x === h);
      const iIcon = 0, iName = col('技能'), iKey = col('快捷键'), iDesc = col('简介'), iCd = col('冷却'), iUses = col('可用次数');
      const cards = [];
      for (const r of t.rows) {
        const icon = r[iIcon]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
        cards.push({
          icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
          name: r[iName] || null,
          key: iKey >= 0 && r[iKey] && r[iKey] !== '-' ? r[iKey] : null,
          desc: r[iDesc] ? convertLinks(r[iDesc]) : null,
          uses: iUses >= 0 && r[iUses] && r[iUses] !== '-' ? r[iUses] : null,
          cd: iCd >= 0 && r[iCd] && r[iCd] !== '-' ? r[iCd] : null,
        });
      }
      if (c.name === 'SCP-2012') {
        ctx.out.abilityGroups.push({ label: ctx.grpBuf[0] ?? null, desc: ctx.grpBuf.slice(1).join('\n') || null, items: cards });
        ctx.grpBuf.length = 0;
      } else {
        ctx.out.abilities.push(...cards);
      }
    },
  },
  {
    // 落锤特战A连指挥官（站务指定）：「智能操作平台」四项子功能表表头为
    // 「图例 | 智能操作平台 | 简介 | 冷却」变体（第二列为技能名而非「技能」字样），
    // 保留为技能模块内的单张无表头表格（四个技能合成一张表格、去头栏，
    // 图例与技能卡图标同规格），ability-table 标记类供主题层定向样式
    when: (c, t) => c.name === '落锤特战A连指挥官' && t.header[0] === '图例' && t.header.includes('简介'),
    handle: (c, t, ctx) => {
      ctx.out.abilityTable = `<div class="ability-table">\n\n${tblNoHeaderMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) })}\n\n</div>`;
    },
  },
  {
    // 升级项表（如 SCP-062-FR）：带快捷键/图例的主动升级项并入技能卡片列表尾部，
    // 仅保留无快捷键的分支升级项（如「不浪费」「感知提升」）为独立「升级项」模块
    when: (c, t) => t.header[0] === '图例' && t.header.includes('升级项'),
    handle: (c, t, ctx) => {
      const col = (h) => t.header.findIndex((x) => x === h);
      const iName = col('升级项'), iKey = col('快捷键'), iDesc = col('简介');
      const iCost = col('消耗点数'), iHp = col('血量上限'), iCd = col('冷却');
      const pick = (r, idx) => (idx >= 0 && r[idx] && r[idx] !== '-' ? r[idx] : null);
      for (const r of t.rows) {
        const icon = r[0]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
        const item = {
          icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
          name: pick(r, iName),
          key: pick(r, iKey),
          desc: iDesc >= 0 && r[iDesc] ? convertLinks(r[iDesc]) : null,
          cost: pick(r, iCost),
          hp: pick(r, iHp),
          cd: pick(r, iCd),
        };
        if (item.key || item.icon) ctx.out.abilities.push(item);
        else ctx.out.upgrades.push(item);
      }
    },
  },
  {
    // SCP-062-DE（站务指定）：武器选型表并入基础玩法尾部，不落入补充信息
    when: (c, t) => c.name === 'SCP-062-DE' && t.header[0] === '武器' && t.header.includes('血量'),
    handle: (c, t, ctx) => {
      ctx.out.gameplay.push('', tblMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }));
    },
  },
  {
    // 属性表
    when: (c, t) => t.header[0] === '属性',
    handle: (c, t, ctx) => {
      for (const r of t.rows) if (r[0] && r[1]) ctx.out.stats.push([r[0], convertLinks(r[1])]);
    },
  },
  {
    // 落锤特战A连无畏战士（站务指定）：源表为「栏|图例|物品|-|-」五列，
    // 尾部两列无意义删除；武器行源数据为同行双列（M240B 与 M134 挤在一行第4/5列），
    // 改为竖排两行并以「或」行分隔（出生时二选一），
    // 「或」行由主题 JS 合并为横跨整行的单元格
    when: (c, t) => c.name === '落锤特战A连无畏战士' && t.header[0] === '栏' && t.header.includes('物品'),
    handle: (c, t, ctx) => {
      const rows = [];
      for (const r0 of t.rows) {
        const r = (r0[0] === '-' ? ['', ...r0.slice(1)] : r0).slice(0, 3);
        if (r[0] === '武器' && r0[3] && r0[4]) {
          rows.push(['武器', r[1], r[2]], ['', '', '或'], ['', r0[3], r0[4]]);
        } else rows.push(r);
      }
      ctx.out.extras.push({
        label: ctx.pendingLabel,
        md: tblMd({ header: t.header.slice(0, 3), rows: rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }),
      });
      ctx.pendingLabel = null;
    },
  },
];

function extractChar(c) {
  const out = { image: null, desc: [], gameplay: [], abilities: [], abilityTable: null, abilityGroups: [], upgrades: [], callouts: [], stats: [], extras: [], seq: [], source: null, refs: [] };
  // 解析中间态收敛到 ctx（D1 重构）：特例表处理器与主流程共享读写
  const ctx = { out, pendingLabel: null, grpBuf: [] };
  let mode = null;
  // 角色级 / 阵营级行预处理器（特例规则表 ①，站务指定）
  let lines = CHAR_LINE_PREPROCESSORS[c.name]?.(c.lines) ?? c.lines;
  const facPre = FACTION_LINE_PREPROCESSORS[c.factionLabel];
  if (facPre) lines = facPre(lines);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\*\*描述：?\*\*/.test(line)) { mode = 'desc'; continue; }
    if (/^\*\*基础玩法：?\*\*/.test(line)) { mode = 'gameplay'; continue; }
    if (/^\*\*数据来源/.test(line) || /^>\s*(?:\*\*)?数据来源/.test(line)) { out.source = line.replaceAll('**', '').replace(/^>\s*/, '').trim(); mode = null; continue; }
    // 裸引用块：「> 数据引用：/引用数据：」形式的独立 blockquote（含多行链接续行）
    // 直接抽到页尾引用模块，防止落入描述等正文字段
    if (/^>\s*(?:数据引用|引用数据)[:：]?\s*/.test(line)) {
      i = grabRefBlock(lines, i, (r) => out.refs.push(r));
      continue;
    }
    if (/^>\s*\[!/.test(line)) {
      const block = [];
      while (i < lines.length && (lines[i].startsWith('>') || lines[i].trim() === '')) {
        // 来源行 / 引用块紧跟 callout 时不能被吞进块内（两者独立抽取）
        if (/^>\s*(?:\*\*)?数据来源/.test(lines[i])) break;
        if (/^>\s*(?:数据引用|引用数据)[:：]?\s*/.test(lines[i])) break;
        if (lines[i].startsWith('>')) block.push(lines[i]);
        i++;
      }
      if (!/^>/.test(lines[i] ?? '')) i--;
      const co = parseCallout(block);
      if (co) {
        if (c.name === 'SCP-973') out.seq.push({ type: 'callout', co });
        else if (c.name === '全球超自然联盟特工') out.seq.push({ type: 'callout', title: '注意事项', co });
        else out.callouts.push(co);
      }
      mode = null;
      continue;
    }
    if (line.trim().startsWith('|')) {
      const { table: t, next } = collectTable(lines, i);
      i = next - 1;
      if (!t) continue;
      // 表格分派（D1 重构）：角色特例规则按序匹配，首个命中者接管该表格；
      // 未命中走通用兜底（装备 / 信息表）。规则定义见上方 CHAR_TABLE_RULES
      const rule = CHAR_TABLE_RULES.find((r) => r.when(c, t));
      if (rule) rule.handle(c, t, ctx);
      else {
        // 装备 / 信息表：附带紧邻的加粗分组标签；装备表清除类名列的「-」占位符
        const isEquip = t.header.includes('图例');
        const rows = isEquip ? t.rows.map((r) => (r[0] === '-' ? ['', ...r.slice(1)] : r)) : t.rows;
        ctx.out.extras.push({
          label: ctx.pendingLabel,
          md: tblMd({ header: t.header, rows: rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }),
        });
        ctx.pendingLabel = null;
      }
      mode = null;
      continue;
    }
    /* 加粗独立行（如「**换装前装备**」）：紧跟表格时作为该表分组标签，
       不再混入描述 / 基础玩法正文；含冒号的加粗行（如「解锁转生等级：2」）不受影响 */
    const boldLabel = line.trim().match(/^\*\*([^*：:]+)\*\*$/);
    if (boldLabel) {
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === '') j++;
      if (lines[j]?.trim().startsWith('|')) { ctx.pendingLabel = boldLabel[1].trim(); continue; }
    }
    const im = line.match(/!\[[^\]]*\]\((mio\/[^)]+)\)/);
    if (im && !out.image && im[1].startsWith('mio/人物模型/')) { out.image = '/' + im[1]; continue; }
    if (line.trim()) {
      const text = convertLinks(fixImg(line.trim()));
      // 数据引用统一抽取到页尾（参考 SCP 文档的引用规范）
      if (/^(?:数据引用|引用数据)[:：]/.test(text)) { out.refs.push(text.replace(/^(?:数据引用|引用数据)[:：]\s*/, '')); continue; }
      // SCP-2012 分形态技能：形态标签与说明文字（非编号行）暂存，随下一个技能表输出为分组
      if (c.name === 'SCP-2012' && mode !== 'desc' && !/^\d+\.\s/.test(text)) { ctx.grpBuf.push(text); continue; }
      // SCP-973 分支标签（警棍分支/电击棒分支/M1911分支）按源顺序进技能模块序列
      if (c.name === 'SCP-973' && /^.{1,12}分支$/.test(text)) { out.seq.push({ type: 'label', text }); continue; }
      // 全球超自然联盟特工：装备表后的「（通用装备：...）」行按源顺序进补充信息模块
      if (c.name === '全球超自然联盟特工' && /^（通用装备/.test(text)) { out.seq.push({ type: 'text', title: '补充信息', text }); continue; }
      if (mode === 'gameplay') out.gameplay.push(text);
      else out.desc.push(text);
    }
  }
  // 注意事项去重（相同类型+内容的 callout 只保留一条），并抽取其中的数据引用
  const seen = new Set();
  out.callouts = out.callouts.flatMap((co) => {
    const kept = co.content.filter((l) => {
      if (/^(?:数据引用|引用数据)[:：]/.test(l.trim())) {
        const body = l.trim().replace(/^(?:数据引用|引用数据)[:：]\s*/, '').trim();
        if (body) out.refs.push(body);
        return false;
      }
      return true;
    });
    if (!kept.length) return [];
    const key = `${co.type}|${kept.join('\n')}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ ...co, content: kept }];
  });
  // 注意事项合并（站务指定，全站生效）：源数据中同类型 callout 常被表格分隔成多块
  // （如两条[!注意]被基础玩法/物品表隔开，聚合事件页则来自不同子角色），页面统一将
  // 相邻同类型同标题的 callout 合并为单个灰底块，按源顺序拼接并去除完全重复的行；
  // 非相邻或类型/标题不同的保持分块，维持源数据语义
  const merged = [];
  for (const co of out.callouts) {
    const last = merged[merged.length - 1];
    if (last && last.type === co.type && (last.title ?? null) === (co.title ?? null)) {
      // 块间补空行：避免上一块末行与新块首行发生 Markdown 懒延续（段落并入上一列表项）
      const lineSet = new Set(last.content);
      last.content = [...last.content, '', ...co.content.filter((l) => !lineSet.has(l) && lineSet.add(l))];
    } else {
      merged.push({ ...co, content: [...co.content] });
    }
  }
  out.callouts = merged;
  return out;
}

function renderChar(c) {
  const x = extractChar(c);
  const val = (k) => x.stats.find(([key]) => key === k)?.[1]?.replace(/^#/, '') ?? undefined;
  const fm = {
    name: c.name,
    group: c.group,
    faction: sanitize(c.factionLabel),
    factionLabel: c.factionLabel,
    icon: factionIconOf(sanitize(c.factionLabel), c.name),
    image: x.image,
    level: val('等级'),
    roleType: val('角色类型'),
    scpClass: val('项目等级'),
    status: x.stats.length ? 'verified' : 'draft',
  };
  const L = ['---'];
  for (const [k, v] of Object.entries(fm)) if (v !== undefined && v !== null && v !== '') L.push(`${k}: ${yamlStr(v)}`);
  L.push('---', '', '<DossierHeader />', '');

  // 5K 模式：保留档案头（列表头部），正文内容以维护提示代替
  if (c.group === '5K模式') {
    L.push('::: info 正在维护，即将上线', '', '5K 模式资料正在整理中，相关内容即将上线，敬请期待。', ':::', '');
    if (x.source) L.push('<details class="source-details" open>', '<summary>数据来源</summary>', '', x.source, '', '</details>', '');
    return L.join('\n');
  }

  const isGocSeq = c.name === '全球超自然联盟特工' && x.seq.length;
  if (x.desc.length && !isGocSeq) L.push('## 描述', '', x.desc.join('\n'), '');
  if (x.gameplay.length && !isGocSeq) L.push('## 基础玩法', '', x.gameplay.join('\n'), '');
  if (isGocSeq) {
    // 单角色特例：模块严格按源数据顺序（描述 → 基础玩法 → 注意事项 → 补充信息 → 技能）
    if (x.desc.length) L.push('## 描述', '', x.desc.join('\n'), '');
    if (x.gameplay.length) L.push('## 基础玩法', '', x.gameplay.join('\n'), '');
    let lastTitle = null;
    for (const b of x.seq) {
      if (b.title && b.title !== lastTitle) { L.push(`## ${b.title}`, ''); lastTitle = b.title; }
      if (b.type === 'callout') L.push(renderCallout(b.co), '');
      else if (b.type === 'table') L.push(b.label ? `**${b.label}**\n\n${b.md}` : b.md, '');
      else if (b.type === 'text') L.push(b.text, '');
      else if (b.type === 'abilities') L.push(`<AbilityList :groups='${JSON.stringify(b.groups).replaceAll("'", '&#39;')}' />`, '');
    }
  } else if (c.name === 'SCP-973' && x.seq.length) {
    // 单角色特例：严格按源数据顺序输出技能模块（分支标签 → 注意事项 → 升级项表 → 技能卡片）
    const parts = [];
    for (const b of x.seq) {
      if (b.type === 'label') parts.push(`<p class="mio-group-label">${b.text}</p>`, '');
      else if (b.type === 'callout') parts.push(renderCallout(b.co), '');
      else if (b.type === 'table') parts.push(b.md, '');
      else if (b.type === 'abilities') parts.push(`<AbilityList :abilities='${JSON.stringify(b.items).replaceAll("'", '&#39;')}' />`, '');
    }
    L.push('## 技能', '', parts.join('\n'), '');
  } else if (x.abilityGroups.length) L.push('## 技能', '', `<AbilityList :groups='${JSON.stringify(x.abilityGroups).replaceAll("'", '&#39;')}' />`, '');
  else if (x.abilities.length) {
    L.push('## 技能', '', `<AbilityList :abilities='${JSON.stringify(x.abilities).replaceAll("'", '&#39;')}' />`, '');
    // 单角色特例（站务指定，仅 落锤特战A连指挥官）：「智能操作平台」四项子功能表
    // 跟在技能卡片之后同属技能模块输出
    if (x.abilityTable) L.push(x.abilityTable, '');
  }
  if (x.upgrades.length) L.push('## 升级项', '', `<UpgradeList :upgrades='${JSON.stringify(x.upgrades).replaceAll("'", '&#39;')}' />`, '');
  // 物品栏独立成模块（原混排在补充信息内），表头「栏/图例/物品」不再显示；
  // 分组标签（换装前/换装后等）严格保留在所属表格之前，装备表与补充信息表均适用
  // 归类判定：表格含图例图片即出生物品表——兼容「栏/图例/物品」「栏/物品/出生物品」
  // 等表头变体（如特殊科研人员的源数据表头无「图例」列名）
  // 出生物品统一放置在技能之后、注意事项之前（站务指定）
  const equip = [], others = [];
  x.extras.forEach((t) => (t.md.split('\n')[0].includes('图例') || t.md.includes('class="legend"') ? equip.push(t) : others.push(t)));
  if (equip.length) {
    L.push('## 出生物品', '', equip.map(({ label, md }) => (label ? `**${label}**\n\n` : '') + stripTableHead(md)).join('\n\n'), '');
  }
  const renderCalloutLinked = (co) => renderCallout({ ...co, content: co.content.map((l) => convertLinks(fixImg(l))) });
  if (x.callouts.length) {
    L.push('## 注意事项', '');
    x.callouts.forEach((co) => L.push(renderCalloutLinked(co), ''));
  }
  // 补充信息表（不含图例的非物品表格）统一放置在注意事项之后（站务指定）
  if (others.length) {
    L.push('## 补充信息', '', others.map(({ label, md }) => (label ? `**${label}**\n\n` : '') + md).join('\n\n'), '');
  }
  const stats = Object.fromEntries(x.stats.filter(([k]) => !HIDDEN_KEYS.includes(k) && !k.includes('抗性-')));
  if (Object.keys(stats).length) L.push('## 属性', '', `<StatGrid :stats='${JSON.stringify(stats).replaceAll("'", '&#39;')}' />`, '');
  // 数据来源 / 数据引用统一收纳进页尾折叠块（站务指定：全体更换为该组件），默认展开
  const srcLines = [...(x.source ? [x.source] : []), ...x.refs.map((r, i) => `${i + 1}. ${r}`)];
  if (srcLines.length)
    L.push('<details class="source-details" open>', '<summary>数据来源</summary>', '', srcLines.join('\n'), '', '</details>', '');
  return L.join('\n');
}

// ---------------- 阵营渲染 ----------------

const mdCell = (c) => mdImgToHtml(String(c)).replaceAll('|', '\\|');

const tblMd = (t) => {
  const sep = `| ${t.header.map(() => '---').join(' | ')} |`;
  return [`| ${t.header.map(mdCell).join(' | ')} |`, sep, ...t.rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`)].join('\n');
};
// 无表头表格：用于「栏/值」类两列信息表，表头行置空并在前端隐藏
const tblNoHeaderMd = (t) => {
  const cols = t.header.length;
  const head = `| ${Array(cols).fill('').join(' | ')} |`;
  const sep = `| ${Array(cols).fill('---').join(' | ')} |`;
  return [head, sep, ...t.rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`)].join('\n');
};
// 去除 tblMd 产物的前两行（表头 + 分隔行），用于角色页物品栏表格
const stripTableHead = (t) => {
  const lines = t.split('\n');
  const cols = lines[0].split('|').filter((c) => c.trim() !== '').length;
  return [`| ${Array(cols).fill('').join(' | ')} |`, `| ${Array(cols).fill('---').join(' | ')} |`, ...lines.slice(2)].join('\n');
};

function renderFaction(f) {
  let intro = [], info = null, relations = null, charList = null, specialItems = null, factionSkills = null, skillsLead = '', notes = [];
  const refs = [];
  const sources = [];
  let inCharList = false;
  const grabRefs = (lines) => lines.filter((l) => {
    // 兼容裸引用块形式：「> 数据引用：/引用数据：」（阵营通用说明后的独立 blockquote）；
    // 空标签行（链接全部在续行上）不产生引用条目
    const t = l.trim().replace(/^>\s*/, '');
    if (/^(?:数据引用|引用数据)[:：]/.test(t)) {
      const body = t.replace(/^(?:数据引用|引用数据)[:：]\s*/, '').trim();
      if (body) refs.push(body);
      return false;
    }
    return true;
  });
  const blocks = f.blocks;

  for (let i = 0; i < blocks.length; i++) {
    const line = blocks[i];
    if (/单个角色列表/.test(line)) { inCharList = true; continue; }
    if (line.trim().startsWith('|')) {
      const { table: t, next } = collectTable(blocks, i);
      i = next - 1;
      if (!t) continue;
      if (inCharList && !charList) charList = t;
      else if (t.header.some((h) => h.includes('名称') || h.includes('编号'))) charList = t;
      // 单阵营特例（站务指定，仅深红王之子）：角色列表后的「图例|阵营特殊物品|介绍」表
      // 被误并入角色列表覆盖了名称表，改为独立捕获，渲染为「特殊阵营物品」章节
      else if (inCharList && t.header.includes('阵营特殊物品')) specialItems = t;
      // 单阵营特例（站务指定，仅蛇之手）：角色列表后的「阵营开局可选择技能」引导文字与
      // 图例/技能表，旧逻辑中该表覆盖了角色列表（同款填充错误），捕获为独立章节防数据丢失
      else if (inCharList && f.label === '蛇之手' && t.header[0] === '图例' && t.header.includes('技能')) factionSkills = t;
      else if (t.header[0] === '栏') {
        const keys = t.rows.map((r) => r[0]);
        if (keys.some((k) => /派系/.test(k))) relations = t; else info = t;
      }
      continue;
    }
    if (/^>\s*\[!/.test(line)) {
      const block = [];
      // 来源行 / 引用块紧跟 callout 时不能被吞进块内（两者独立抽取）
      while (i < blocks.length && (blocks[i].startsWith('>') || blocks[i].trim() === '')) {
        if (/^>\s*(?:\*\*)?数据来源/.test(blocks[i])) break;
        if (/^>\s*(?:数据引用|引用数据)[:：]?\s*/.test(blocks[i])) break;
        if (blocks[i].startsWith('>')) block.push(blocks[i]);
        i++;
      }
      i--;
      const co = parseCallout(block);
      if (co) notes.push(co);
      inCharList = false;
      continue;
    }
    // 裸引用块（阵营级）：「> 数据引用：/引用数据：」标签行 + 多行链接续行，抽到页尾折叠块
    if (/^>\s*(?:数据引用|引用数据)[:：]?\s*/.test(line.trim())) {
      i = grabRefBlock(blocks, i, (r) => refs.push(r));
      continue;
    }
    // 裸「数据来源：」行（阵营级）：与角色页同规则收入页尾折叠块，不再残留在正文简介区
    if (/^>\s*(?:\*\*)?数据来源/.test(line.trim())) {
      sources.push(line.trim().replaceAll('**', '').replace(/^>\s*/, '').trim());
      continue;
    }
    if (/^---\s*$/.test(line) || !line.trim() || /^#\S/.test(line.trim()) || /^阵营关系\s*$/.test(line.trim())) continue;
    // 单阵营特例（站务指定，仅蛇之手）：角色列表后的技能表引导文字，作独立章节标题
    if (inCharList && f.label === '蛇之手' && /^阵营开局可选择技能[:：]?$/.test(line.trim())) { skillsLead = line.trim().replace(/[:：]$/, ''); continue; }
    if (!inCharList) intro.push(convertLinks(fixImg(line)));
  }

  // 通用说明去重 + 数据引用抽取
  const seen = new Set();
  notes = notes.flatMap((co) => {
    const kept = grabRefs(co.content);
    if (!kept.length) return [];
    const key = `${co.type}|${kept.join('\n')}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ ...co, content: kept }];
  });
  intro = grabRefs(intro);
  // 事件阵营页（事件「X」）：「事件档案」引用改指事件档案库内该事件的锚点（站务指定）。
  // 源数据个别 H2 在「事件」与「」间含空格（如「事件 「战术应对二部」」），匹配前先去除空格
  const evLabel = f.label.replaceAll(' ', '');
  const evM = /^事件「(.+)」$/.exec(evLabel);
  const evEntry = evM
    ? eventIndex.get(f.label) ?? eventIndex.get(evM[1]) ?? eventIndex.get(EVENT_FACTION_KEY_FALLBACK[f.label] ?? '')
    : null;
  if (evEntry) intro = intro.map((l) => l.replaceAll('](/events/)', `](/events/#evt-${evEntry.slug})`));

  const icon = factionIconOf(sanitize(f.label));
  // 单阵营特例（站务指定）：并排追加的阵营标识，与主标识同为右上角浮动、依次向左排列
  const extraIcons = (FACTION_EXTRA_ICONS[sanitize(f.label)] ?? []).map(iconUrl);
  const L = ['---', `title: ${yamlStr(f.label)}`, `group: ${yamlStr(f.group)}`];
  if (icon) L.push(`icon: ${yamlStr(icon)}`);
  // 单阵营特例（站务指定）：页内主标题分两行显示（阵营前缀换行后缀），
  // frontmatter title 保持单行，避免浏览器标签页与侧边栏出现换行符
  const TITLE_BREAKS = {
    'Children of The Scarlet King 深红王之子': ['Children of The Scarlet King', '深红王之子'],
    '机动特遣队Epsilon-11"Nine Tailed Fox"九尾狐': ['机动特遣队', 'Epsilon-11"Nine Tailed Fox"九尾狐'],
  };
  const br = TITLE_BREAKS[f.label];
  L.push('---', '', `# ${br ? br.join('<br>') : f.label}`, '');
  if (icon) L.push(`<img class="faction-logo" src="${icon}" alt="${escAttr(f.label)} 阵营标识" loading="lazy">`, '');
  // 单阵营特例（站务指定）：追加标识紧随主标识浮动，DOM 顺序在前者位于最右侧
  for (const ex of extraIcons) L.push(`<img class="faction-logo" src="${ex}" alt="${escAttr(f.label)} 阵营标识" loading="lazy">`, '');

  // 5K 模式：仅保留列表头部，内容以维护提示代替
  if (f.group === '5K模式') {
    L.push('::: info 正在维护，即将上线', '', '5K 模式资料正在整理中，相关内容即将上线，敬请期待。', ':::', '');
    return L.join('\n');
  }

  if (intro.length) L.push(intro.join('\n'), '');
  // 事件阵营页（站务指定）：介绍字段从事件文档说明列同步
  if (evEntry?.desc) L.push('## 介绍', '', convertLinks(fixImg(evEntry.desc)), '');
  if (info) L.push('## 阵营信息', '', tblNoHeaderMd({ header: info.header, rows: info.rows.map((r) => r.map((c) => fixImg(convertLinks(c)))) }), '');
  if (relations) L.push('## 阵营关系', '', tblNoHeaderMd({ header: relations.header, rows: relations.rows.map((r) => r.map((c) => fixImg(convertFactionTags(convertLinks(c))))) }), '');
  // 单阵营特例（站务指定，仅深红王之子）：特殊阵营物品表置于角色列表之前，
  // 独立章节标题「特殊阵营物品」，去除表头；首列即图例列，包一层专属标记类
  // 供主题层跳过出生物品表的分类合并逻辑并定向收窄图例列
  if (specialItems)
    L.push('## 特殊阵营物品', '', `<div class="faction-special-items">\n\n${tblNoHeaderMd({ header: specialItems.header, rows: specialItems.rows.map((r) => r.map((c) => fixImg(convertLinks(c)))) })}\n\n</div>`, '');
  // 角色列表提前至阵营关系之后，通用说明殿后（站务指定）
  if (charList) L.push('## 角色列表', '', tblMd({ header: charList.header, rows: charList.rows.map((r) => r.map((cell) => convertLinks(cell))) }), '');
  // 单阵营特例（站务指定，仅蛇之手）：阵营开局可选择技能表，跟随角色列表、通用说明之前
  if (factionSkills)
    L.push(`## ${skillsLead || '阵营开局可选择技能'}`, '', tblMd({ header: factionSkills.header, rows: factionSkills.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }), '');
  if (notes.length) { L.push('## 通用说明', ''); notes.forEach((co) => L.push(renderCallout({ ...co, title: co.title === '通用说明' ? '' : co.title, content: co.content.map((l) => convertLinks(fixImg(l))) }), '')); }
  // 数据来源行 + 数据引用统一收纳进页尾「数据来源」折叠块（站务指定：全体更换为该组件），默认展开
  const srcLines = [...sources, ...refs.map((r, i) => `${i + 1}. ${r}`)];
  if (srcLines.length)
    L.push('<details class="source-details" open>', '<summary>数据来源</summary>', '', srcLines.join('\n'), '', '</details>', '');
  return L.join('\n');
}

// ---------------- 事件 / 物品渲染 ----------------

function renderEventCat(cat) {
  const t = parseTableSafe(cat.rows);
  const L = ['---', `title: 事件 · ${cat.name}`, `group: 事件`, '---', '', `# ${cat.name}`, ''];
  if (t) L.push(`共 ${t.rows.length} 个事件：`, '', tblMd({
    header: t.header,
    // 保留全部列（站务指定：从事件元数据完整重建），首列事件名加粗并注入锚点 span，其余列原样转换
    rows: t.rows.map((r) => r.map((cell, i) => (i === 0 ? `**${eventAnchorSpan(cell)}${convertLinks(cell ?? '')}**` : convertLinks(fixImg(cell ?? ''))))),
  }), '');
  return L.join('\n');
}

function parseTableSafe(rows) {
  if (!rows.length) return null;
  const parsed = rows.map(splitCells).filter((r) => !r.every((c) => /^-{2,}$/.test(c) || c === ''));
  if (parsed.length < 2) return null;
  return { header: parsed[0], rows: parsed.slice(1) };
}

function renderItemBody(it, card = false) {
  const L = [];
  let note = null;
  let headLegend = ''; // 卡片模式：图例收进卡片头部，与物品名同行展示
  const lines = it.lines;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^>\s*原文写法/.test(line)) { L.push(line, ''); continue; }
    if (/^\*\*备注：?\*\*/.test(line)) { note = convertLinks(line.replace(/^\*\*备注：?\*\*/, '')); continue; }
    if (/^\*\*携带角色：?\*\*/.test(line)) { L.push(`**携带角色：** ${convertLinks(line.replace(/^\*\*携带角色：?\*\*/, ''))}`, ''); continue; }
    if (line.trim().startsWith('|')) {
      const { table: t, next } = collectTable(lines, i);
      i = next - 1;
      if (t && t.header[0] === '图例') {
        for (const r of t.rows) {
          const html = mdImgToHtml(fixImg(r[0] ?? ''));
          if (html !== (r[0] ?? '')) {
            const wrap = `<div class="legend-wrap">${html}</div>`;
            if (card) headLegend += wrap;
            else L.push(wrap, '');
          }
        }
      }
      continue;
    }
    if (line.trim()) L.push(convertLinks(fixImg(line.trim())), '');
  }
  if (note) L.push(`> 备注：${note}`, '');
  // 卡片化布局（物品档案库一览页专用，站务指定）：图例居左、名称居右、正文整行居底；
  // 单物品详情页保持普通布局
  if (card) {
    return [
      '<div class="item-card">',
      '<div class="item-head">',
      headLegend,
      `<div class="item-name">${it.name}</div>`,
      '</div>',
      '',
      ...L,
      '</div>',
    ].join('\n');
  }
  return L.join('\n');
}

function renderItem(it, cat) {
  return ['---', `title: ${yamlStr(it.name)}`, `group: 物品`, `category: ${yamlStr(cat.name)}`, '---', '', `# ${it.name}`, '', renderItemBody(it)].join('\n');
}

// ---------------- 写盘 ----------------

// 先清空旧产物，避免残留过期文件
for (const d of Object.values(OUT)) {
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}

// 为没有阵营条目的角色目录合成阵营（如 5K 模式下无 H2/H4 分组的独立角色），
// 保证侧边栏、阵营总览页与链接索引完整覆盖所有角色
{
  const known = new Set(factions.map((f) => sanitize(f.label)));
  const missing = new Map();
  for (const c of chars) {
    const dir = sanitize(c.factionLabel);
    if (known.has(dir) || missing.has(dir)) continue;
    const members = chars.filter((m) => sanitize(m.factionLabel) === dir);
    missing.set(dir, {
      type: 'faction',
      group: c.group,
      label: c.factionLabel,
      blocks: [
        `本阵营共 ${members.length} 名角色：`,
        '',
        ...members.map((m) => `- [${m.name}](${charPathOf(m)})`),
      ],
    });
  }
  factions.push(...missing.values());
}

let nChars = 0, nFactions = 0;
/* 路径占用表：同名角色依次追加 -1/-2 后缀防文件覆盖。
   仅影响磁盘文件名，不影响 charIndex 的链接路径（first-wins，见上方索引注释） */
const usedPaths = new Set();
for (const c of chars) {
  let suffix = '';
  while (usedPaths.has(charPathOf(c) + suffix)) suffix = `-${Number(suffix.slice(1) || 0) + 1}`;
  usedPaths.add(charPathOf(c) + suffix);
  // 5K模式角色页写入独立板块 /5k/，其余写入 /characters/
  const fp = path.join(is5KChar(c) ? OUT.fivek : OUT.chars, sanitize(c.factionLabel), `${sanitize(c.name)}${suffix}.md`);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, renderChar(c), 'utf8');
  nChars++;
}
for (const f of factions) {
  // 5K模式阵营页写入独立板块 /5k/，其余写入 /factions/
  const fp = path.join(is5K(f.group) || is5K(f.label) ? OUT.fivek : OUT.factions, `${sanitize(f.label)}.md`);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, renderFaction(f), 'utf8');
  nFactions++;
}
for (const cat of eventCats) {
  const d = path.join(OUT.events);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, `${sanitize(cat.name)}.md`), renderEventCat(cat), 'utf8');
}
let nItems = 0;
for (const cat of itemCats) {
  fs.mkdirSync(path.join(OUT.items, sanitize(cat.name)), { recursive: true });
  for (const it of cat.items) {
    fs.writeFileSync(path.join(OUT.items, sanitize(cat.name), `${sanitize(it.name)}.md`), renderItem(it, cat), 'utf8');
    nItems++;
  }
  const list = cat.items.map((it) => `- [${it.name}](${itemPathOf(it)})`).join('\n');
  fs.writeFileSync(
    path.join(OUT.items, `${sanitize(cat.name)}.md`),
    `---\ntitle: 物品 · ${cat.name}\ngroup: 物品\n---\n\n# ${cat.name}\n\n共 ${cat.items.length} 件：\n\n${list}\n`,
    'utf8'
  );
}
{
  // 事件 / 物品采用单页长滚动布局：所有分类内容聚合进 index，侧边栏锚点定位
  const evTables = eventCats.map((cat) => ({ cat, t: parseTableSafe(cat.rows) }));
  const evTotal = evTables.reduce((n, { t }) => n + (t ? t.rows.length : 0), 0);
  const evSections = evTables.map(({ cat, t }) => {
    const body = t ? tblMd({
      header: t.header,
      // 与分类页同规则：保留全部列（站务指定：从事件元数据完整重建），首列加粗并注入锚点 span
      rows: t.rows.map((r) => r.map((cell, i) => (i === 0 ? `**${eventAnchorSpan(cell)}${convertLinks(cell ?? '')}**` : convertLinks(fixImg(cell ?? ''))))),
    }) : '';
    return `## ${cat.name}\n\n${body}`;
  });
  const evIntroBlock = eventIntro.length ? `${convertLinks(eventIntro.join('\n'))}\n\n` : '';
  fs.writeFileSync(
    path.join(OUT.events, 'index.md'),
    `---\ntitle: 事件档案库\ngroup: 事件\n---\n\n# 事件档案库\n\n${evIntroBlock}共 ${evTotal} 个事件，按类别整理，点击左侧分类可直接跳转到对应区块。\n\n${evSections.join('\n\n')}\n`
  );
  const itSections = itemCats.map((cat) => {
    const intro = cat.intro.length ? `${convertLinks(fixImg(cat.intro.join('\n')))}\n\n` : '';
    // 一览页卡片化布局：卡片模式渲染，### 标题保留供锚点定位（CSS 隐藏视觉展示）；
    // 卡片间必须空行分隔，否则相邻 ### 会被 Markdown 归入未结束的 HTML 块导致锚点失效
    const body = cat.items.map((it) => `### ${it.name}\n\n${renderItemBody(it, true)}`).join('\n\n');
    return `## ${cat.name}\n\n${intro}${body}`;
  });
  fs.writeFileSync(
    path.join(OUT.items, 'index.md'),
    `---\ntitle: 物品档案库\ngroup: 物品\n---\n\n# 物品档案库\n\n共 ${nItems} 件物品，按类别整理，点击左侧分类可直接跳转到对应区块。\n\n${itSections.join('\n\n')}\n`
  );
}

// 阵营总览页 + 角色档案落地页（均按大类分组）
// 注意：/characters/index.md 必须由脚本生成。docs/characters 目录会在重建时被整体清空，
// 手工放置的 index.md 会被误删，导致全站「浏览档案」入口 404。
const GROUP_INTRO = {
  '开局阵营': '开局可选的基础阵营：',
  '基金会常规支援': '基金会方常规呼叫的支援力量：',
  '未知支援阵营': '立场与来源各异的非常规势力：',
  '事件支援阵营': '随特定事件登场的临时阵营：',
  '事件特殊角色': '各事件中登场的特殊角色：',
  '5K模式': '5K 模式专属的阵营与角色：',
};
{
  const countOf = (f) => chars.filter((c) => c.factionLabel === f.label).length;
  const fivekFactions = factions.filter(is5KFaction);
  const mainFactions = factions.filter((f) => !is5KFaction(f));
  const fivekChars = chars.filter(is5KChar);
  const mainChars = chars.filter((c) => !is5KChar(c));
  const byGroup = new Map();
  for (const f of factions) {
    if (is5KFaction(f)) continue; // 5K模式阵营迁入独立板块，主板块一览页不再列出
    const g = byGroup.get(f.group) ?? [];
    g.push(`- [${f.label}](${factionPathOf(f)})（${countOf(f)} 名角色）`);
    byGroup.set(f.group, g);
  }
  const body = [...byGroup.entries()]
    .map(([g, items]) => `## ${g}\n\n${GROUP_INTRO[g] ?? ''}\n\n${items.join('\n')}`.trimEnd())
    .join('\n\n');
  fs.writeFileSync(
    path.join(OUT.factions, 'index.md'),
    `---\ntitle: 阵营总览\n---\n\n# 阵营总览\n\n共 ${mainFactions.length} 个阵营 / ${mainChars.length} 名角色：\n\n${body}\n`
  );
  fs.writeFileSync(
    path.join(OUT.chars, 'index.md'),
    `---\ntitle: 角色档案\n---\n\n# 角色档案\n\n收录全部 ${mainChars.length} 名角色，按大类组织。点击任一阵营进入阵营总览页，可在页面内查看该阵营全部角色，或通过左侧导航在阵营与角色之间切换。5K模式角色请通过顶部导航「5K」入口访问。\n\n${body}\n`
  );
  // 5K模式独立板块落地页（站务指定：入口就叫5K）
  const fivekBody = fivekFactions
    .map((f) => `- [${f.label}](${factionPathOf(f)})（${countOf(f)} 名角色）`)
    .join('\n');
  fs.writeFileSync(
    path.join(OUT.fivek, 'index.md'),
    `---\ntitle: 5K模式\n---\n\n# 5K模式\n\n5K 模式专属的阵营与角色。共 ${fivekFactions.length} 个阵营 / ${fivekChars.length} 名角色：\n\n${fivekBody}\n`
  );
}

// factions.json（供 gen-sidebar 构建 3 级侧边栏：大类 → 阵营/分类 → 页面）
const manifest = [
  ...factions.map((f) => (f.parent
    ? { group: f.group, label: f.label, dir: sanitize(f.label), parent: f.parent, type: 'faction' }
    : { group: f.group, label: f.label, dir: sanitize(f.label), type: 'faction' })),
  ...eventCats.map((c) => ({ group: '事件', label: c.name, dir: sanitize(c.name), type: 'events' })),
  ...itemCats.map((c) => ({ group: '物品', label: c.name, dir: sanitize(c.name), type: 'items' })),
];
fs.mkdirSync(path.join(outRoot, '.vitepress'), { recursive: true });
fs.writeFileSync(path.join(outRoot, '.vitepress/factions.json'), JSON.stringify(manifest, null, 2), 'utf8');

const evCount = eventCats.reduce((n, c) => n + (parseTableSafe(c.rows)?.rows.length ?? 0), 0);
console.log(`完成：${nChars} 角色 / ${nFactions} 阵营页 / ${evCount} 事件 / ${nItems} 物品 / ${itemCats.length} 物品分类 / ${eventCats.length} 事件分类`);
