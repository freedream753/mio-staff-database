/**
 * 扫描 docs/characters 与 factions.json，生成三级侧边栏：
 *   大类(开局阵营/基金会常规支援/…) → 阵营 → [阵营总览 + 角色页]
 * 外加 事件 / 物品 分组。由 docs/.vitepress/config.mts 调用。
 * scope: 'characters' | '5k' | 'events' | 'items' | undefined(全量)
 *   按板块过滤，使各板块页面只挂载自己的导航分组。
 * 5K模式独立板块（站务指定：入口「5K」）：阵营页与角色页位于 docs/5k/。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHAR_DIR = path.join(ROOT, 'docs/characters');
const FIVEK_DIR = path.join(ROOT, 'docs/5k');
const ITEMS_DIR = path.join(ROOT, 'docs/items');
const FACTIONS_JSON = path.join(ROOT, 'docs/.vitepress/factions.json');

function parseName(mdPath) {
  const head = fs.readFileSync(mdPath, 'utf8').slice(0, 300);
  const m = head.match(/^name:\s*"(.+?)"\s*$/m);
  if (!m) return path.basename(mdPath, '.md');
  // 还原 YAML 双引号标量的转义序列（\" → " 等），避免侧边栏显示反斜杠
  return m[1].replace(/\\(["\\])/g, '$1');
}

import { slugify } from './slugify.mjs';

const enc = (s) => encodeURIComponent(s);
/* 物品详情页文件名规则（与 parse-wiki renderItem 写盘一致）：
   剥离非法字符与空白、去前导点（如「.38左轮手枪」→「38左轮手枪.md」） */
const sanitizeFileName = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '').replace(/^[.]+/, '');

/* 解析档案库一览页的标题结构：## 分类 → ### 条目 → #### 子条目，
   用于把原「本页目录」的子项整合进左侧导航栏；
   物品与武器（站务指定：武器板块独立）共用同构的一览页结构 */
function parseArchiveIndex(mdPath) {
  const lines = fs.readFileSync(mdPath, 'utf8').split(/\r?\n/);
  const cats = [];
  let curCat = null;
  let curItem = null;
  for (const line of lines) {
    let m;
    if ((m = line.match(/^## (.+)$/))) {
      curCat = { text: m[1].trim(), children: [] };
      cats.push(curCat);
      curItem = null;
    } else if ((m = line.match(/^### (.+)$/))) {
      if (!curCat) continue;
      curItem = { text: m[1].trim(), children: [] };
      curCat.children.push(curItem);
    } else if ((m = line.match(/^#### (.+)$/))) {
      if (curItem) curItem.children.push({ text: m[1].trim() });
    }
  }
  return cats;
}
const parseItemsIndex = () => parseArchiveIndex(path.join(ROOT, 'docs/items/index.md'));
const parseWeaponsIndex = () => parseArchiveIndex(path.join(ROOT, 'docs/weapons/archive.md'));

function factionGroup(entry, subEntries = [], autoExpand = false) {
  // 5K模式板块的角色页与阵营总览均在 /5k/ 命名空间，其余在 /characters/ 与 /factions/
  const isFiveK = entry.group === '5K模式';
  const charBase = isFiveK ? '/5k' : '/characters';
  const facBase = isFiveK ? '/5k' : '/factions';
  const dir = path.join(isFiveK ? FIVEK_DIR : CHAR_DIR, entry.dir);
  const hasDir = fs.existsSync(dir);
  const files = hasDir ? fs.readdirSync(dir).filter((n) => n.endsWith('.md')) : [];
  // 角色行顺序严格遵循阵营总览页角色表的行序（站务指定）：
  // 解析总览页中指向本阵营角色页的链接顺序作为排序依据，
  // 未在总览页出现的角色文件保持文件名字典序追加在后（稳定排序）
  const facDir = path.join(isFiveK ? FIVEK_DIR : path.join(ROOT, 'docs/factions'));
  const orderIdx = new Map();
  try {
    const ovRaw = fs.readFileSync(path.join(facDir, `${entry.dir}.md`), 'utf8');
    const linkRe = new RegExp(`\\((${isFiveK ? '/5k' : '/characters'}/${enc(entry.dir)}/[^/)]+)\\)`, 'g');
    let i = 0;
    for (const m of ovRaw.matchAll(linkRe)) {
      const name = decodeURIComponent(m[1].slice(m[1].lastIndexOf('/') + 1));
      if (!orderIdx.has(name)) orderIdx.set(name, i++);
    }
  } catch { /* 总览页缺失时保持字典序 */ }
  const ordered = files.slice().sort((a, b) => {
    const ia = orderIdx.get(a.slice(0, -3)) ?? Number.MAX_SAFE_INTEGER;
    const ib = orderIdx.get(b.slice(0, -3)) ?? Number.MAX_SAFE_INTEGER;
    return ia - ib;
  });
  const overview = {
    text: '阵营总览',
    link: `${facBase}/${enc(entry.dir)}`,
    rel: 'faction-overview',
  };
  // 层级严格遵循原始元数据结构（站务指定）：
  //   事件板块 =「事件行(H2) → 具体阵营行(H3) → 具体角色页」；UIU特工小组 → 特种干员 同理。
  //   有直属角色页的阵营行 = 阵营总览 + 角色页（+ 子阵营行）；
  //   无直属角色页的容器行（事件页，仅事件档案链接）= 行本身链接事件页 + 子阵营行
  const items = [];
  if (files.length) items.push(overview, ...ordered.map((n) => ({
    text: parseName(path.join(dir, n)),
    link: `${charBase}/${enc(entry.dir)}/${enc(n.slice(0, -3))}`,
  })));
  // 子阵营行默认展开（站务指定）：父级点击展开后里面的子目录自动处于展开状态
  items.push(...subEntries.map((s) => factionGroup(s, [], true)));
  if (!items.length) return null;
  const row = { text: entry.label, collapsed: !autoExpand, items };
  // 容器行（无角色页）行本身链接到该页，保证事件档案链接可达
  if (!files.length) row.link = `${facBase}/${enc(entry.dir)}`;
  return row;
}

/* 复刻角色侧边栏逻辑（站务指定）：物品/武器条目直接链接真实详情页
   /items|/weapons/<类别>/<条目名>，与角色页同构——主题的激活判定（has-active
   强制展开分类）、选中高亮、路由互斥监听全部原生生效，无需锚点特判。
   #### 子条目为详情页内的四级标题，链接到父条目页 + 编码锚点
   （isActive 对带 hash 的链接比对 location.hash 编码形式，原文中文
   永远匹配不上，必须编码）；分类行仍链到档案库对应分类锚点 */
function itemsGroup(entry, itemsCats, base = '/items', indexPage = '/items/') {
  const cat = itemsCats.find((c) => c.text === entry.label);
  const page = (t) => `${base}/${enc(entry.dir)}/${enc(sanitizeFileName(t))}`;
  const children = (cat?.children ?? []).map((child) =>
    child.children.length
      ? {
          text: child.text,
          link: page(child.text),
          collapsed: true,
          items: child.children.map((sub) => ({
            text: sub.text,
            link: `${page(child.text)}#${encodeURIComponent(slugify(sub.text))}`,
          })),
        }
      : { text: child.text, link: page(child.text) }
  );
  return {
    text: entry.label,
    link: `${indexPage}#${encodeURIComponent(slugify(entry.dir))}`,
    collapsed: true,
    items: children,
  };
}

/* 顶部导航「角色」下拉：展示角色档案的大分类（5K模式为独立入口「5K」，不在此列），
   点击直达该分类下的第一个阵营总览页 */
export function buildFactionNav() {
  const manifest = JSON.parse(fs.readFileSync(FACTIONS_JSON, 'utf8'));
  const groups = new Map();
  for (const entry of manifest) {
    if (entry.type !== 'faction') continue;
    if (entry.group === '5K模式') continue; // 5K模式独立板块（站务指定：入口「5K」）
    const dir = path.join(CHAR_DIR, entry.dir);
    if (!fs.existsSync(dir)) continue;
    if (!groups.has(entry.group)) {
      groups.set(entry.group, { text: entry.group, link: `/factions/${enc(entry.dir)}` });
    }
  }
  return [...groups.values()];
}

export function buildSidebar(scope) {
  const manifest = JSON.parse(fs.readFileSync(FACTIONS_JSON, 'utf8'));
  const itemsCats = scope === 'items' || scope === 'weapons' || scope == null
    ? (scope === 'weapons' ? parseWeaponsIndex() : parseItemsIndex())
    : [];
  const groups = new Map();
  // 子阵营索引：按 parent（所属 H2 阵营/事件）分组，随父阵营行嵌套渲染
  const subsByParent = new Map();
  for (const entry of manifest) {
    if (entry.type === 'faction' && entry.parent) {
      if (!subsByParent.has(entry.parent)) subsByParent.set(entry.parent, []);
      subsByParent.get(entry.parent).push(entry);
    }
  }
  for (const entry of manifest) {
    if (entry.type === 'faction') {
      if (entry.parent) continue; // 子阵营随父阵营行渲染，不在大类下平铺
      // 5K模式独立板块（站务指定：入口「5K」）：characters 板块排除，仅 5k 板块收录
      if (scope === 'characters' && entry.group === '5K模式') continue;
      if (scope === '5k' && entry.group !== '5K模式') continue;
      /* 大分类（H1）不折叠：不设 collapsed 字段即渲染为固定展开的非折叠分组 */
      const g = groups.get(entry.group) ?? { text: entry.group === '5K模式' ? '5K' : entry.group, items: [] };
      const row = factionGroup(entry, subsByParent.get(entry.label) ?? []);
      if (row) g.items.push(row);
      groups.set(entry.group, g);
    } else if (entry.type === 'events') {
      // 事件/物品 H1 分组不设 collapsed：固定展开的静态分组，取消折叠（站务指定）
      const g = groups.get('事件') ?? { text: '事件', items: [] };
      g.items.push({ text: entry.label, link: `/events/#${entry.dir.toLowerCase()}` });
      groups.set('事件', g);
    } else if (entry.type === 'items') {
      const dir = path.join(ITEMS_DIR, entry.dir);
      if (!fs.existsSync(dir)) continue;
      const g = groups.get('物品') ?? { text: '物品', items: [] };
      g.items.push(itemsGroup(entry, itemsCats));
      groups.set('物品', g);
    } else if (entry.type === 'weapons') {
      // 武器板块侧边栏（站务指定：武器板块独立）：图鉴 + 档案库置顶，分类行链接武器档案库锚点
      const dir = path.join(ROOT, 'docs/weapons', entry.dir);
      if (!fs.existsSync(dir)) continue;
      const g = groups.get('武器') ?? { text: '武器', items: [] };
      if (!g.items.length) g.items.push(
        // 武器图鉴页为 public 直出的独立静态页（脱离 VitePress 框架，站务指定）
        { text: '武器图鉴', link: '/weapons.html' },
        { text: '武器档案库', link: '/weapons/archive' },
      );
      g.items.push(itemsGroup(entry, itemsCats, '/weapons', '/weapons/archive'));
      groups.set('武器', g);
    }
  }
  // 一览页放最前
  const ev = groups.get('事件');
  if (ev) ev.items.unshift({ text: '事件档案库', link: '/events/' });
  const it = groups.get('物品');
  if (it) it.items.unshift({ text: '物品档案库', link: '/items/' });
  const fk = groups.get('5K模式');
  if (fk) fk.items.unshift({ text: '5K模式档案', link: '/5k/' });
  const all = [...groups.values()];
  if (scope === 'characters') return all.filter((g) => g.text !== '事件' && g.text !== '物品' && g.text !== '武器');
  if (scope === '5k') return all.filter((g) => g.text === '5K');
  if (scope === 'events') return all.filter((g) => g.text === '事件');
  if (scope === 'items') return all.filter((g) => g.text === '物品');
  if (scope === 'weapons') return all.filter((g) => g.text === '武器');
  return all;
}
