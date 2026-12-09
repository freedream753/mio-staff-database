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
import { FACTION_TAG_LINKS, FACTION_TAG_NO_LINK, factionTagPattern } from './config/faction-tags.mjs';
import { FACTION_ICONS, CHAR_ICONS, FACTION_EXTRA_ICONS, TITLE_BREAKS } from './config/icons.mjs';
import { IMG_FIX, SOURCE_TEXT_FIXES } from './config/source-fixes.mjs';
import { DOC_ALIASES, EVENT_FACTION_KEY_FALLBACK, PARSER_MARKERS } from './config/doc-aliases.mjs';
import { CHAR_LINE_PREPROCESSORS, FACTION_LINE_PREPROCESSORS, CHAR_TABLE_RULES } from './config/char-rules.mjs';
import { WHITELIST_PAGES, PROTECTED_PAGES } from './config/whitelist.mjs';
import { webpSize } from './webp-dim.mjs';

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
  weapons: path.join(outRoot, 'weapons'),
};
for (const d of Object.values(OUT)) fs.mkdirSync(d, { recursive: true });

const readRaw = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const sanitize = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '').replace(/^[.]+/, '');
const enc = encodeURIComponent;
// YAML 双引号转义（角色名含 " 时必须转义，否则 frontmatter 解析失败）
const yamlStr = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
// 源数据已知错误修正表见 config/source-fixes.mjs

// /mio/ 资源真实文件名索引：对引用做大小写校正。
// Windows 文件系统大小写不敏感，源数据的错误大小写在本地难以察觉；
// 但 VitePress dev 的模块解析与 GitHub Pages 的文件服务均区分大小写，
// 错误大小写会导致 dev 下整页 404（import 失败）或生产环境图片 404。
const MIO_DIR = path.join(ROOT, 'docs/public/mio');
const mioFileIndex = new Map(); // 小写相对路径 → 实际相对路径
const mioSizeIndex = new Map(); // 实际相对路径 → [宽, 高]（供 img 注入 width/height 消除布局抖动）
(function indexMio(dir, rel = '') {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${f.name}` : f.name;
    if (f.isDirectory()) indexMio(path.join(dir, f.name), r);
    else {
      mioFileIndex.set(r.toLowerCase().replaceAll('\\', '/'), r.replaceAll('\\', '/'));
      if (f.name.toLowerCase().endsWith('.webp')) {
        const dim = webpSize(fs.readFileSync(path.join(dir, f.name)));
        if (dim) mioSizeIndex.set(r.replaceAll('\\', '/'), dim);
      }
    }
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
// 按 /mio/ URL 注入真实宽高属性（宽度百分比引用等非文件路径返回空串）
const dimsAttr = (url) => {
  const m = String(url).match(/^\/mio\/(.+)$/);
  if (!m) return '';
  const dim = mioSizeIndex.get(decodeURIComponent(m[1]).replaceAll('\\', '/'));
  return dim ? ` width="${dim[0]}" height="${dim[1]}"` : '';
};
const read = (f) => {
  let t = readRaw(f);
  // 源数据已知错误集中修正（见 config/source-fixes.mjs）
  for (const [from, to] of SOURCE_TEXT_FIXES) t = t.replaceAll(from, to);
  return t;
};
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

/** 把 Markdown 图例图片统一转为固定尺寸的 <img class="legend">（旧站 |100 / |60 尺寸语义 → 统一 96×96）
 *  宽高属性取自真实文件尺寸，浏览器据此预留布局空间，消除懒加载图片撑开表格的抖动 */
const mdImgToHtml = (t, cls = 'legend') =>
  t.replace(
    /!\[([^|\]]*)(?:\|(\d+))?\]\(((?:[^()\s]|\([^)]*\))+)\)/g,
    (m, alt, size, src) => `<img class="${cls}" src="${escAttr(src)}" alt="${escAttr((alt || '').trim())}"${dimsAttr(src)} loading="lazy" decoding="async">`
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
  const SPECIAL_H1 = PARSER_MARKERS.specialH1;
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
    } else if (target && (mode === '5k' || mode === 'main') && target.type === 'char' && line.includes(PARSER_MARKERS.singleCharList)) {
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

/* 武器板块拆分（站务指定）：武器类物品从物品板块完全提取，独立为 /weapons/ 板块。
   「投掷武器」为源文档从「消耗品与投掷物」拆出的新分类（6 件投掷武器）。
   类目名单与源文档 H2 分类一一对应，新增武器分类需同步此清单 */
const WEAPON_CATS = new Set([
  '手枪', '冲锋枪', '步枪', '狙击与精确步枪', '机枪', '霰弹枪', '重武器', '特殊与专属武器', '投掷武器',
]);
const weaponCats = itemCats.filter((c) => WEAPON_CATS.has(c.name));
const nonWeaponCats = itemCats.filter((c) => !WEAPON_CATS.has(c.name));
const isWeaponCat = (name) => WEAPON_CATS.has(name);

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
/* 事件阵营页 label 与事件文档键名不一致的回退映射见 config/doc-aliases.mjs
   （事件「战术应对二部」对应 Site-19战术应对二部） */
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
   锚点由 slugify(item.name) 生成，与 VitePress 渲染的标题 id 一致；
   武器条目（站务指定：武器板块独立）跳转武器档案库锚点 /weapons/archive#锚点 */
const itemPathOf = (it, catName) => (catName && isWeaponCat(catName)
  ? `/weapons/archive#${slugify(it.name)}`
  : `/items/#${slugify(it.name)}`);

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
/* 武器锚点集合（站务指定：武器板块独立）：convertLinks 按命中 slug 判定武器条目，
   路由到武器档案库锚点 /weapons/archive#锚点，其余物品保持 /items/#锚点 */
const weaponSlugs = new Set();
for (const cat of weaponCats) for (const it of cat.items) {
  weaponSlugs.add(slugify(it.name));
  for (const sub of it.subs) weaponSlugs.add(slugify(sub));
}
const itemLinkOf = (slug) => (weaponSlugs.has(slug) ? `/weapons/archive#${slug}` : `/items/#${slug}`);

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
      // 无文档前缀的双链（如物品文档目录节 [[#物品名]]）：按 角色 → 阵营 → 物品 顺序解析，
      // 物品命中统一跳转物品一览页锚点（站务指定：文档内跳转统一转物品锚点格式）
      if (charIndex.has(anchor)) return `[${label}](${charIndex.get(anchor)})`;
      if (factionIndex.has(anchor)) return `[${label}](${factionIndex.get(anchor)})`;
      const slug = itemIndex.get(anchor) ?? itemIndexLoose.get(anchor.replaceAll(' ', '').toLowerCase());
      if (slug) return `[${label}](${itemLinkOf(slug)})`;
    } else if (docType === 'items') {
      const slug = itemIndex.get(anchor) ?? itemIndexLoose.get(anchor.replaceAll(' ', '').toLowerCase());
      if (slug) return `[${label}](${itemLinkOf(slug)})`;
    } else if (docType === 'events') {
      // 事件文档整体引用（如阵营页「事件档案」行）：指向事件档案库页
      return `[${label}](/events/)`;
    }
    return label;
  });
}

// 文档别名映射见 config/doc-aliases.mjs（DOC_ALIASES）

// 阵营/角色标识映射见 config/icons.mjs（FACTION_ICONS / CHAR_ICONS / FACTION_EXTRA_ICONS）
const iconUrl = (key) => '/mio/阵营图标/' + key.split('/').map(enc).join('/') + '.webp';
const factionIconOf = (dir, name) => {
  const key = (name && CHAR_ICONS[name]) || FACTION_ICONS[dir];
  // 路径按段编码：5K 子目录的「/」必须保留为路径分隔符，不能被整体编码成 %2F
  return key ? iconUrl(key) : null;
};

// 源数据标识行（站务指定：logo 声明下沉到母数据）：
//   ![[src/RXSEND MIO服 WIKI/mio/阵营图标/xxx.webp]]
// 阵营节（H2 阵营 / H3 子阵营 / 5K H3 阵营）声明阵营 logo，该阵营下角色自动选用；
// 可声明多枚（同一行或分行均可）：首枚为主标识，其余为并排追加标识（如事件「外围战事」双 logo）；
// 「事件特殊角色」H2 角色节在描述前声明自有 logo。声明行被解析器整体消费，不进入正文。
const SRC_LOGO_ALL = /!\[\[src\/RXSEND MIO服 WIKI\/mio\/阵营图标\/([^\]]+?)\.webp\]\]/g;
const hasSrcLogo = (l) => /!\[\[src\/RXSEND MIO服 WIKI\/mio\/阵营图标\/[^\]]+?\.webp\]\]/.test(l);
const srcLogoUrl = (key) => {
  // key 为阵营图标目录下的相对键名（如 SCP / 5K/GRU-CI），按真实文件名校正大小写
  const relIdx = `阵营图标/${key}.webp`;
  const fixed = mioFileIndex.get(relIdx.toLowerCase()) ?? relIdx;
  // 与 iconUrl 同编码规则：「阵营图标」目录段保持字面量，仅文件段按段编码（5K 的「/」保留为分隔符）
  const segs = fixed.split('/');
  return '/mio/阵营图标/' + segs.slice(1).map(enc).join('/');
};

// ---------------- 角色渲染 ----------------

const BADGE_KEYS = ['阵营', '等级', '角色类型', '项目等级'];
const HIDDEN_KEYS = [...BADGE_KEYS, '抗性-头部', '抗性-躯干', '抗性-手臂', '抗性-腿部'];

// 抗性显示白名单（站务指定）：仅 外部数据/wiki数据20261206.md 中收录了子弹抗性数据的角色
// 在网页端显示抗性模块；其余角色（SCP 等）源数据中虽存在抗性行但不在文档内，继续隐藏
const RESISTANCE_DOC = path.join(ROOT, '外部数据/wiki数据20261206.md');
const RESISTANCE_WHITELIST = (() => {
  const set = new Set();
  try {
    let cur = null;
    for (const l of fs.readFileSync(RESISTANCE_DOC, 'utf8').split(/\r?\n/)) {
      const h = l.match(/^##\s+(.+?)\s*$/);
      if (h) { cur = h[1].trim(); continue; }
      if (cur && /^\|\s*子弹抗性[·\s]/.test(l)) set.add(cur);
    }
  } catch { /* 文档缺失时不显示任何抗性 */ }
  return set;
})();

// 抗性行分组渲染：普通抗性 / 换装前抗性 / 换装后抗性，键名压缩为 头部/躯干/手臂/腿部
const RES_ORDER = ['头部', '躯干', '手臂', '腿部'];
function renderResistance(rows) {
  const groups = new Map([['抗性', []], ['换装前抗性', []], ['换装后抗性', []]]);
  for (const [k, v] of rows) {
    const m = k.match(/^(换装前|换装后)?抗性-(头部|躯干|手臂|腿部)$/);
    if (m) groups.get(`${m[1] ?? ''}抗性`).push([m[2], v]);
  }
  const L = [];
  for (const [label, arr] of groups) {
    if (!arr.length) continue;
    arr.sort((a, b) => RES_ORDER.indexOf(a[0]) - RES_ORDER.indexOf(b[0]));
    // 抗性专用组件（站务指定）：单容器四格分区，扁平样式；分组名走 label 属性
    L.push(`<ResistanceGrid label='${label}' :parts='${JSON.stringify(Object.fromEntries(arr)).replaceAll("'", '&#39;')}' />`, '');
  }
  return L;
}

/* 角色特例规则表（行预处理器 + 表格处理器）已迁入 config/char-rules.mjs，
   handle 所需解析工具由 extractChar 构造 ctx 时注入（ctx.helpers） */

/* ② 表格处理器已迁入 config/char-rules.mjs（CHAR_TABLE_RULES），
   未命中规则的表格走下方 extractChar 的通用装备/信息表兜底 */

function extractChar(c) {
  const out = { image: null, desc: [], refresh: [], gameplay: [], abilities: [], abilityTable: null, abilityGroups: [], upgrades: [], callouts: [], stats: [], extras: [], seq: [], source: null, refs: [] };
  // 解析中间态收敛到 ctx（D1 重构）：特例表处理器与主流程共享读写；
  // helpers 注入解析工具（规则模块零 import，见 config/char-rules.mjs）
  const ctx = { out, pendingLabel: null, grpBuf: [], helpers: { convertLinks, fixImg, tblMd, tblNoHeaderMd } };
  let mode = null;
  // 角色级 / 阵营级行预处理器（特例规则表 ①，站务指定）
  let lines = CHAR_LINE_PREPROCESSORS[c.name]?.(c.lines) ?? c.lines;
  const facPre = FACTION_LINE_PREPROCESSORS[c.factionLabel];
  if (facPre) lines = facPre(lines);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // 源数据标识行（事件特殊角色等）：消费为角色自有 logo，不进入正文
    if (hasSrcLogo(line)) {
      const keys = [...line.matchAll(SRC_LOGO_ALL)].map((m) => m[1]);
      if (!out.srcIcon && keys.length) out.srcIcon = srcLogoUrl(keys[0]);
      continue;
    }
    if (/^\*\*描述：?\*\*/.test(line)) { mode = 'desc'; continue; }
    // 刷新条件栏（站务指定，现仅事件特殊角色使用）：独立模块，渲染在描述之后
    if (/^\*\*刷新条件：?\*\*/.test(line)) { mode = 'refresh'; continue; }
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
      else if (mode === 'refresh') out.refresh.push(text);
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
  // 图标优先级（站务指定）：角色节自有 logo（事件特殊角色）→ 所属阵营源数据 logo →
  // config 图标映射兜底（FACTION_ICONS / CHAR_ICONS）
  const icon = x.srcIcon ?? factionSrcIcons.get(c.factionLabel) ?? factionIconOf(sanitize(c.factionLabel), c.name);
  const fm = {
    name: c.name,
    group: c.group,
    faction: sanitize(c.factionLabel),
    factionLabel: c.factionLabel,
    icon,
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
  // 刷新条件栏：紧随描述之后，有数据才渲染（现仅事件特殊角色使用）
  if (x.refresh.length && !isGocSeq) L.push('## 刷新条件', '', x.refresh.join('\n'), '');
  if (x.gameplay.length && !isGocSeq) L.push('## 基础玩法', '', x.gameplay.join('\n'), '');
  if (isGocSeq) {
    // 单角色特例：模块严格按源数据顺序（描述 → 刷新条件 → 基础玩法 → 注意事项 → 补充信息 → 技能）
    if (x.desc.length) L.push('## 描述', '', x.desc.join('\n'), '');
    if (x.refresh.length) L.push('## 刷新条件', '', x.refresh.join('\n'), '');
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
  // 抗性模块：仅白名单角色渲染（普通抗性与换装前/后抗性分组）
  const resLines = RESISTANCE_WHITELIST.has(c.name) ? renderResistance(x.stats) : [];
  if (Object.keys(stats).length || resLines.length) {
    L.push('## 属性', '');
    if (Object.keys(stats).length) L.push(`<StatGrid :stats='${JSON.stringify(stats).replaceAll("'", '&#39;')}' />`, '');
    L.push(...resLines);
  }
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
    // 源数据标识行：已在预提取阶段消费为阵营 logo，不进入正文简介
    if (hasSrcLogo(line)) continue;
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

  // 阵营 logo 优先取源数据标识行（站务指定：logo 声明下沉到母数据），未声明时回退 config 映射
  const icon = f.srcIcon ?? factionIconOf(sanitize(f.label));
  // 并排追加标识（站务指定）：优先取源数据声明中主标识之外的枚举（如同行双 logo），
  // 源数据未追加声明时回退 config 映射（FACTION_EXTRA_ICONS）；与主标识去重
  const extraIcons = (f.srcIcons?.length > 1
    ? f.srcIcons.slice(1)
    : (FACTION_EXTRA_ICONS[sanitize(f.label)] ?? []).map(iconUrl)
  ).filter((u) => u !== icon);
  const L = ['---', `title: ${yamlStr(f.label)}`, `group: ${yamlStr(f.group)}`];
  if (icon) L.push(`icon: ${yamlStr(icon)}`);
  // 单阵营特例（站务指定）：页内主标题分两行显示（阵营前缀换行后缀），
  // frontmatter title 保持单行，避免浏览器标签页与侧边栏出现换行符（映射见 config/icons.mjs）
  const br = TITLE_BREAKS[f.label];
  L.push('---', '', `# ${br ? br.join('<br>') : f.label}`, '');
  // 页首阵营标识是首屏大图：eager + fetchpriority=high 提升 LCP，宽高属性消除右上角浮动区抖动
  if (icon) L.push(`<img class="faction-logo" src="${icon}" alt="${escAttr(f.label)} 阵营标识"${dimsAttr(icon)} fetchpriority="high" decoding="async">`, '');
  // 单阵营特例（站务指定）：追加标识紧随主标识浮动，DOM 顺序在前者位于最右侧
  for (const ex of extraIcons) L.push(`<img class="faction-logo" src="${ex}" alt="${escAttr(f.label)} 阵营标识"${dimsAttr(ex)} fetchpriority="high" decoding="async">`, '');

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
  // 武器条目（站务指定：武器板块独立）frontmatter group 标记为 武器
  return ['---', `title: ${yamlStr(it.name)}`, `group: ${isWeaponCat(cat.name) ? '武器' : '物品'}`, `category: ${yamlStr(cat.name)}`, '---', '', `# ${it.name}`, '', renderItemBody(it)].join('\n');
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

// 阵营 logo 预提取（站务指定：logo 声明下沉到母数据，阵营下角色自动选用阵营 logo）。
// 须在角色渲染前完成：角色 frontmatter icon 经 factionSrcIcons 按阵营 label 反查。
// 可声明多枚（同行/分行均可）：首枚为主标识，其余存入 f.srcIcons 作为并排追加标识
const factionSrcIcons = new Map(); // 阵营 label → 源数据声明的主 logo URL
for (const f of factions) {
  const keys = (f.blocks ?? []).flatMap((l) => [...l.matchAll(SRC_LOGO_ALL)].map((m) => m[1]));
  if (keys.length) {
    f.srcIcons = keys.map(srcLogoUrl);
    f.srcIcon = f.srcIcons[0];
    if (!factionSrcIcons.has(f.label)) factionSrcIcons.set(f.label, f.srcIcon);
  }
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
let nItems = 0, nWeapons = 0;
// 物品写盘（站务指定：武器板块独立——武器类目写入 /weapons/，其余写入 /items/）
for (const cat of itemCats) {
  const base = isWeaponCat(cat.name) ? OUT.weapons : OUT.items;
  fs.mkdirSync(path.join(base, sanitize(cat.name)), { recursive: true });
  for (const it of cat.items) {
    fs.writeFileSync(path.join(base, sanitize(cat.name), `${sanitize(it.name)}.md`), renderItem(it, cat), 'utf8');
    if (isWeaponCat(cat.name)) nWeapons++; else nItems++;
  }
  const list = cat.items.map((it) => `- [${it.name}](${itemPathOf(it, cat.name)})`).join('\n');
  const grp = isWeaponCat(cat.name) ? '武器' : '物品';
  fs.writeFileSync(
    path.join(base, `${sanitize(cat.name)}.md`),
    `---\ntitle: ${grp} · ${cat.name}\ngroup: ${grp}\n---\n\n# ${cat.name}\n\n共 ${cat.items.length} 件：\n\n${list}\n`,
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
  const itSections = nonWeaponCats.map((cat) => {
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
  // 武器档案库（站务指定：武器板块独立）：与物品档案库同构的单页长滚动布局，
  // 武器条目锚点供全站「武器名」引用跳转（/weapons/archive#锚点）
  const wpSections = weaponCats.map((cat) => {
    const intro = cat.intro.length ? `${convertLinks(fixImg(cat.intro.join('\n')))}\n\n` : '';
    const body = cat.items.map((it) => `### ${it.name}\n\n${renderItemBody(it, true)}`).join('\n\n');
    return `## ${cat.name}\n\n${intro}${body}`;
  });
  fs.writeFileSync(
    path.join(OUT.weapons, 'archive.md'),
    `---\ntitle: 武器档案库\ngroup: 武器\n---\n\n# 武器档案库\n\n共 ${nWeapons} 件武器，按类别整理，点击左侧分类可直接跳转到对应区块；3D 模型图鉴请见顶部导航「武器」入口。\n\n${wpSections.join('\n\n')}\n`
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
  ...itemCats.map((c) => (isWeaponCat(c.name)
    ? { group: '武器', label: c.name, dir: sanitize(c.name), type: 'weapons' }
    : { group: '物品', label: c.name, dir: sanitize(c.name), type: 'items' })),
];
fs.mkdirSync(path.join(outRoot, '.vitepress'), { recursive: true });
fs.writeFileSync(path.join(outRoot, '.vitepress/factions.json'), JSON.stringify(manifest, null, 2), 'utf8');

// 图片尺寸清单（供 DossierHeader / AbilityList / UpgradeList 等 Vue 组件注入宽高属性）。
// 恒写入真实 docs/.vitepress/generated/（不随 --out 重定向），随 git 提交供 CI 构建直接引用；
// 仅收录组件会用到的目录，控制打进 JS 包的体积。键为解码后的 /mio/ URL 路径。
const MANIFEST_DIRS = new Set(['阵营图标', '人物模型', '技能', '5K技能']);
const imgManifest = {};
for (const [rel, [w, h]] of mioSizeIndex) {
  if (MANIFEST_DIRS.has(rel.split('/')[0])) imgManifest[`/mio/${rel}`] = [w, h];
}
fs.mkdirSync(path.join(ROOT, 'docs/.vitepress/generated'), { recursive: true });
fs.writeFileSync(
  path.join(ROOT, 'docs/.vitepress/generated/image-sizes.json'),
  JSON.stringify(imgManifest, null, 2),
  'utf8'
);

// ---------------- 白名单整页覆盖（逃生舱，注册表见 config/whitelist.mjs） ----------------

// 写盘顺序保证覆盖页不被清掉：整目录清空 → 常规生成（上方） → 此处原样拷贝覆盖。
// 手工页放 src/overrides/pages/，路径镜像 docs 相对路径（如 characters/科研部门/X.md）
{
  const OVERRIDES_DIR = path.join(ROOT, 'src/overrides/pages');
  const norm = (p) => p.replaceAll('\\', '/');
  // 首段必须是已知命名空间：否则页面会落进 audit 全站校验（固定目录清单）之外的盲区
  const ALLOWED_ROOTS = new Set(['characters', 'factions', 'events', 'items', '5k', 'weapons']);
  // 注册表校验：命名空间 / 禁覆盖名单 / sanitize 一致性 / 源文件存在性
  for (const rel of WHITELIST_PAGES.map(norm)) {
    if (!ALLOWED_ROOTS.has(rel.split('/')[0])) {
      console.error(`白名单配置错误：${rel} 首段命名空间不在 ${[...ALLOWED_ROOTS].join('/')} 之内（避免逃过 audit 全站守护）`);
      process.exit(1);
    }
    if (PROTECTED_PAGES.includes(rel)) {
      console.error(`白名单配置错误：${rel} 属于禁覆盖名单（落地页与统计守护依赖脚本生成）`);
      process.exit(1);
    }
    const bad = rel
      .split('/')
      .slice(1)
      .find((s) => s !== 'index.md' && sanitize(s.replace(/\.md$/, '')) !== s.replace(/\.md$/, ''));
    if (bad) {
      console.error(`白名单配置错误：${rel} 段名「${bad}」与 sanitize 产物不一致（镜像路径必须逐字等于生成路径）`);
      process.exit(1);
    }
    if (!fs.existsSync(path.join(OVERRIDES_DIR, rel))) {
      console.error(`白名单配置错误：${rel} 已登记但 src/overrides/pages/ 下缺少源文件`);
      process.exit(1);
    }
  }
  // 拷贝覆盖：目录下所有 .md 按相对路径写入输出根目录；未登记的文件给出提醒
  const registered = new Set(WHITELIST_PAGES.map(norm));
  const copyOverrides = (dir, rel = '') => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${f.name}` : f.name;
      if (f.isDirectory()) copyOverrides(path.join(dir, f.name), r);
      else if (f.name.endsWith('.md')) {
        if (!registered.has(norm(r))) console.warn(`提醒：src/overrides/pages/${norm(r)} 未在 whitelist.mjs 登记，不会被视为合法覆盖页`);
        fs.mkdirSync(path.dirname(path.join(outRoot, r)), { recursive: true });
        fs.copyFileSync(path.join(dir, f.name), path.join(outRoot, r));
      }
    }
  };
  copyOverrides(OVERRIDES_DIR);
}

const evCount = eventCats.reduce((n, c) => n + (parseTableSafe(c.rows)?.rows.length ?? 0), 0);
console.log(`完成：${nChars} 角色 / ${nFactions} 阵营页 / ${evCount} 事件 / ${nItems} 物品 / ${nWeapons} 武器 / ${weaponCats.length} 武器分类 / ${nonWeaponCats.length} 物品分类 / ${eventCats.length} 事件分类`);
