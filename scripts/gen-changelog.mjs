// 首页更新日志生成器：从 git 提交历史提取内容更改记录
// 仅保留改动过 src/ 源数据目录的提交（报告错误、新增角色、数据修正等），
// 纯流水线/样式/配置类提交自动排除。输出 docs/.vitepress/generated/changelog.json，
// 供 docs/index.md 首页与 docs/meta/announcements.md 更新日志页渲染。
// 「涉及页面」链接：优先从提交 diff 变更行中匹配具体实体（角色/物品/事件/阵营），
// 指向对应档案页；无实体命中（如纯图片资源提交）时回退到板块落地页链接。
// CI（fetch-depth: 0）与本地构建均可运行。
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { slugify } from './slugify.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'docs', '.vitepress', 'generated', 'changelog.json')
const SRC_PREFIX = 'src/'
const MAX_ITEMS = 100 // 防御性上限：首页展示最新 5 条，更新日志页展示全部条目
const MAX_LINKS = 4 // 每条记录最多展示的「涉及页面」链接数

// 标签归类：专用标签（5K/角色/事件/物品）按提交涉及文件命中数取最多；
// 全部未命中才兜底归「资料」（mio/ 图片、等级、BUFF 等资源类改动）。
// 注意「资料」不能参与计数竞争：其正则（src/ 全路径）是其他专用正则的超集，
// 参与计数会导致新增角色提交永远被误标为「资料」
const TAG_RULES = [
  ['5K模式', /5K模式/],
  ['角色', /全角色文档/],
  ['事件', /全事件文档/],
  ['物品', /全物品文档/],
]

// 涉及页面兜底映射（diff 中无实体命中时使用）：源文件 → 站内板块落地页（按表内顺序去重）。
// 仅映射指向明确的资源目录；SKP 等指向不明的资源不给链接，避免误导跳转
const SECTION_LINKS = [
  ['5K模式档案', '/5k/', /5K模式|mio\/5K技能/],
  ['角色档案', '/characters/', /全角色文档|mio\/人物模型|mio\/技能|mio\/BUFF|mio\/等级/],
  ['事件档案', '/events/', /全事件文档/],
  ['物品档案库', '/items/', /全物品文档|mio\/武器|mio\/物品/],
  ['阵营档案', '/factions/', /mio\/阵营图标/],
]

function gitLines(args) {
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024, // log -p 全量 diff 输出可达数十 MB
  })
}

// 读取提交元数据：每条记录前以 \x1e 起始，按其切分保证提交正文换行不干扰解析
function readMeta() {
  const out = gitLines([
    'log', '--no-merges', '--date=short',
    '--pretty=format:%x1e%H%x1f%ad%x1f%s%x1f%b',
    '--', SRC_PREFIX,
  ])
  const metas = []
  for (const seg of out.split('\x1e')) {
    if (!seg.trim()) continue
    const [hash, date, subject, ...bodyRest] = seg.split('\x1f')
    if (!hash || !date) continue
    metas.push({
      hash: hash.trim(),
      date: date.trim(),
      subject: subject.trim(),
      body: bodyRest.join('\x1f').replace(/\r/g, '').trim(),
    })
  }
  return metas
}

// 读取各提交在 src/ 下改动的文件清单（仅含命中路径过滤的文件）
function readFilesByHash() {
  // core.quotePath=false：避免 git 把非 ASCII 文件名转成带引号的八进制转义导致路径过滤失效
  const out = gitLines([
    '-c', 'core.quotePath=false',
    'log', '--no-merges', '--name-only',
    '--pretty=format:%x1e%H',
    '--', SRC_PREFIX,
  ])
  const map = new Map()
  for (const seg of out.split('\x1e')) {
    if (!seg.trim()) continue
    const lines = seg.split('\n').map((l) => l.trim()).filter(Boolean)
    const hash = lines.find((l) => /^[0-9a-f]{40}$/.test(l))
    if (!hash) continue
    map.set(hash, lines.filter((l) => l.startsWith(SRC_PREFIX)))
  }
  return map
}

// 读取各提交的 diff 变更行（仅 +/- 行，--unified=0 不含上下文），供实体匹配用
function readDiffByHash() {
  const out = gitLines([
    '-c', 'core.quotePath=false',
    'log', '-p', '--unified=0', '--no-color',
    '--pretty=format:%x1e%H',
    '--', SRC_PREFIX,
  ])
  const map = new Map()
  for (const seg of out.split('\x1e')) {
    if (!seg.trim()) continue
    const nl = seg.indexOf('\n')
    const hash = seg.slice(0, nl).trim()
    if (!/^[0-9a-f]{40}$/.test(hash)) continue
    const changed = []
    const summaries = []
    for (const line of seg.slice(nl + 1).split('\n')) {
      // @@ hunk 头行尾摘要 = 变更点前最近一行内容，单独存放（兜底匹配用，见 entitiesOf）
      if (line.startsWith('@@')) {
        const summary = line.replace(/^@@[^@]*@@/, '').trim()
        if (summary) summaries.push(summary)
        continue
      }
      // 排除 diff 头（+++ / ---），保留真实增删行内容
      if ((line.startsWith('+') || line.startsWith('-')) && !line.startsWith('+++') && !line.startsWith('---')) {
        changed.push(line.slice(1))
      }
    }
    map.set(hash, { changed, summaries })
  }
  return map
}

function tagOf(files) {
  const joined = files.join('\n')
  let best = null
  let bestCount = 0
  for (const [tag, re] of TAG_RULES) {
    const n = (joined.match(new RegExp(re.source, 'g')) || []).length
    if (n > bestCount) {
      best = tag
      bestCount = n
    }
  }
  return best || '资料' // 专用标签全未命中：mio 资源类等改动
}

function sectionLinksOf(files) {
  const joined = files.join('\n')
  const links = []
  for (const [label, url, re] of SECTION_LINKS) {
    if (re.test(joined)) links.push({ label, url })
  }
  return links
}

// 实体索引：从已生成的 docs 产物构建「实体名 → 站内链接」，与站内路由格式逐字节一致
// （角色 /characters/<enc阵营>/<enc名>、阵营 /factions/<enc名>、物品 /items/#slug、事件 /events/#evt-slug）
function buildEntityIndex() {
  const enc = encodeURIComponent
  const index = []
  const walkChars = (rootDir, base) => {
    if (!existsSync(rootDir)) return
    for (const d of readdirSync(rootDir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue
      for (const f of readdirSync(join(rootDir, d.name), { withFileTypes: true })) {
        if (f.isFile() && f.name.endsWith('.md') && f.name !== 'index.md') {
          index.push({ name: f.name.slice(0, -3), url: `${base}/${enc(d.name)}/${enc(f.name.slice(0, -3))}` })
        }
      }
    }
  }
  walkChars(join(ROOT, 'docs', 'characters'), '/characters')
  walkChars(join(ROOT, 'docs', '5k'), '/5k')
  const factionsDir = join(ROOT, 'docs', 'factions')
  if (existsSync(factionsDir)) {
    for (const f of readdirSync(factionsDir)) {
      if (f.endsWith('.md') && f !== 'index.md') {
        index.push({ name: f.slice(0, -3), url: `/factions/${enc(f.slice(0, -3))}` })
      }
    }
  }
  // 物品锚点：与 audit 同源，取 items/index.md 渲染的 ###/#### 标题 → /items/#slug
  const itemsRaw = readFileSync(join(ROOT, 'docs', 'items', 'index.md'), 'utf8')
  for (const m of itemsRaw.matchAll(/^#{3,4} (.+?)\r?$/gm)) {
    const name = m[1].trim()
    if (name) index.push({ name, url: `/items/#${slugify(name)}` })
  }
  // 事件锚点：id 从 events/index.md 渲染产物原样提取，避免重算 slug 引入偏差
  const eventsRaw = readFileSync(join(ROOT, 'docs', 'events', 'index.md'), 'utf8')
  for (const m of eventsRaw.matchAll(/\*\*<span id="evt-([^"]+)"><\/span>([^*<]+?)\*\*/g)) {
    const name = m[2].trim()
    if (name) index.push({ name, url: `/events/#evt-${m[1]}` })
  }
  // 名字长度降序：长名优先命中（如「P99手枪」先于「手枪」类子串），展示更具体的实体
  return index.sort((a, b) => b.name.length - a.name.length)
}

// 实体匹配：按名字长度降序去重，上限 MAX_LINKS
function matchEntities(text, entities) {
  const picked = []
  const seen = new Set()
  for (const e of entities) {
    if (text.includes(e.name) && !seen.has(e.name)) {
      seen.add(e.name)
      picked.push({ label: e.name, url: e.url })
      if (picked.length >= MAX_LINKS) break
    }
  }
  return picked
}

// 从 diff 匹配实体：增删行优先（准确代表本次改动）；@@ 摘要行仅兜底
// （摘要 = 变更点前最近一行，可能混入相邻阵营块文本，误报风险高）
function entitiesOf(changedLines, summaries, entities) {
  const picked = matchEntities(changedLines.join('\n'), entities)
  if (picked.length) return picked
  return summaries.length ? matchEntities(summaries.join('\n'), entities) : []
}

function main() {
  let metas
  let filesByHash
  let diffByHash
  let entities
  try {
    metas = readMeta()
    filesByHash = readFilesByHash()
    diffByHash = readDiffByHash()
    entities = buildEntityIndex()
  } catch (err) {
    // git 不可用/历史缺失时保留现有数据，避免本地构建因临时环境问题中断
    if (existsSync(OUT)) {
      console.warn(`[gen-changelog] git 读取失败，保留现有数据：${err.message}`)
      return
    }
    throw err
  }

  const items = []
  for (const m of metas) {
    const files = filesByHash.get(m.hash) || []
    if (!files.length) continue // 理论不可达：-- 路径过滤已限定 src/
    const diffData = diffByHash.get(m.hash) || { changed: [], summaries: [] }
    // 具体页优先：diff 变更行命中的实体（角色/物品/事件/阵营）；无命中回退板块落地页
    const entityLinks = entitiesOf(diffData.changed, diffData.summaries, entities)
    const links = entityLinks.length ? entityLinks : sectionLinksOf(files)
    items.push({
      date: m.date,
      title: m.subject,
      tag: tagOf(files),
      detail: m.body || `本次更新涉及 ${files.length} 个源数据文件。`,
      links,
    })
    if (items.length >= MAX_ITEMS) break
  }

  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(items, null, 2) + '\n', 'utf8')
  console.log(`[gen-changelog] 已生成 ${items.length} 条更新记录 → docs/.vitepress/generated/changelog.json`)
}

main()
