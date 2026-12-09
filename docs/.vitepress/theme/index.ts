import DefaultTheme from 'vitepress/theme';
import { useRoute, useRouter } from 'vitepress';
import { h, nextTick, onMounted, watch } from 'vue';
import './style-vars.css';
import './dossier.css';
import './card-list.css';
import './home.css';
import DossierHeader from './components/DossierHeader.vue';
import AbilityList from './components/AbilityList.vue';
import UpgradeList from './components/UpgradeList.vue';
import StatGrid from './components/StatGrid.vue';
import ResistanceGrid from './components/ResistanceGrid.vue';
import ContributeLinks from './components/ContributeLinks.vue';
import HomeHeroSearch from './components/HomeHeroSearch.vue';
import PageFade from './components/PageFade.vue';

export default {
  extends: DefaultTheme,
  Layout: {
    // 头部导航「角色」主选项点击直达角色集成页（/characters/）：
    // 默认主题菜单组按钮点击是展开下拉，这里在捕获阶段拦截改为路由跳转；
    // 下拉展开由悬停完成（VPFlyout 原生行为），不影响阵营选项点击
    setup() {
      const router = useRouter();
      const route = useRoute();
      // 物品/事件一览页已将目录子项整合进左侧导航栏：
      // 根元素挂标记类，隐藏移动端 VPLocalNav 中的「本页目录」下拉
      const updateTocFlag = (p: string) => {
        if (typeof document === 'undefined') return;
        document.documentElement.classList.toggle(
          'mio-no-toc',
          p.startsWith('/items') || p.startsWith('/events') || p.startsWith('/weapons')
        );
      };
      watch(() => route.path, updateTocFlag, { immediate: true });

      /* ---------- 侧边栏手风琴：同一时间只展开一个阵营分组，上一个自动折叠 ---------- */
      /* ---------- 高度动效全部交给 CSS（见 style-vars.css「侧边栏分组展开/折叠高度动效」）：
         height 0 ↔ auto 借助 interpolate-size 平滑过渡，无需 JS 测量内容高度，
         图片懒加载、字体加载导致内容变高时由 height:auto 无缝接管，不会裁切或跳变；
         任何来源的类名翻转（用户点击 / 程序互斥 / 主题对 has-active 分组的数据驱动
         强制展开）都走同一条 transition，快速连点时从中途高度自然反向，不会卡住。
         JS 只负责手风琴互斥，通过派发主题原生 toggle 点击触发，动画自然衔接 ---------- */
      // 对阵营分组（level-1 可折叠组）派发一次切换点击：无链接分组靠点击 .item 行切换，
      // 带链接的分组靠点击 .caret 箭头切换
      const toggleOne = (g: Element) => {
        const hit = g.classList.contains('is-link')
          ? g.querySelector(':scope > .item > .caret')
          : g.querySelector(':scope > .item');
        (hit as HTMLElement | null)?.click();
      };
      watch(
        () => route.path,
        () => {
          if (typeof document === 'undefined') return;
          // 用户手动展开的非活动分组不会随路由切换自动收起（默认主题只对
          // 含当前页的分组强制展开），跳转后统一收起以维持手风琴单开状态；
          // nextTick 等待 Vue 完成本次路由的渲染，避免读到尚未更新的旧类名
          nextTick(() => {
            document
              .querySelectorAll(
                '.VPSidebar .VPSidebarItem.level-1.collapsible:not(.collapsed):not(.has-active)'
              )
              .forEach((g) => toggleOne(g));
          });
        }
      );
      // 物品侧边栏锚点选中自动展开的逻辑在 onMounted 中注册（见「物品侧边栏
      // 锚点选中自动展开」段）：VitePress 的 Route 只有 path/data/component，
      // 没有 hash 字段，锚点导航（/items/#xxx）只改 URL hash 不改 path，
      // route 相关 watch 均不会触发，必须监听原生 hashchange 事件
      onMounted(() => {
        // 防重复注册（D6）：dev 环境编辑本文件触发 HMR 时 Layout 可能重挂载，
        // 而 onMounted 内注册的全局监听器 / MutationObserver 均随 document 生命周期
        // 常驻、无法随组件卸载清理，重复注册会导致捕获监听器触发两次
        // （表现为手风琴互斥跑两遍）。正常整页加载时 document 全新，守卫不生效
        if (document.documentElement.hasAttribute('data-mio-listeners')) return;
        document.documentElement.setAttribute('data-mio-listeners', '');

        /* ---------- 武器展示页整页跳转 ---------- */
        // /weapons.html 是 docs/public 下的纯静态页（脱离 VitePress 框架）：
        // 站内点击时 VitePress 路由会把地址归一化为 /weapons 并尝试加载页面数据，
        // 结果 404。捕获阶段拦截该页链接，改为浏览器原生整页跳转
        // （dev 服务器与 GitHub Pages 都直接返回静态文件本身）。
        // 捕获阶段先于 VitePress 路由的冒泡监听执行，stopPropagation 阻断其接管
        document.addEventListener(
          'click',
          (e) => {
            const t = e.target;
            if (!(t instanceof Element)) return;
            const a = t.closest('a');
            if (!a) return;
            const href = a.getAttribute('href') || '';
            if (!href.startsWith('/weapons.html')) return;
            e.preventDefault();
            e.stopPropagation();
            location.href = href;
          },
          true
        );

        /* ---------- 物品侧边栏锚点选中自动展开 ---------- */
        // 分类行是锚点链接（/items/#xxx）：选中只改 hash 不改 path，默认主题
        // 对「含当前页分组」的强制展开在整页停留期间不会重新触发（isActive
        // 对锚点链接一律视为同一路径），用户手动折叠过的分类在选中其中物品时
        // 不会自动展开——与角色侧边栏的真实页面路由行为不一致。
        // 锚点导航只派发原生 hashchange（route 无 hash 字段），监听该事件后
        // 自外向内展开锚点链接所属的折叠分组；合成点击会进入捕获阶段手风琴
        // 监听器的展开分支，同层互斥随之生效，交互与角色侧边栏一致。
        // href 属性可能是原文（中文未编码），与 location.hash 的编码形式比对
        // 时两侧都先解码；首次进入若带 hash 也执行一次保证深链可展开
        const expandActiveAnchor = () => {
          const dec = (s: string) => {
            try { return decodeURIComponent(s); } catch { return s; }
          };
          const want = dec(location.hash);
          if (!want) return;
          const a = Array.from(
            document.querySelectorAll('.VPSidebar a[href*="#"]')
          ).find((x) => {
            const href = x.getAttribute('href') || '';
            const i = href.indexOf('#');
            return (
              i >= 0 &&
              href.slice(0, i) === location.pathname &&
              dec(href.slice(i)) === want
            );
          });
          if (!a) return;
          const targets: Element[] = [];
          let el: Element | null = a;
          while (el) {
            const grp = el.closest('.VPSidebarItem.collapsible');
            if (!grp) break;
            if (grp.classList.contains('collapsed')) targets.push(grp);
            el = grp.parentElement;
          }
          // 自外向内展开：先展开外层，避免内层展开触发互斥时误收当前链路
          for (const grp of targets.reverse()) toggleOne(grp);
        };
        window.addEventListener('hashchange', () => nextTick(expandActiveAnchor));
        if (location.hash) nextTick(expandActiveAnchor);

        /* ---------- 全站图片点击放大查看（零依赖 lightbox） ---------- */
        // 委托监听 .vp-doc img 点击，打开全屏遮罩展示原图；点击任意处或 ESC 关闭，
        // 路由切换自动关闭。包在链接内的图片不拦截（保持链接导航优先）
        if (!document.getElementById('mio-img-viewer')) {
          const ov = document.createElement('div');
          ov.id = 'mio-img-viewer';
          ov.appendChild(document.createElement('img'));
          document.body.appendChild(ov);
          ov.addEventListener('click', () => {
            ov.classList.remove('open');
            document.body.style.overflow = '';
          });
          document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && ov.classList.contains('open')) {
              ov.classList.remove('open');
              document.body.style.overflow = '';
            }
          });
          watch(
            () => route.path,
            () => {
              ov.classList.remove('open');
              document.body.style.overflow = '';
            }
          );
        }
        const viewer = document.getElementById('mio-img-viewer');
        const bigImg = viewer?.querySelector('img');
        document.addEventListener(
          'click',
          (e) => {
            const t = e.target;
            if (!(t instanceof Element) || !bigImg || !viewer) return;
            if (t.tagName !== 'IMG' || !t.closest('.vp-doc')) return;
            if (t.closest('a')) return; // 链接内的图片保持导航
            e.preventDefault();
            e.stopPropagation();
            const el = t as HTMLImageElement;
            bigImg.setAttribute('src', el.currentSrc || el.src);
            bigImg.setAttribute('alt', el.alt || '');
            viewer.classList.add('open');
            document.body.style.overflow = 'hidden';
          },
          true
        );

        /* ---------- 出生物品表同类栏合并 ---------- */
        // 生成产物是 Markdown 表格（不支持 rowspan）：同分类的后续行首列为空单元格。
        // 渲染后把「非空首列开始、连续空首列」的行组做 rowspan 合并，删除续行的空首列；
        // 分类名保持在组首行原位并在首行高度内垂直居中（站务指定）。
        // 页面内容渲染时机有三种（dev SSR / SPA 导航异步加载 / 构建产物水合），
        // onMounted 与 nextTick 均可能早于表格挂载，因此挂常驻 MutationObserver：
        // 表格一出现立即处理，data-mio-merged 标记防止重复处理
        const mergeEquipRows = (root: ParentNode) => {
          root.querySelectorAll('.vp-doc table').forEach((tbl) => {
            if (tbl.hasAttribute('data-mio-merged')) return;
            tbl.setAttribute('data-mio-merged', '');
            // 技能模块子功能表（落锤特战A连指挥官）与阵营特殊物品表（深红王之子）：
            // 两者首列均为纯图例无文字，不适用出生物品表的分类列合并逻辑
            if (tbl.closest('.ability-table') || tbl.closest('.faction-special-items')) return;
            // 仅命中出生物品表：无表头 + 含图例图片（阵营信息等无表头信息表不合并）
            if (
              !tbl.querySelector('thead th:empty') ||
              !tbl.querySelector('img.legend')
            )
              return;
            const rows = Array.from(tbl.querySelectorAll('tbody tr'));
            const leads: HTMLTableCellElement[] = [];
            let i = 0;
            while (i < rows.length) {
              let span = 1;
              while (
                i + span < rows.length &&
                !rows[i + span].cells[0]?.textContent?.trim()
              )
                span++;
              if (span > 1) {
                const lead = rows[i].cells[0];
                if (lead) {
                  lead.rowSpan = span;
                  // 组首单元格挂标记类：取消默认垂直居中，位置由下方按首行高度精确校准
                  lead.classList.add('mio-grp-lead');
                  leads.push(lead);
                  for (let k = 1; k < span; k++)
                    rows[i + k].cells[0]?.remove();
                }
              }
              i += span;
            }
            // 「或」分隔行（落锤特战A连无畏战士武器二选一）：删除其余空单元格，
            // 合并为横跨整行的单元格（扣除分类列 rowspan 占用的首列）并居中
            rows.forEach((tr) => {
              if (tr.textContent.trim() !== '或') return;
              const orCell = Array.from(tr.cells).find((c) => c.textContent.trim() === '或');
              if (!orCell) return;
              const totalCols = tbl.rows[0]?.cells.length ?? tr.cells.length;
              Array.from(tr.cells).forEach((c) => {
                if (c !== orCell) c.remove();
              });
              orCell.colSpan = Math.max(1, totalCols - 1);
              orCell.classList.add('mio-or-cell');
            });
            // 分类名定位：保持在组首行的原位，并在首行高度内垂直居中
            //（即未合并时单行格子的居中位置）。合并后单元格顶对齐，用「首行高度与
            // 文字行高之差的一半」作为上内边距精确校准；图标固定 96px，首行高度稳定
            const fitLead = (lead: HTMLTableCellElement) => {
              lead.style.paddingTop = '';
              const row = lead.parentElement as HTMLTableRowElement;
              const range = document.createRange();
              range.selectNodeContents(lead);
              const rowH = row.getBoundingClientRect().height;
              const textH = range.getBoundingClientRect().height;
              if (rowH > 0 && textH > 0 && rowH > textH)
                lead.style.paddingTop = `${(rowH - textH) / 2}px`;
            };
            leads.forEach(fitLead);
          });
        };
        // rAF 合并（C1 性能）：Observer 订阅整个 body，搜索框开合、路由切换、
        // Vue patch 等任意 childList 变更都会触发回调；同一帧内的多批变更
        // 合并为一次全文档表格扫描，避免高频重复 querySelectorAll 与强制回流。
        // data-mio-merged 标记保证扫描本身幂等，合并只会执行一次
        let mergeQueued = false;
        const queueMerge = () => {
          if (mergeQueued) return;
          mergeQueued = true;
          requestAnimationFrame(() => {
            mergeQueued = false;
            mergeEquipRows(document.body);
          });
        };
        new MutationObserver(queueMerge).observe(document.body, {
          childList: true,
          subtree: true,
        });
        queueMerge();

        /* ---------- 出生物品表合并组整组悬停点亮 ---------- */
        // 原生 tr:hover 只点亮单行，rowspan 分组内其余行不响应（站务要求整组点亮）。
        // 悬停任意行时向上回溯找到该组的首行（rowspan>1 的分类单元格所在行），
        // 给组内全部行挂 mio-grp-hover 类，由 CSS 统一亮起；移出即清除
        let grpHoverRows: HTMLTableRowElement[] | null = null;
        const clearGrpHover = () => {
          grpHoverRows?.forEach((r) => r.classList.remove('mio-grp-hover'));
          grpHoverRows = null;
        };
        document.addEventListener(
          'mouseover',
          (e) => {
            const t = e.target;
            if (!(t instanceof Element)) return;
            clearGrpHover();
            const tr = t.closest('.vp-doc tbody tr');
            const tbl = tr?.closest('table');
            // 仅出生物品表（无表头 + 含图例）需要整组点亮
            if (
              !tr ||
              !tbl ||
              !tbl.querySelector('thead th:empty') ||
              !tbl.querySelector('img.legend')
            )
              return;
            const rows = Array.from(tr.parentElement!.children) as HTMLTableRowElement[];
            const idx = rows.indexOf(tr as HTMLTableRowElement);
            // 回溯到覆盖当前行的组首行：其首个单元格 rowSpan>1 且覆盖范围包含当前行。
            // 组首行自身被悬停时 k=idx 即命中；找不到覆盖行则组就是当前行（单行分类）
            let start = idx;
            for (let k = idx; k >= 0; k--) {
              const rs = rows[k].cells[0]?.rowSpan ?? 1;
              if (rs > 1 && k + rs > idx) {
                start = k;
                break;
              }
            }
            const span = rows[start].cells[0]?.rowSpan ?? 1;
            grpHoverRows = rows.slice(start, start + span);
            grpHoverRows.forEach((r) => r.classList.add('mio-grp-hover'));
          },
          true
        );
        document.documentElement.addEventListener('mouseleave', clearGrpHover);

        // 手风琴：点击使某分组展开时，收起同层其余已展开的分组。
        // 事件板块的具体阵营行（level-2）互斥范围限定在同一事件内。
        // 监听必须用捕获阶段：冒泡阶段的 document 监听会被侧边栏内部的
        // stopPropagation 拦截（实测收不到），捕获阶段在事件下沉时最先执行，
        // 此时 DOM 类名仍是切换前状态，可据此判断本次点击是展开方向；
        // 键盘 Enter/Space 作用于 div[role=button] 不产生 click 事件，需单独监听。
        // 程序派发的合成点击无需排除：合成点击只落在「已展开」分组上，
        // 此处对已展开分组直接返回，天然无递归风险
        const onAccordionTrigger = (e: Event) => {
          const target = e.target;
          if (!(target instanceof Element)) return;
          // 仅响应分组标题行（collapsible 组的直接 .item 子元素）。
          // 旧实现用 closest 直接匹配组元素，点击组内子链接也会命中并误触发
          // 当前组的折叠动画（随后路由渲染又把它展开，表现为点击后跳动）；
          // 限定标题行后子链接点击不参与手风琴
          const row = target.closest(
            '.VPSidebar .VPSidebarItem.collapsible > .item'
          );
          if (!row) return;
          const group = row.parentElement;
          if (!group) return;
          // 带链接的分组只有点击 .caret 箭头才会切换折叠；
          // 点击标题链接本身是路由跳转，既不切换也不参与互斥
          if (group.classList.contains('is-link')) {
            const caret = row.querySelector(':scope > .caret');
            if (!caret || !caret.contains(target)) return;
          }
          // 捕获阶段类名仍是切换前的状态：处于折叠态说明本次点击将展开它，
          // 随后等 Vue 渲染完成后收起同层其余分组（折叠方向由 CSS 过渡自动接管）
          if (!group.classList.contains('collapsed')) return;
          nextTick(() => {
            if (group.classList.contains('level-2')) {
              const eventGroup =
                group.parentElement?.closest('.VPSidebarItem.level-1') ?? group;
              eventGroup
                .querySelectorAll(
                  ':scope > .items > .VPSidebarItem.level-2.collapsible:not(.collapsed)'
                )
                .forEach((g) => {
                  if (g !== group) toggleOne(g);
                });
            } else {
              document
                .querySelectorAll(
                  '.VPSidebar .VPSidebarItem.level-1.collapsible:not(.collapsed)'
                )
                .forEach((g) => {
                  if (g !== group) toggleOne(g);
                });
            }
          });
        };
        document.addEventListener('click', onAccordionTrigger, true);
        document.addEventListener(
          'keydown',
          (e) => {
            // 与默认主题的键盘行为对齐：仅 Enter 触发切换（Space 会被主题忽略）
            if (e.key !== 'Enter') return;
            onAccordionTrigger(e);
          },
          true
        );
        document.addEventListener(
          'click',
          (e) => {
            if (window.innerWidth < 960) return;
            const target = e.target;
            if (!(target instanceof Element)) return;
            // 仅拦截主按钮本身的点击；下拉菜单内的链接点击必须放行，
            // 否则会误跳到角色集成页（下拉面板位于 .VPNavBarMenuGroup 内部）
            const btn = target.closest('.VPNavBarMenuGroup > button.button');
            if (!btn) return;
            const text = btn.querySelector('.text')?.textContent?.trim();
            if (text !== '角色') return;
            e.preventDefault();
            e.stopPropagation();
            router.go('/characters/');
          },
          true
        );
      });
      return () =>
        h(DefaultTheme.Layout, null, {
          // 页面切换过渡的触发器（隐藏元素）
          'layout-top': () => h(PageFade),
          // 每个角色页底部渲染「报告错误 / 补充资料」入口
          'doc-footer-before': () => h(ContributeLinks),
        });
    },
  },
  enhanceApp({ app }) {
    app.component('DossierHeader', DossierHeader);
    app.component('AbilityList', AbilityList);
    app.component('UpgradeList', UpgradeList);
    app.component('StatGrid', StatGrid);
    app.component('ResistanceGrid', ResistanceGrid);
    app.component('HomeHeroSearch', HomeHeroSearch);
  },
};
