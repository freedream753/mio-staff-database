/**
 * 全站卡片审查脚本：对照源数据校验生成内容。
 * 用法: node scripts/audit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { slugify } from './slugify.mjs';
import { webpSize } from './webp-dim.mjs';
import { FACTION_TAG_LINKS, FACTION_TAG_NO_LINK, factionTagPattern } from './config/faction-tags.mjs';
import { WHITELIST_PAGES, PROTECTED_PAGES } from './config/whitelist.mjs';
import { HINTS } from './config/audit-hints.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src/RXSEND MIO服 WIKI');
const DOCS = path.join(ROOT, 'docs');
const PUB = path.join(DOCS, 'public');

const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const sanitize = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '').replace(/^[.]+/, '');

const issues = [];
const add = (loc, type, detail, fix) => issues.push({ loc, type, detail, fix });

// ---------------- 源数据提取（独立于 parse-wiki 的简化版，用于交叉核对） ----------------

function extractSourceChars() {
  const out = [];
  const files = [
    ['RXSEND MIO服 全角色文档WIKI（MarkDown草版）.md', 'main'],
    ['RXSEND MIO服 全角色文档WIKI 5K模式（MarkDown草版）.md', '5k'],
  ];
  for (const [file, mode] of files) {
    const lines = read(file).split(/\r?\n/);
    let h1 = null, h2 = null, h3 = null, cur = null;
    const flush = () => { if (cur) out.push(cur); cur = null; };
    for (const line of lines) {
      let m;
      if (mode === 'main' && (m = line.match(/^# (?!#)(.+)/))) { flush(); h1 = m[1].trim(); }
      else if ((m = line.match(/^## (?!#)(.+)/))) {
        flush();
        h2 = m[1].trim();
        // 「事件特殊角色」大类下 H2 直接是角色
        if (mode === 'main' && h1 === '事件特殊角色') cur = { name: h2, group: h1, faction: h1, lines: [] };
      } else if ((m = line.match(/^### (?!#)(.+)/))) {
        flush();
        h3 = m[1].trim();
        cur = { name: h3, group: mode === 'main' ? h1 : '5K模式', faction: mode === 'main' ? h2 : h3, lines: [] };
      } else if ((m = line.match(/^#### (?!#)(.+)/))) {
        flush();
        // main 模式与 5K 模式同构：H3「子阵营」（含「单个角色列表」）下的 #### 为具体角色，各自成页
        cur = { name: m[1].trim(), group: mode === 'main' ? h1 : '5K模式', faction: h3, lines: [] };
      } else if (cur) {
        // 「单个角色列表」标记当前 H3 节为阵营而非角色，作为角色条目直接丢弃（与 parse-wiki 转换逻辑一致）
        if (/单个角色列表/.test(line)) { cur = null; continue; }
        cur.lines.push(line);
      }
    }
    flush();
  }
  return out;
}

// ---------------- 1. 角色页校验 ----------------

// 5K模式独立板块（站务指定）：角色页位于 docs/5k/<阵营>/，与 docs/characters/ 一并收集
const charRoots = [
  { name: 'characters', root: path.join(DOCS, 'characters') },
  { name: '5k', root: path.join(DOCS, '5k') },
];
// 落地页守护：/characters/ 是全站入口，缺失会导致所有「浏览档案」链接 404
if (!fs.existsSync(path.join(DOCS, 'characters', 'index.md'))) {
  add('characters/index.md', '遗漏', '角色档案落地页缺失（parse-wiki 重建目录时被清除）', '重新运行 parse-wiki.mjs 生成');
}
if (!fs.existsSync(path.join(DOCS, '5k', 'index.md'))) {
  add('5k/index.md', '遗漏', '5K模式落地页缺失', '重新运行 parse-wiki.mjs 生成');
}
const genChars = []; // {file, factionDir, fm, body}
const whitelistSet = new Set(WHITELIST_PAGES);
for (const { name: rootName, root } of charRoots) {
  const subDirs = fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory());
  for (const d of subDirs) {
    for (const f of fs.readdirSync(path.join(root, d))) {
      if (!f.endsWith('.md')) continue;
      const full = path.join(root, d, f);
      const raw = fs.readFileSync(full, 'utf8');
      // frontmatter 兼容 CRLF 行尾（避免个别文件行尾差异导致整页漏检）
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
      if (!m) { add(`${rootName}/${d}/${f}`, '格式', '缺少 frontmatter', '补齐 --- 块'); continue; }
      const fm = {};
      for (const l of m[1].split('\n')) {
        const kv = l.match(/^(\w+):\s*(.*)$/);
        if (!kv) continue;
        let v = kv[2].trim();
        try { v = JSON.parse(v); } catch { /* 保留原值 */ }
        fm[kv[1]] = String(v);
      }
      genChars.push({ file: `${rootName}/${d}/${f}`, dir: d, name: f.slice(0, -3), fm, body: m[2], raw });
    }
  }
}

const srcChars = extractSourceChars();
const srcByName = new Map(srcChars.map((c) => [c.name, c]));

for (const g of genChars) {
  // frontmatter 必填字段
  for (const k of ['name', 'group', 'faction', 'factionLabel', 'status']) {
    if (!g.fm[k]) add(g.file, 'frontmatter', `缺少必填字段 ${k}`, '重新生成或手动补齐');
  }
  if (!['verified', 'draft', 'outdated'].includes(g.fm.status)) add(g.file, 'frontmatter', `status 非法值: ${g.fm.status}`, '应为 verified/draft/outdated');
  // Obsidian 语法残留（[[..]] 双链；[[x](url) 形式的普通 Markdown 链接不算）
  if (/\[\[[^\]\[]*\]\]/.test(g.raw)) add(g.file, '语法残留', '存在未转换的 [[...]] 双链', '检查链接目标是否在索引中');
  if (/>\s*\[!/.test(g.raw)) add(g.file, '语法残留', '存在未转换的 > [!callout]', '转为 ::: 容器');
  if (g.raw.includes('](mio/')) add(g.file, '路径', '存在未重写的 mio/ 相对路径', '应为 /mio/');
  // ::: 配对
  const opens = (g.raw.match(/^::: /gm) || []).length;
  const closes = (g.raw.match(/^:::\s*$/gm) || []).length;
  if (opens !== closes) add(g.file, '格式', `::: 容器不配对 (${opens} 开 / ${closes} 合)`, '补齐闭合标记');
  // 组件 JSON 合法性
  for (const comp of ['AbilityList', 'StatGrid']) {
    const mm = g.raw.match(new RegExp(`<${comp} :\\w+='([^']*)'`));
    if (mm) {
      try { JSON.parse(mm[1].replaceAll('&#39;', "'")); } catch { add(g.file, '组件', `${comp} props JSON 解析失败`, '修正 JSON'); }
    }
  }
  // 图片存在性
  const imgPaths = [
    ...g.raw.matchAll(/\]\((\/mio\/(?:[^()\s]|\([^)]*\))+)\)/g),
    ...g.raw.matchAll(/src="(\/mio\/[^"]+)"/g),
  ].map((x) => x[1]);
  for (const p of imgPaths) {
    if (!fs.existsSync(path.join(PUB, decodeURIComponent(p.slice(1))))) add(g.file, '资源缺失', `图片不存在: ${p}`, '核对素材文件名');
  }
  // 图标路径（abilities JSON 内）
  const ab = g.raw.match(/<AbilityList :abilities='([^']*)'/);
  if (ab) {
    try {
      const arr = JSON.parse(ab[1].replaceAll('&#39;', "'"));
      for (const a of arr) {
        if (a.icon && !fs.existsSync(path.join(PUB, a.icon.slice(1)))) add(g.file, '资源缺失', `技能图标不存在: ${a.icon}`, '核对 mio/技能 路径');
      }
    } catch { /* 已在上面报 */ }
  }
  // 与源数据核对（白名单覆盖页为整页手工语义，跳过源数据交叉比对；
  // 上方结构性守护——frontmatter/语法残留/图片存在性——照常生效）
  if (whitelistSet.has(g.file)) continue;
  const sc = srcByName.get(g.fm.name);
  if (!sc) { add(g.file, '对照失败', '源数据中找不到同名角色节', '检查是否重名/被 5K 单角色列表吞并'); continue; }
  // 5K 模式页面按显示规则隐藏正文内容（保留档案头 + 维护提示），跳过内容核对
  if (g.fm.group === '5K模式') continue;
  const srcSkill = sc.lines.some((l) => {
    const t = l.trim();
    // 技能表头形态：以「图例」或「图标」开头，或「类型|图例|技能|...」变体
    // （如全球超自然联盟特工的分甲型表、Ruprecht 的图标表）
    return (
      t.startsWith('|') &&
      (t.includes('图例') || t.includes('| 图标 ')) &&
      t.includes('技能') &&
      !t.includes('升级项')
    );
  });
  const genAb = g.raw.includes('<AbilityList');
  if (srcSkill !== genAb) add(g.file, '内容偏差', `技能节不符（源含技能表=${srcSkill}，生成含技能组件=${genAb}）`, '重新解析该节');
  const srcStats = sc.lines.some((l) => l.trim().startsWith('| 属性'));
  const genStats = g.raw.includes('<StatGrid');
  if (srcStats && !genStats) add(g.file, '内容偏差', '源数据有属性表但页面缺属性节', '重新解析该节');
  const srcDesc = sc.lines.some((l) => /^\*\*描述/.test(l));
  if (srcDesc && !/## 描述/.test(g.raw)) add(g.file, '内容偏差', '源数据有描述但页面缺描述节', '重新解析该节');
  // 装备分组标签守护：源数据中的独立加粗标签（换装前装备等）必须随表格进入物品栏，
  // 不得混入描述 / 基础玩法正文，也不得丢失
  const srcLabels = sc.lines.filter((l) => /^\*\*[^*：:]+\*\*$/.test(l.trim())).length;
  const genLabels = (g.raw.match(/^\*\*[^*\n：:]+\*\*$/gm) || []).length;
  if (srcLabels !== genLabels) add(g.file, '内容偏差', `装备分组标签数量不符（源 ${srcLabels} 处 / 生成 ${genLabels} 处）`, '重新运行 parse-wiki.mjs');
}

// ---------------- 2. 覆盖率：源角色 vs 生成页 ----------------

const genNames = new Set(genChars.map((g) => g.fm.name).filter(Boolean));
for (const sc of srcChars) {
  if (!genNames.has(sc.name)) add(`characters/(${sc.faction})`, '遗漏', `源数据角色「${sc.name}」没有生成页面`, '检查重名覆盖或解析丢失');
}
// 重复名
const nameCount = new Map();
for (const sc of srcChars) nameCount.set(sc.name, (nameCount.get(sc.name) || 0) + 1);
for (const [n, c] of nameCount) if (c > 1) add('characters/', '重名', `角色名「${n}」在源数据出现 ${c} 次`, '生成时已加 -1 后缀，需人工确认');

// ---------------- 2.5 白名单整页覆盖校验 ----------------
// 覆盖页注册表（config/whitelist.mjs）与 src/overrides/pages/ 实际文件互为印证：
// 登记必须有源文件、源文件必须登记、产出必须存在，禁止暗改产物
{
  for (const rel of WHITELIST_PAGES) {
    const loc = `覆盖页/${rel}`;
    if (PROTECTED_PAGES.includes(rel)) add(loc, '白名单', '登记了禁覆盖名单内的页面（落地页与统计守护依赖脚本生成）', '从 whitelist.mjs 移除该条目');
    if (!fs.existsSync(path.join(ROOT, 'src/overrides/pages', rel)))
      add(loc, '白名单', '已登记但 src/overrides/pages/ 下缺少源文件', '补齐源文件或移除登记');
    const genF = path.join(DOCS, rel);
    if (!fs.existsSync(genF)) {
      add(loc, '遗漏', '白名单页未出现在生成产物中（路径不一致或 parse-wiki 未拷贝）', '核对路径后重新运行 parse-wiki.mjs');
      continue;
    }
    // 覆盖角色页必须有 name frontmatter（gen-sidebar 依赖其纳入侧边栏）
    if ((rel.startsWith('characters/') || rel.startsWith('5k/')) && !rel.endsWith('index.md')) {
      const raw = fs.readFileSync(genF, 'utf8');
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!m || !/^name:/m.test(m[1])) add(loc, 'frontmatter', '覆盖角色页缺少 name 字段（gen-sidebar 需要其进侧边栏）', '补齐 frontmatter');
    }
  }
  // src/overrides/pages/ 下存在但未登记的文件：parse-wiki 会照常拷贝并提醒，audit 直接拦截
  const walkOv = (dir, rel = '') => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${f.name}` : f.name;
      if (f.isDirectory()) walkOv(path.join(dir, f.name), r);
      else if (f.name.endsWith('.md') && !WHITELIST_PAGES.includes(r.replaceAll('\\', '/')))
        add(`覆盖页/${r.replaceAll('\\', '/')}`, '白名单', '手工覆盖页未在 whitelist.mjs 登记（特例必须显式注册）', '在 config/whitelist.mjs 登记或移除该文件');
    }
  };
  walkOv(path.join(ROOT, 'src/overrides/pages'));
}

// ---------------- 3. 阵营页校验 ----------------

// 阵营页两个根目录：主板块 docs/factions/ + 5K模式独立板块 docs/5k/（站务指定：入口「5K」）
const factionRoots = [
  { name: 'factions', root: path.join(DOCS, 'factions') },
  { name: '5k', root: path.join(DOCS, '5k') },
];
const factionFiles = [];
for (const { name: rootName, root } of factionRoots) {
  for (const f of fs.readdirSync(root)) {
    // 仅收集顶层 .md 阵营页（5k 根目录下的子目录为角色页目录，不在阵营页之列）
    if (f.endsWith('.md') && f !== 'index.md' && fs.statSync(path.join(root, f)).isFile()) {
      factionFiles.push({ rel: `${rootName}/${f}`, rootName, root });
    }
  }
}
for (const { rel, rootName, root } of factionFiles) {
  const raw = fs.readFileSync(path.join(root, rel.split('/').pop()), 'utf8');
  if (/\[\[[^\]\[]*\]\]/.test(raw)) add(rel, '语法残留', '存在未转换的 [[...]]', '检查链接解析');
  if (/>\s*\[!/.test(raw)) add(rel, '语法残留', '存在未转换 callout', '转 ::: 容器');
  // 角色列表链接有效性（命名空间感知：/characters/ 与 /5k/ 各自校验）
  const links = [...raw.matchAll(/\]\(\/(characters|5k)\/([^/)]+)\/([^/)]+)\)/g)];
  for (const [, ns, d, n] of links) {
    const p = path.join(DOCS, ns, decodeURIComponent(d), decodeURIComponent(n) + '.md');
    if (!fs.existsSync(p)) add(rel, '死链', `角色链接无效: /${ns}/${decodeURIComponent(d)}/${decodeURIComponent(n)}`, '修正目标或补页面');
  }
}

// ---------------- 3.5 阵营关系 #标签 引用守护 ----------------
{
  // ① 扫两个源文档的关系表行收集标签（值记录是否出现于主文档）
  const srcFiles = [
    'RXSEND MIO服 全角色文档WIKI（MarkDown草版）.md',
    'RXSEND MIO服 全角色文档WIKI 5K模式（MarkDown草版）.md',
  ];
  const srcTags = new Map(); // tag → 出现于主文档
  for (const file of srcFiles) {
    const isMain = file === srcFiles[0];
    for (const line of read(file).split(/\r?\n/)) {
      if (!/^\| (?:敌对派系|中立派系|友好派系) \|/.test(line)) continue;
      const cell = line.split('|')[2] ?? '';
      for (const m of cell.matchAll(factionTagPattern())) {
        srcTags.set(m[0], (srcTags.get(m[0]) ?? false) || isMain);
      }
    }
  }
  for (const tag of srcTags.keys()) {
    if (!FACTION_TAG_LINKS[tag] && !FACTION_TAG_NO_LINK.includes(tag)) {
      add('源文档/阵营关系', '未收录标签', `标签 ${tag} 未配置引用映射`, '补充 faction-tags.mjs 映射');
    }
  }
  // ② 有效阵营 URL 集合（顶层阵营页文件名 = sanitize 后的 label，URL 编码规则与 parse-wiki 一致）
  const validFactionUrls = new Set(
    factionFiles.map(({ rootName, rel }) => `/${rootName}/${encodeURIComponent(rel.split('/').pop().slice(0, -3))}`)
  );
  // ③④ 生成页「## 阵营关系」小节内的标签链接校验 + 转换遗漏统计
  const genTagLinks = new Map(); // tag → 生成链接次数
  for (const { rel, rootName, root } of factionFiles) {
    const raw = fs.readFileSync(path.join(root, rel.split('/').pop()), 'utf8');
    // 提取「## 阵营关系」小节正文（至下一个二级标题或文末）
    const start = raw.indexOf('## 阵营关系');
    if (start === -1) continue;
    let end = raw.indexOf('\n## ', start + 5);
    if (end === -1) end = raw.length;
    const secBody = raw.slice(start + '## 阵营关系'.length, end);
    for (const m of secBody.matchAll(/\[<span class="faction-tag">(#[^\]]+)<\/span>\]\(([^)\s]+)\)/g)) {
      const [, tag, url] = m;
      if (!FACTION_TAG_LINKS[tag] || FACTION_TAG_NO_LINK.includes(tag)) {
        add(rel, '非法标签链接', `阵营关系小节出现未授权的标签链接: ${tag}`, '核对 faction-tags.mjs 映射与免链接清单');
        continue;
      }
      if (!validFactionUrls.has(url)) {
        add(rel, '死链', `阵营关系标签链接无效: ${tag} → ${decodeURIComponent(url)}`, '核对映射目标阵营是否收录');
        continue;
      }
      genTagLinks.set(tag, (genTagLinks.get(tag) || 0) + 1);
    }
  }
  // ④ 主文档出现过的标签必须全部生成过链接（5K 模式阵营页为维护占位、不渲染关系表，故仅按主文档要求）
  for (const [tag, inMain] of srcTags) {
    if (inMain && FACTION_TAG_LINKS[tag] && !genTagLinks.has(tag)) {
      add('factions/', '转换遗漏', `标签 ${tag} 在源数据出现但未生成任何链接（映射目标可能不在 factionIndex 中）`, `核对 FACTION_TAG_LINKS['${tag}'] 的目标阵营 label`);
    }
  }
}

// ---------------- 4. 事件 / 物品页校验 ----------------

const evSrc = read('RXSEND MIO服 全事件文档WIKI（MarkDown草版）.md');
// 源事件提取（B4 加固）：分类名不再要求「（N）」计数注记后缀，未注记的分类同样纳入守护；
// 各分类行数按 parse-wiki 同规则实测统计，「（N）」注记仅作源数据一致性交叉核对
const srcEvRows = new Map(); // 分类名 → 源数据实测表格行数（含表头行）
const srcEvAnno = new Map(); // 分类名 → 标题注记的事件数（有「（N）」后缀时）
const srcEvOrder = [];       // 分类出现顺序
{
  let cur = null;
  for (const line of evSrc.split(/\r?\n/)) {
    const m = line.match(/^## (?!#)(.+)/);
    if (m) {
      const raw = m[1].trim();
      cur = raw.replace(/（\d+）$/, '');
      const anno = raw.match(/（(\d+)）$/);
      if (anno) srcEvAnno.set(cur, Number(anno[1]));
      if (!srcEvRows.has(cur)) { srcEvRows.set(cur, 0); srcEvOrder.push(cur); }
      continue;
    }
    if (cur && line.trim().startsWith('|') && !/^\s*\|[\s-|]+\|\s*$/.test(line))
      srcEvRows.set(cur, srcEvRows.get(cur) + 1);
  }
}
// 源实测数据行数（扣除表头；仅表头时 parse-wiki 不渲染表格，数据行为 0）
const srcEventData = (cat) => Math.max(0, (srcEvRows.get(cat) ?? 0) - 1);
// 首页统计守护（5.6）使用的事件总数同样改为实测值，不再依赖注记求和
const eventRowsTotal = srcEvOrder.reduce((n, c) => n + srcEventData(c), 0);
for (const cat of srcEvOrder) {
  const gen = path.join(DOCS, 'events', sanitize(cat) + '.md');
  if (!fs.existsSync(gen)) { add(`events/${cat}`, '遗漏', '事件分类页缺失', '重新生成'); continue; }
  const raw = fs.readFileSync(gen, 'utf8');
  const rows = (raw.match(/^\| \*\*/gm) || []).length;
  const srcData = srcEventData(cat);
  if (rows !== srcData) add(`events/${sanitize(cat)}`, '数量偏差', `源数据实测 ${srcData} 个事件，页面表格 ${rows} 行`, '核对解析是否丢行');
  const anno = srcEvAnno.get(cat);
  if (anno !== undefined && anno !== srcData)
    add(`events/${sanitize(cat)}`, '注记偏差', `标题注记 ${anno} 个事件，源数据实测 ${srcData} 行`, '核对源文档计数注记');
  if (/\[\[[^\]\[]*\]\]/.test(raw)) add(`events/${sanitize(cat)}`, '语法残留', '存在未转换双链', '检查链接解析');
}

const itSrc = read('RXSEND MIO服 全物品文档WIKI（MarkDown草版）.md');
const srcItems = [...itSrc.matchAll(/^### (?!#)(.+)/gm)].map((m) => m[1].trim());
for (const name of srcItems) {
  const d = [...fs.readdirSync(path.join(DOCS, 'items'))].find((x) => fs.existsSync(path.join(DOCS, 'items', x, sanitize(name) + '.md')));
  if (!d) add('items/', '遗漏', `源物品「${name}」没有生成页面`, '检查重名/解析丢失');
}
// 宽松索引冲突守护（B3）：parse-wiki 的宽松回退索引以「去空格+小写」为键、first-wins，
// 与 #### 子条目共用（### 主条目与 #### 子条目均入索引）。两个去空格忽略大小写后
// 同名的真实物品，后者的宽松跳转会落到前者——当前数据未命中则静默通过
{
  const srcItemNames = [...itSrc.matchAll(/^#{3,4} (?!#)(.+)/gm)].map((m) => m[1].trim());
  const loose = new Map(); // 宽松键 → 首个物品名
  for (const name of srcItemNames) {
    const key = name.replaceAll(' ', '').toLowerCase();
    if (loose.has(key) && loose.get(key) !== name)
      add('items/', '重名', `物品「${loose.get(key)}」与「${name}」去空格忽略大小写后同名，宽松回退链接将统一指向前者`, '人工确认是否刻意同名');
    else if (!loose.has(key)) loose.set(key, name);
  }
}
const itemFiles = [];
for (const d of fs.readdirSync(path.join(DOCS, 'items'))) {
  const p = path.join(DOCS, 'items', d);
  if (!fs.statSync(p).isDirectory()) continue;
  for (const f of fs.readdirSync(p)) itemFiles.push(`items/${d}/${f}`);
}
for (const rel of itemFiles) {
  const raw = fs.readFileSync(path.join(DOCS, rel), 'utf8');
  for (const mm of [...raw.matchAll(/\]\((\/mio\/(?:[^()\s]|\([^)]*\))+)\)/g), ...raw.matchAll(/src="(\/mio\/[^"]+)"/g)]) {
    if (!fs.existsSync(path.join(PUB, decodeURIComponent(mm[1].slice(1))))) add(rel, '资源缺失', `图片不存在: ${mm[1]}`, '核对素材');
  }
  const links = [...raw.matchAll(/\]\(\/(characters|5k)\/([^/)]+)\/([^/)]+)\)/g)];
  for (const [, ns, d, n] of links) {
    const p = path.join(DOCS, ns, decodeURIComponent(d), decodeURIComponent(n) + '.md');
    if (!fs.existsSync(p)) add(rel, '死链', `携带角色链接无效: ${decodeURIComponent(n)}`, '修正目标');
  }
}

// ---------------- 5. 全站图片引用校验（含大小写） ----------------
// Windows 文件系统大小写不敏感，existsSync 查不出大小写错误；
// 但 VitePress dev 的模块解析与 GitHub Pages 的文件服务均区分大小写：
// 错误大小写会导致 dev 下整页 404（import 失败）或生产环境图片 404。
{
  const mioIndex = new Map(); // 小写相对路径 → 实际相对路径
  (function indexMio(dir, rel = '') {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${f.name}` : f.name;
      if (f.isDirectory()) indexMio(path.join(dir, f.name), r);
      else mioIndex.set(r.toLowerCase().replaceAll('\\', '/'), r.replaceAll('\\', '/'));
    }
  })(path.join(PUB, 'mio'));
  const mdFiles = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.md')) mdFiles.push(p);
    }
  };
  for (const d of ['characters', '5k', 'items', 'events', 'factions', 'meta', 'guides']) walk(path.join(DOCS, d));
  for (const f of mdFiles) {
    const raw = fs.readFileSync(f, 'utf8');
    const loc = path.relative(ROOT, f).replaceAll('\\', '/');
    // 行尾守护：生成产物统一 LF，CRLF 多为手工编辑引入，会导致部分校验正则失效
    if (raw.includes('\r')) add(loc, '行尾符', '文件包含 CRLF 行尾（应为 LF）', '重新运行 parse-wiki.mjs 统一为 LF');
    for (const mm of raw.matchAll(/\]\((\/mio\/(?:[^()\s]|\([^)]*\))+)\)|src="(\/mio\/[^"]+)"/g)) {
      const ref = mm[1] ?? mm[2];
      const rel = decodeURIComponent(ref.slice('/mio/'.length)).replaceAll('\\', '/');
      const actual = mioIndex.get(rel.toLowerCase());
      if (!actual) add(loc, '资源缺失', `图片不存在: ${ref}`, '核对素材文件名');
      else if (actual !== rel) add(loc, '大小写错误', `图片引用 ${ref} 实际文件为 ${actual}`, '重新运行 parse-wiki.mjs 自动校正');
    }
  }
}

// ---------------- 5.5 / 5.7 共用：全站 Markdown 文件清单 ----------------
const mdAll = [];
const walkMd = (d) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walkMd(p);
    else if (f.name.endsWith('.md')) mdAll.push(p);
  }
};
for (const d of ['characters', '5k', 'items', 'events', 'factions', 'meta', 'guides']) walkMd(path.join(DOCS, d));

// ---------------- 5.4 img 宽高属性与尺寸清单守护 ----------------
// 生成页的 <img> 必须携带真实 width/height 属性（浏览器据此预留布局空间，消除懒加载抖动）；
// Vue 组件引用的尺寸清单 image-sizes.json 必须与 docs/public/mio 实际文件逐项一致。
{
  const genDirs = new Set(['characters', '5k', 'items', 'events', 'factions']);
  const whitelistRel = new Set(WHITELIST_PAGES); // docs 相对路径，整页手工语义不强制宽高
  for (const f of mdAll) {
    const rel = path.relative(DOCS, f).replaceAll('\\', '/');
    if (!genDirs.has(rel.split('/')[0]) || whitelistRel.has(rel)) continue;
    const raw = fs.readFileSync(f, 'utf8');
    for (const m of raw.matchAll(/<img\b[^>]*>/g)) {
      if (!/\swidth="/.test(m[0]) || !/\sheight="/.test(m[0])) {
        add(rel, '宽高缺失', `img 标签缺少 width/height 属性（防布局抖动）: ${m[0].slice(0, 100)}`, '重新运行 parse-wiki.mjs（尺寸由脚本注入）');
        break;
      }
    }
  }
  // 尺寸清单一致性：与实际文件重新比对（键集合 + 每项宽高）
  const MANIFEST_DIRS = new Set(['阵营图标', '人物模型', '技能', '5K技能']);
  const expected = {};
  (function walkMio(dir, rel = '') {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${f.name}` : f.name;
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walkMio(p, r);
      else if (f.name.toLowerCase().endsWith('.webp') && MANIFEST_DIRS.has(r.split('/')[0])) {
        const dim = webpSize(fs.readFileSync(p));
        if (dim) expected[`/mio/${r}`] = dim;
      }
    }
  })(path.join(PUB, 'mio'));
  const manifestPath = path.join(DOCS, '.vitepress/generated/image-sizes.json');
  const actual = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const drift = Object.keys(expected).length !== Object.keys(actual).length
    || Object.keys(expected).some((k) => JSON.stringify(expected[k]) !== JSON.stringify(actual[k]));
  if (drift) add('docs/.vitepress/generated/image-sizes.json', '清单漂移', '图片尺寸清单与实际文件不一致（缺失/多余/尺寸变化）', '重新运行 parse-wiki.mjs 重新生成清单');
}

// ---------------- 5.5 物品锚点链接校验 ----------------
// 所有 /items/ 跳转必须是「物品一览页锚点」格式（/items/#锚点），
// 锚点集合直接取自物品一览页渲染的 ### / #### 标题，杜绝手改链接与脚本逻辑漂移
{
  const slugSet = new Set();
  const seenSlugs = new Map(); // slug → 出现次数（重复标题会让锚点错位）
  const indexRaw = fs.readFileSync(path.join(DOCS, 'items', 'index.md'), 'utf8');
  for (const m of indexRaw.matchAll(/^####? (.+)$/gm)) {
    const slug = slugify(m[1].trim());
    slugSet.add(slug);
    seenSlugs.set(slug, (seenSlugs.get(slug) ?? 0) + 1);
  }
  for (const [slug, n] of seenSlugs) {
    if (n > 1) add('items/index.md', '重名', `物品标题锚点 #${slug} 出现 ${n} 次，跳转会落在第一个条目`, '人工确认是否刻意同名，必要时合并条目');
  }
  for (const f of mdAll) {
    const raw = fs.readFileSync(f, 'utf8');
    const loc = path.relative(ROOT, f).replaceAll('\\', '/');
    for (const mm of raw.matchAll(/\]\((\/items\/[^)]*)\)/g)) {
      const href = mm[1];
      // 允许指向一览页本身（/items/）；其余必须带锚点
      if (href === '/items/') continue;
      if (!href.startsWith('/items/#')) { add(loc, '链接格式', `物品链接应为一览页锚点格式: ${href}`, '重新运行 parse-wiki.mjs 统一为 /items/#锚点'); continue; }
      const anchor = decodeURIComponent(href.slice('/items/#'.length));
      if (!slugSet.has(anchor) && !anchor.startsWith('_')) {
        add(loc, '锚点错位', `物品锚点 /items/#${anchor} 无法命中任何物品标题`, '核对物品名或 slugify 结果');
      }
    }
  }
}

// ---------------- 5.7 事件锚点链接校验（D7） ----------------
// 阵营页「事件档案」引用指向事件档案库内锚点（/events/#evt-<slug>），
// 锚点全集取自 events/index.md 渲染的 evt- span（与 parse-wiki eventIndex 同源），
// eventIndex 变动导致的死锚不再漏检；允许指向档案库本身（/events/）
{
  const evtSlugs = new Set();
  const evIndexRaw = fs.readFileSync(path.join(DOCS, 'events', 'index.md'), 'utf8');
  for (const m of evIndexRaw.matchAll(/<span id="(evt-[^"]+)"><\/span>/g)) evtSlugs.add(m[1]);
  for (const f of mdAll) {
    const raw = fs.readFileSync(f, 'utf8');
    const loc = path.relative(ROOT, f).replaceAll('\\', '/');
    for (const mm of raw.matchAll(/\]\((\/events\/#[^)]*)\)/g)) {
      const slug = decodeURIComponent(mm[1].slice('/events/#'.length));
      if (!evtSlugs.has(slug))
        add(loc, '锚点错位', `事件锚点 ${mm[1]} 无法命中事件档案库`, '核对事件名或 eventIndex');
    }
  }
}

// ---------------- 5.6 首页统计数字守护 ----------------
// 统计数字禁止硬编码过期：页面数字必须与生成产物实测一致
{
  const home = fs.readFileSync(path.join(DOCS, 'index.md'), 'utf8');
  // 5K模式独立板块：角色页在 docs/5k/<阵营>/ 子目录，阵营页为 docs/5k/ 顶层 .md（排除落地页）
  const fivekEntries = fs.readdirSync(path.join(DOCS, '5k'), { withFileTypes: true });
  const fivekCharCount = fivekEntries
    .filter((e) => e.isDirectory())
    .reduce((n, e) => n + fs.readdirSync(path.join(DOCS, '5k', e.name)).filter((f) => f.endsWith('.md')).length, 0);
  const fivekFactionCount = fivekEntries
    .filter((e) => e.isFile() && e.name.endsWith('.md') && e.name !== 'index.md').length;
  const actual = {
    名角色: mdPageCount(path.join(DOCS, 'characters')) + fivekCharCount,
    个阵营: fs.readdirSync(path.join(DOCS, 'factions')).filter((f) => f.endsWith('.md') && f !== 'index.md').length + fivekFactionCount,
    个事件: eventRowsTotal,
    件物品: itemPageCount(path.join(DOCS, 'items')),
    个类别: fs.readdirSync(path.join(DOCS, 'items'), { withFileTypes: true }).filter((d) => d.isDirectory()).length,
  };
  const shown = {};
  for (const m of home.matchAll(/(\d+)\s*(名角色|个阵营|个事件|件物品|个类别)/g)) shown[m[2]] = Number(m[1]);
  for (const [k, v] of Object.entries(actual)) {
    if (shown[k] !== undefined && shown[k] !== v) add('index.md(首页)', '统计过期', `页面写「${shown[k]} ${k}」，实测 ${v}`, '同步首页数字或改为脚本注入');
  }
}

function mdPageCount(dir) {
  let n = 0;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) n += mdPageCount(p);
    else if (f.name.endsWith('.md') && f.name !== 'index.md') n++;
  }
  return n;
}
function itemPageCount(dir) {
  let n = 0;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    n += fs.readdirSync(path.join(dir, d.name)).filter((f) => f.endsWith('.md')).length;
  }
  return n;
}

// 【2026-11-29 清理】旧版 HTML 覆盖对照（第6节）已移除：迁移早已完成，该检查为纯信息性输出
// （不计入 issues、不影响退出码），旧版单文件 HTML 已从仓库与部署产物中排除。如需对照，
// 本地归档的旧版文件与 scripts/archive/diff-legacy.mjs 仍可使用。

// ---------------- 输出 ----------------

console.log(`\n生成统计: 角色 ${genChars.length} 页 / 阵营 ${factionFiles.length} 页 / 事件 ${fs.readdirSync(path.join(DOCS, 'events')).length} 文件 / 物品 ${itemFiles.length} 页`);
console.log(`发现问题: ${issues.length} 项\n`);
const byType = {};
for (const it of issues) byType[it.type] = (byType[it.type] || 0) + 1;
for (const [t, n] of Object.entries(byType)) console.log(`  [${t}] ${n}`);
console.log('');
for (const it of issues) console.log(`▸ ${it.loc}\n  类型: ${it.type}\n  问题: ${it.detail}\n  建议: ${it.fix}\n`);
// 类型级修复指引（与逐条 fix 互补）：仅打印实际出现的问题类型
if (issues.length) {
  console.log('修复指引（按问题类型）：');
  for (const [t, hint] of Object.entries(HINTS)) if (byType[t]) console.log(`  [${t}] ${hint}\n`);
}

// CI 守护（A3）：发现问题时以非零退出码结束，GitHub Actions 可据此拦截坏产物
if (issues.length) process.exitCode = 1;
