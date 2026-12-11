---
layout: page
sidebar: false
---

<script setup>
import { ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
// 更新日志数据：由 scripts/gen-changelog.mjs 在构建前从 git 提交历史生成
// （仅保留改动过 src/ 源数据的提交：报告错误、新增角色、数据修正等内容更改）
import changelog from './.vitepress/generated/changelog.json'
// QQ 群：链接为 QQ 群官网加群组件生成的官方加群链接（qun.qq.com），
// 点击时同时复制群号作兜底（PC 端会打开官方加群页，手机端唤起 QQ 加群）
function copyQQ() {
  navigator.clipboard?.writeText('1138298769').catch(() => {})
}

// 更新日志详情自适应展开：桌面端面板高度由右栏拉伸锁定，展开详情不得改变容器高度
// 策略：挂载时全部收起，测定详情可用总高度（预算）并锁定；自动展开最新的几条；
// 手动展开超预算时从最下面（更新日期最早）的条目开始回收详情，仍放不下则把
// 最下面的条目整条暂时隐藏（重排日志），收起后再按序放回。
// 展开态标题显示完整标题（收起态为截断标题）
const updates = changelog.slice(0, 5)
const expanded = ref(updates.map(() => false))
const hiddenCount = ref(0) // 预算不足时从最下面（日期最早）起暂时整条隐藏的数量（折叠后放回）
const updatesRef = ref(null)
const tlRef = ref(null)
const itemEls = [] // 各条目根元素（测收起态整条高度，隐藏/放回判定用）
const textEls = [] // 各条目详情内容元素（测量内容高度用）
const titleEls = [] // 各条目标题按钮元素（测展开态标题高度用）
const collapsedItemH = [] // 各条收起态整条高度（挂载时测定）
const collapsedTitleH = [] // 各条收起态标题高度（挂载时测定，截断标题）
const titleExtraH = [] // 各条展开态标题较收起态的高度增量
let budget = 0 // 详情可用总高度（全部收起时测定并锁定）

// 单条详情的内容高度（收起时被 0fr 行裁切，scrollHeight 仍为完整内容高度）
function detailHeight(i) {
  const el = textEls[i]
  return el ? el.scrollHeight : 0
}

// 当前已展开条目的额外高度总和（详情 + 完整标题增量）
function extrasTotal() {
  let s = 0
  for (let i = 0; i < updates.length; i++) {
    if (expanded.value[i]) s += detailHeight(i) + (titleExtraH[i] || 0)
  }
  return s
}

// 已隐藏条目（列表末尾连续区间）释放出的收起态高度总和
function hiddenFreed() {
  let s = 0
  for (let i = updates.length - hiddenCount.value; i < updates.length; i++) s += collapsedItemH[i] || 0
  return s
}

// 时间轴可用高度 = 面板内高 - 标题行高度（含下边距）；须在全部收起时测定
function availHeight() {
  const panel = updatesRef.value
  if (!panel) return 0
  const cs = getComputedStyle(panel)
  const inner = panel.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  const head = panel.querySelector('.home-panel-head')
  if (!head) return inner
  return inner - head.offsetHeight - parseFloat(getComputedStyle(head).marginBottom || '0')
}

// 动画时长与缓动（与详情 grid 过渡保持一致的节奏）
const FIT_DURATION = 250

// 偏好减少动态效果时跳过过渡动画，直接切换终态
function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// WAAPI 驱动的高度过渡：显式给定两端高度（可选透明度淡入淡出），
// 期间锁定 overflow hidden，结束后还原。避免 height:auto 无法过渡的突变
function animateBox(el, from, to, fade) {
  if (!el || reducedMotion() || from === to) return Promise.resolve()
  const cs = getComputedStyle(el)
  const frames = [{ height: from + 'px', paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom }]
  const last = { height: to + 'px', paddingTop: to === 0 ? '0px' : cs.paddingTop, paddingBottom: to === 0 ? '0px' : cs.paddingBottom }
  if (fade) {
    frames[0].opacity = fade === 'out' ? 1 : 0
    last.opacity = fade === 'out' ? 0 : 1
  }
  el.style.overflow = 'hidden'
  const anim = el.animate(frames.concat([last]), { duration: FIT_DURATION, easing: 'ease' })
  return anim.finished
    .catch(() => {})
    .then(() => {
      el.style.overflow = ''
    })
}

// 重排串行化：连续点击时排队依次执行，每次重排都从当前模型状态重新收敛，
// 避免两次重排的动画互相打断造成抽搐
let fitChain = Promise.resolve()
function fitToBudget(pinned = -1) {
  fitChain = fitChain.then(() => fitNow(pinned)).catch(() => {})
  return fitChain
}

// 高度预算重排（异步动画版）：pinned 为用户刚操作的条目（回收与隐藏都跳过它），
// 窗口尺寸重算时传 -1 表示无保护条目。回收与隐藏均从最下面（更新日期最早）开始：
// ① 收起最早日期展开条目的详情（标题完整→截断的高度突变与详情收起并行过渡）；
// ② 仍超出则把最下面的条目整条暂时隐藏（高度收拢+淡出后再真正隐藏）；
// ③ 未超出且有被隐藏条目时按序放回（先显示再从 0 高度展开淡入）。
// 判定基于不变式：extrasTotal ≤ budget + hiddenFreed
async function fitNow(pinned) {
  for (let i = updates.length - 1; i >= 0; i--) {
    if (extrasTotal() <= budget + hiddenFreed()) break
    if (i === pinned || !expanded.value[i]) continue
    const btn = titleEls[i]
    const h1 = btn?.offsetHeight || 0
    expanded.value[i] = false
    titleExtraH[i] = 0
    await nextTick()
    const h2 = btn?.offsetHeight || 0
    if (h1 > h2) animateBox(btn, h1, h2) // 不等待：与该条详情的 grid 收起并行
  }
  const maxHidden = updates.length - 1 - Math.max(pinned, 0)
  while (extrasTotal() > budget + hiddenFreed() && hiddenCount.value < maxHidden) {
    const el = itemEls[updates.length - hiddenCount.value - 1]
    const h = el?.offsetHeight || 0
    await animateBox(el, h, 0, 'out')
    hiddenCount.value++
  }
  while (
    hiddenCount.value > 0 &&
    extrasTotal() <= budget + hiddenFreed() - (collapsedItemH[updates.length - hiddenCount.value] || 0)
  ) {
    const el = itemEls[updates.length - hiddenCount.value]
    hiddenCount.value--
    await nextTick()
    const h = el?.offsetHeight || 0
    await animateBox(el, 0, h, 'in')
  }
}

// 展开/收起第 i 条：展开态标题放全为完整标题，收起态恢复截断标题；
// 标题高度突变与详情 grid 过渡并行做高度动画；桌面端随后按预算重排
async function toggle(i) {
  // 窄屏单列布局下面板高度随内容，无容器约束，不做回收/隐藏
  if (window.matchMedia('(max-width: 960px)').matches) {
    expanded.value[i] = !expanded.value[i]
    return
  }
  const btn = titleEls[i]
  const h1 = btn?.offsetHeight || 0
  expanded.value[i] = !expanded.value[i]
  await nextTick()
  // 展开态标题增量 = 当前按钮高度 - 收起态按钮高度（收起时恢复截断标题，增量归零）
  titleExtraH[i] = expanded.value[i]
    ? Math.max(0, (btn?.offsetHeight || 0) - (collapsedTitleH[i] || 0))
    : 0
  const h2 = btn?.offsetHeight || 0
  if (h1 !== h2) animateBox(btn, h1, h2) // 不等待：与详情 grid 过渡并行
  fitToBudget(i)
}

// 挂载/窗口尺寸变化时重算预算：全部收起测定预算与各条收起态高度，
// 自最新条目起依次展开能放下的详情
async function autoExpand() {
  if (!updatesRef.value || !tlRef.value) return
  // 窄屏单列布局下面板高度随内容，不做预算约束
  if (window.matchMedia('(max-width: 960px)').matches) return
  expanded.value = expanded.value.map(() => false)
  hiddenCount.value = 0
  await nextTick()
  // 测定各条收起态高度（截断标题态），作为整条隐藏/放回的判定依据
  for (let i = 0; i < updates.length; i++) {
    collapsedTitleH[i] = titleEls[i]?.offsetHeight || 0
    collapsedItemH[i] = itemEls[i]?.offsetHeight || 0
    titleExtraH[i] = 0
  }
  // 全部收起时测定：预算 = 时间轴可用高度 - 条目收起态总高度
  budget = availHeight() - tlRef.value.offsetHeight
  if (budget <= 0) return
  // 逐条试探展开：展开态标题为完整标题，可能折行产生增量，
  // 必须实测标题增量计入预算后再判定是否保留（否则预算模型失准）
  for (let i = 0; i < expanded.value.length; i++) {
    expanded.value[i] = true
    await nextTick()
    titleExtraH[i] = Math.max(0, (titleEls[i]?.offsetHeight || 0) - (collapsedTitleH[i] || 0))
    if (extrasTotal() > budget) {
      expanded.value[i] = false
      titleExtraH[i] = 0
      break
    }
  }
}

let resizeTimer = null
function onResize() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (!updatesRef.value || !tlRef.value) return
    // 窄屏不做预算约束
    if (window.matchMedia('(max-width: 960px)').matches) return
    // 非破坏性重测：收起态总高度可由当前时间轴高度反推（减去已展开增量、加回隐藏释放量）
    budget = availHeight() - (tlRef.value.offsetHeight - extrasTotal() + hiddenFreed())
    fitToBudget()
  }, 150)
}
onMounted(() => {
  autoExpand()
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  clearTimeout(resizeTimer)
})
</script>

<div class="home-page">

<!-- ============ 顶部双栏：更新日志（左） + 站点简介（右） ============ -->
<div class="home-top">

  <!-- 左栏：更新日志（面板高度由右栏拉伸锁定，详情展开不改变容器高度） -->
  <section ref="updatesRef" class="home-updates">
    <div class="home-panel-head">
      <span class="home-panel-title">更新日志</span>
      <a class="home-panel-more" href="/meta/announcements">查看更新日志</a>
    </div>
    <section ref="tlRef" class="home-tl">
      <div v-for="(item, i) in updates" :key="i" class="home-tl-item" :class="{ 'is-hidden': i >= updates.length - hiddenCount }" :ref="(el) => (itemEls[i] = el)">
        <span class="home-tl-meta">
          <span class="home-tl-date">{{ item.date }}</span>
          <span class="home-tl-tag">{{ item.tag }}</span>
        </span>
        <span class="home-tl-body">
          <button class="home-tl-title" type="button" @click="toggle(i)" :aria-expanded="!!expanded[i]" :ref="(el) => (titleEls[i] = el)">
            {{ expanded[i] && item.fullTitle ? item.fullTitle : item.title }}
            <svg class="home-tl-chevron" :class="{ 'is-open': expanded[i] }" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <span class="home-tl-text" :class="{ 'is-open': expanded[i] }"><span class="home-tl-text-inner" :ref="(el) => (textEls[i] = el)">{{ item.detail }}<span v-if="item.links.length" class="home-tl-links">涉及页面：<a v-for="l in item.links" :key="l.url" :href="l.url">{{ l.label }}</a></span></span></span>
        </span>
      </div>
    </section>
  </section>

  <!-- 右栏：上=站点标识面板（徽标+标题/副标题/统计/四图标） 下=操作面板（按钮/搜索框） -->
  <div class="home-intro-col">
    <section class="home-intro">
      <div class="home-intro-head">
        <img class="home-logo" src="/apple-touch-icon.png" alt="RXSEND MIO服 档案库徽标" width="56" height="56">
        <div class="home-intro-head-text">
          <p class="home-eyebrow">开放式玩家社区数字档案馆</p>
          <h1 class="home-hero-title">RXSEND MIO服 档案库</h1>
        </div>
      </div>
      <p class="home-intro-sub">记录角色、事件与物品，构建属于玩家社区的共同记忆。</p>
      <div class="home-stat-row" aria-label="站点数据统计">
        <span class="home-stat-item"><span class="home-stat-num-mini">276</span>名角色</span>
        <span class="home-stat-item"><span class="home-stat-num-mini">39</span>个事件</span>
        <span class="home-stat-item"><span class="home-stat-num-mini">167</span>件物品</span>
      </div>
      <div class="home-social">
        <a class="home-social-btn home-social-mail" href="mailto:w304414784@163.com" title="邮件联系 w304414784@163.com" aria-label="邮件联系 w304414784@163.com">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="5.5" width="18" height="13" rx="2" />
            <path d="m4 7 8 6 8-6" />
          </svg>
        </a>
        <a class="home-social-btn home-social-qq" href="https://qm.qq.com/cgi-bin/qm/qr?k=ZcTLKrPwnZPK4jAoPxe66kTiP5URFma5&jump_from=webapi&authKey=XJ0KH9NLW7ZIhCeTv8PMZhNtwptlGKPtA4CCbYSUn52rt49KO1yi7+n/9Jm+YB27" @click="copyQQ" title="QQ群 1138298769（点击加群并复制群号）" aria-label="QQ群 1138298769，点击通过官方加群链接加群并复制群号">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M21.395 15.035a40 40 0 0 0-.803-2.264l-1.079-2.695c.001-.032.014-.562.014-.836C19.526 4.632 17.351 0 12 0S4.474 4.632 4.474 9.241c0 .274.013.804.014.836l-1.08 2.695a39 39 0 0 0-.802 2.264c-1.021 3.283-.69 4.643-.438 4.673.54.065 2.103-2.472 2.103-2.472 0 1.469.756 3.387 2.394 4.771-.612.188-1.363.479-1.845.835-.434.32-.379.646-.301.778.343.578 5.883.369 7.482.189 1.6.18 7.14.389 7.483-.189.078-.132.132-.458-.301-.778-.483-.356-1.233-.646-1.846-.836 1.637-1.384 2.393-3.302 2.393-4.771 0 0 1.563 2.537 2.103 2.472.251-.03.581-1.39-.438-4.673" />
          </svg>
        </a>
        <a class="home-social-btn home-social-bili" href="https://space.bilibili.com/1775098122" target="_blank" rel="noopener noreferrer" title="哔哩哔哩空间主页" aria-label="哔哩哔哩空间主页">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M7.2 3.8 10 7M16.8 3.8 14 7" />
            <rect x="3" y="7" width="18" height="12.5" rx="2.5" />
            <path d="M8.3 12.2v2.4M15.7 12.2v2.4" />
          </svg>
        </a>
        <a class="home-social-btn home-social-github" href="https://github.com/freedream753/mio-staff-database" target="_blank" rel="noopener noreferrer" title="GitHub 仓库 mio-staff-database" aria-label="GitHub 仓库 mio-staff-database">
          <svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
        </a>
      </div>
    </section>
    <section class="home-intro">
      <div class="home-intro-actions">
        <a class="home-btn home-btn-primary" href="/characters/">浏览档案</a>
        <a class="home-btn home-btn-ghost" href="/guides/contribution">参与共创</a>
      </div>
      <div class="home-intro-mid">
        <HomeHeroSearch />
      </div>
    </section>
  </div>

</div>

<!-- ============ 档案导航 ============ -->
<section class="home-grid">
  <a class="home-card" href="/characters/">
    <span class="home-card-top">
      <span class="home-card-icon">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6S13.9 16 14.5 19" />
          <circle cx="16.5" cy="9.5" r="2.4" />
          <path d="M16.5 14.2c2.2 0 3.9 1.3 4.4 3.6" />
        </svg>
      </span>
      <span class="home-card-title">角色档案</span>
      <span class="home-card-count">276 名角色 · 61 个阵营</span>
    </span>
    <span class="home-card-desc">开局阵营、基金会支援、外部势力与事件角色，含技能、快捷键与基础数据；5K模式角色经顶部导航「5K」入口访问</span>
  </a>
  <a class="home-card" href="/events/">
    <span class="home-card-top">
      <span class="home-card-icon">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 9.8V12l1.6 1.2" />
        </svg>
      </span>
      <span class="home-card-title">事件百科</span>
      <span class="home-card-count">40 个事件</span>
    </span>
    <span class="home-card-desc">按 前言 / 常规 / 支援 / 撤离 / 联动 分类整理，说明内含角色与物品跳转</span>
  </a>
  <a class="home-card" href="/weapons.html">
    <span class="home-card-top">
      <span class="home-card-icon">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 14.5 14.5 3l6.5 6.5L9.5 21l-4.5-1-2-2z" />
          <path d="m13 4.5 6.5 6.5" />
        </svg>
      </span>
      <span class="home-card-title">武器图鉴</span>
      <span class="home-card-count">118 件武器</span>
    </span>
    <span class="home-card-desc">3D 模型悬浮展示与横向切换（含皮肤），按 9 个类别归档；档案资料经「武器档案库」查阅</span>
  </a>
  <a class="home-card" href="/items/">
    <span class="home-card-top">
      <span class="home-card-icon">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3 4.5 7v10L12 21l7.5-4V7L12 3Z" />
          <path d="M4.5 7 12 11l7.5-4M12 11v10" />
        </svg>
      </span>
      <span class="home-card-title">物品档案库</span>
      <span class="home-card-count">50 件物品</span>
    </span>
    <span class="home-card-desc">物品按 5 个类别归档，标注携带角色；武器内容已经顶部导航「武器」入口独立成板块</span>
  </a>
  <a class="home-card" href="/meta/navigation">
    <span class="home-card-top">
      <span class="home-card-icon">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3 5 5.5v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10v-5L12 3Z" />
          <path d="m9.2 11.8 2 2 3.6-4" />
        </svg>
      </span>
      <span class="home-card-title">站务中心</span>
      <span class="home-card-count">条例 · 格式 · 公告</span>
    </span>
    <span class="home-card-desc">使用条例、内容格式指导、开发计划、更新日志与全站页面导航汇总</span>
  </a>
</section>

<!-- ============ 社区共创 ============ -->
<div class="home-sec-head">
  <span class="home-sec-zh">让档案由社区共同书写</span>
</div>

<section class="home-community">
  <div class="home-community-lead">
    <p class="home-community-text">无论是补充角色资料、修正错误，还是提供新的发现，都欢迎参与 RXSEND MIO 档案库建设。所有贡献都会经过维护者核实后发布，站点内容遵循 CC BY-SA 3.0 协议。</p>
    <p class="home-community-note">不会命令行也能参与——每个档案页底部都提供「报告错误 / 补充资料」入口。</p>
  </div>
  <div class="home-community-links">
    <a class="home-community-item" href="/guides/contribution">
      <span class="home-community-title">投稿指南</span>
      <span class="home-community-desc">三种投稿方式，均不需要命令行</span>
    </a>
    <a class="home-community-item" href="/meta/format">
      <span class="home-community-title">内容格式规范</span>
      <span class="home-community-desc">角色、物品、事件页的数据组织方式</span>
    </a>
    <a class="home-community-item" href="https://github.com/freedream753/mio-staff-database/issues/new/choose" target="_blank" rel="noopener noreferrer">
      <span class="home-community-title">资料纠错<span class="home-tl-tag">GitHub</span></span>
      <span class="home-community-desc">提交工单，维护者核实后更新页面</span>
    </a>
    <a class="home-community-item" href="https://github.com/freedream753/mio-staff-database" target="_blank" rel="noopener noreferrer">
      <span class="home-community-title">GitHub 仓库<span class="home-tl-tag">GitHub</span></span>
      <span class="home-community-desc">源码、工单与贡献记录</span>
    </a>
  </div>
</section>

</div>
