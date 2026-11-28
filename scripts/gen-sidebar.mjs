/**
 * 扫描 docs/characters 与 factions.json，生成三级侧边栏：
 *   大类(开局阵营/基金会常规支援/…) → 阵营 → [阵营总览 + 角色页]
 * 外加 事件 / 物品 分组。由 docs/.vitepress/config.mts 调用。
 * scope: 'characters' | 'events' | 'items' | undefined(全量)
 *   按板块过滤，使各板块页面只挂载自己的导航分组。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHAR_DIR = path.join(ROOT, 'docs/characters');
const ITEMS_DIR = path.join(ROOT, 'docs/items');
const FACTIONS_JSON = path.join(ROOT, 'docs/.vitepress/factions.json');

function parseName(mdPath) {
  const head = fs.readFileSync(mdPath, 'utf8').slice(0, 300);
  const m = head.match(/^name:\s*"(.+?)"\s*$/m);
  if (!m) return path.basename(mdPath, '.md');
  // 还原 YAML 双引号标量的转义序列（\" → " 等），避免侧边栏显示反斜杠
  return m[1].replace(/\\(["\\])/g, '$1');
}

/* 解析角色页内的 #### 具体角色子条目（事件阵营页一页含多角色） */
function parseCharSubItems(mdPath) {
  const lines = fs.readFileSync(mdPath, 'utf8').split(/\r?\n/);
  const subs = [];
  for (const line of lines) {
    const m = line.match(/^#### (.+)$/);
    if (m) subs.push(m[1].trim());
  }
  return subs;
}

const enc = (s) => encodeURIComponent(s);

/* 与 VitePress 内置 slugify 保持一致（node_modules/vitepress/dist/node/chunk-D3CUZ4fa.js），
   保证侧边栏锚点与页面标题锚点完全对应 */
const rControl = /[\u0000-\u001f]/g;
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'"“”‘’<>,.?/]+/g;
const rCombining = /[\u0300-\u036F]/g;
const slugify = (str) =>
  str
    .normalize('NFKD')
    .replace(rCombining, '')
    .replace(rControl, '')
    .replace(rSpecial, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^(\d)/, '_$1')
    .toLowerCase();

/* 解析物品一览页的标题结构：## 分类 → ### 条目 → #### 子条目，
   用于把原「本页目录」的子项整合进左侧导航栏 */
function parseItemsIndex() {
  const INDEX = path.join(ROOT, 'docs/items/index.md');
  const lines = fs.readFileSync(INDEX, 'utf8').split(/\r?\n/);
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

function factionGroup(entry) {
  const dir = path.join(CHAR_DIR, entry.dir);
  const files = fs.readdirSync(dir).filter((n) => n.endsWith('.md'));
  const overview = {
    text: '阵营总览',
    link: `/factions/${enc(entry.dir)}`,
    rel: 'faction-overview',
  };
  // 事件板块三层结构：事件 → 具体阵营行 → 具体角色（页内 #### 子条目锚点）。
  // 页面无子条目（如事件特殊角色）时保持单层角色链接
  if (entry.dir.startsWith('事件')) {
    return {
      text: entry.label,
      collapsed: true,
      items: [
        overview,
        ...files.map((n) => {
          const name = parseName(path.join(dir, n));
          const link = `/characters/${enc(entry.dir)}/${enc(n.slice(0, -3))}`;
          const subs = parseCharSubItems(path.join(dir, n));
          if (!subs.length) return { text: name, link };
          return {
            text: name,
            collapsed: true,
            items: subs.map((s) => ({ text: s, link: `${link}#${slugify(s)}` })),
          };
        }),
      ],
    };
  }
  const items = [
    // rel 标记供 CSS 定位：侧边栏「阵营总览」固定红字标识
    overview,
    ...files.map((n) => ({
      text: parseName(path.join(dir, n)),
      link: `/characters/${enc(entry.dir)}/${enc(n.slice(0, -3))}`,
    })),
  ];
  /* 默认展开至 H2 阵营行：阵营分组默认折叠，仅当前浏览页所在阵营自动展开 */
  return { text: entry.label, collapsed: true, items };
}

function itemsGroup(entry, itemsCats) {
  // 分类挂载原「本页目录」中的子项（### 条目 / #### 子条目），锚点定位到 /items/ 页对应区块
  const cat = itemsCats.find((c) => c.text === entry.label);
  const children = (cat?.children ?? []).map((child) =>
    child.children.length
      ? {
          text: child.text,
          link: `/items/#${slugify(child.text)}`,
          collapsed: true,
          items: child.children.map((sub) => ({
            text: sub.text,
            link: `/items/#${slugify(sub.text)}`,
          })),
        }
      : { text: child.text, link: `/items/#${slugify(child.text)}` }
  );
  return {
    text: entry.label,
    link: `/items/#${slugify(entry.dir)}`,
    collapsed: false,
    items: children,
  };
}

/* 顶部导航「角色」下拉：展示角色档案的 6 个大分类，
   点击直达该分类下的第一个阵营总览页 */
export function buildFactionNav() {
  const manifest = JSON.parse(fs.readFileSync(FACTIONS_JSON, 'utf8'));
  const groups = new Map();
  for (const entry of manifest) {
    if (entry.type !== 'faction') continue;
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
  const itemsCats = scope === 'items' || scope == null ? parseItemsIndex() : [];
  const groups = new Map();
  for (const entry of manifest) {
    if (entry.type === 'faction') {
      const dir = path.join(CHAR_DIR, entry.dir);
      if (!fs.existsSync(dir)) continue;
      /* 6 个大分类（H1）不折叠：不设 collapsed 字段即渲染为固定展开的非折叠分组 */
      const g = groups.get(entry.group) ?? { text: entry.group, items: [] };
      g.items.push(factionGroup(entry));
      groups.set(entry.group, g);
    } else if (entry.type === 'events') {
      const g = groups.get('事件') ?? { text: '事件', collapsed: false, items: [] };
      g.items.push({ text: entry.label, link: `/events/#${entry.dir.toLowerCase()}` });
      groups.set('事件', g);
    } else if (entry.type === 'items') {
      const dir = path.join(ITEMS_DIR, entry.dir);
      if (!fs.existsSync(dir)) continue;
      const g = groups.get('物品') ?? { text: '物品', collapsed: false, items: [] };
      g.items.push(itemsGroup(entry, itemsCats));
      groups.set('物品', g);
    }
  }
  // 一览页放最前
  const ev = groups.get('事件');
  if (ev) ev.items.unshift({ text: '事件一览', link: '/events/' });
  const it = groups.get('物品');
  if (it) it.items.unshift({ text: '物品图鉴', link: '/items/' });
  const all = [...groups.values()];
  if (scope === 'characters') return all.filter((g) => g.text !== '事件' && g.text !== '物品');
  if (scope === 'events') return all.filter((g) => g.text === '事件');
  if (scope === 'items') return all.filter((g) => g.text === '物品');
  return all;
}
