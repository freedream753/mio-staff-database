// 首页更新日志生成器：从 git 提交历史提取内容更改记录
// 仅保留改动过 src/ 源数据目录的提交（报告错误、新增角色、数据修正等），
// 纯流水线/样式/配置类提交自动排除。输出 docs/.vitepress/generated/changelog.json，
// 供 docs/index.md 首页渲染。CI（fetch-depth: 0）与本地构建均可运行。
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'docs', '.vitepress', 'generated', 'changelog.json')
const SRC_PREFIX = 'src/'
const MAX_ITEMS = 100 // 防御性上限：首页展示最新 5 条，更新日志页展示全部条目

// 标签归类：按提交涉及的源文件路径统计命中数，取最多的（平手时按表内顺序优先）
const TAG_RULES = [
  ['5K模式', /5K模式/],
  ['角色', /全角色文档/],
  ['事件', /全事件文档/],
  ['物品', /全物品文档/],
  ['资料', /src\/RXSEND MIO服 WIKI\//], // mio/ 图片、等级、BUFF 等资源类改动
]

function gitLines(args) {
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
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
  return best || '更新'
}

// 涉及页面映射：提交改动的源文件 → 站内板块落地页链接（按表内顺序去重）。
// 仅映射指向明确的资源目录；SKP 等指向不明的资源不给链接，避免误导跳转
const SECTION_LINKS = [
  ['5K模式档案', '/5k/', /5K模式|mio\/5K技能/],
  ['角色档案', '/characters/', /全角色文档|mio\/人物模型|mio\/技能|mio\/BUFF|mio\/等级/],
  ['事件档案', '/events/', /全事件文档/],
  ['物品档案库', '/items/', /全物品文档|mio\/武器|mio\/物品/],
  ['阵营档案', '/factions/', /mio\/阵营图标/],
]

function linksOf(files) {
  const joined = files.join('\n')
  const links = []
  for (const [label, url, re] of SECTION_LINKS) {
    if (re.test(joined)) links.push({ label, url })
  }
  return links
}

function main() {
  let metas
  let filesByHash
  try {
    metas = readMeta()
    filesByHash = readFilesByHash()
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
    items.push({
      date: m.date,
      title: m.subject,
      tag: tagOf(files),
      detail: m.body || `本次更新涉及 ${files.length} 个源数据文件。`,
      links: linksOf(files),
    })
    if (items.length >= MAX_ITEMS) break
  }

  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(items, null, 2) + '\n', 'utf8')
  console.log(`[gen-changelog] 已生成 ${items.length} 条更新记录 → docs/.vitepress/generated/changelog.json`)
}

main()
