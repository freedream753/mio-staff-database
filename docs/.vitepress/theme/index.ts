import DefaultTheme from 'vitepress/theme';
import { useRoute, useRouter } from 'vitepress';
import { h, onMounted, watch } from 'vue';
import './style-vars.css';
import './dossier.css';
import './home.css';
import DossierHeader from './components/DossierHeader.vue';
import AbilityList from './components/AbilityList.vue';
import StatGrid from './components/StatGrid.vue';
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
          p.startsWith('/items') || p.startsWith('/events')
        );
      };
      watch(() => route.path, updateTocFlag, { immediate: true });

      /* ---------- 侧边栏手风琴：同一时间只展开一个阵营分组，上一个自动折叠 ---------- */
      /* ---------- 展开/折叠高度动效：切换瞬间先锁定当前像素高度，下一帧过渡到目标高度，
         结束后清除行内样式交还给 CSS 基础规则；代数计数避免快速连续切换时互相打断 ---------- */
      const animGen = new WeakMap<Element, number>();
      const animateItems = (g: Element, expanding: boolean) => {
        const items = g.querySelector(':scope > .items') as HTMLElement | null;
        if (!items || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const gen = (animGen.get(g) ?? 0) + 1;
        animGen.set(g, gen);
        const cur = items.getBoundingClientRect().height;
        items.style.maxHeight = `${cur < 1 ? 0 : cur}px`;
        requestAnimationFrame(() => {
          if (animGen.get(g) !== gen) return;
          items.style.maxHeight = expanding ? `${items.scrollHeight}px` : '0px';
        });
        window.setTimeout(() => {
          if (animGen.get(g) === gen) items.style.maxHeight = '';
        }, 300);
      };
      // 对阵营分组（level-1 可折叠组）派发一次切换点击：无链接分组靠点击 .item 行切换，
      // 带链接的分组靠点击 .caret 箭头切换
      const toggleOne = (g: Element) => {
        const expanding = g.classList.contains('collapsed');
        const hit = g.classList.contains('is-link')
          ? g.querySelector(':scope > .item > .caret')
          : g.querySelector(':scope > .item');
        (hit as HTMLElement | null)?.click();
        animateItems(g, expanding);
      };
      watch(
        () => route.path,
        () => {
          if (typeof document === 'undefined') return;
          // 跳转到其他阵营的页面后（含自动展开当前阵营），收起未包含当前页的阵营
          setTimeout(() => {
            document
              .querySelectorAll(
                '.VPSidebar .VPSidebarItem.level-1.collapsible:not(.collapsed):not(.has-active)'
              )
              .forEach((g) => toggleOne(g));
          }, 0);
        }
      );
      onMounted(() => {
        // 手风琴：点击使某阵营展开时，收起其余已展开的阵营
        document.addEventListener('click', (e) => {
          if (!e.isTrusted) return; // 忽略程序派发的点击，避免死循环
          const target = e.target;
          if (!(target instanceof Element)) return;
          const group = target.closest('.VPSidebar .VPSidebarItem.level-1.collapsible');
          if (!group) return;
          // 点击瞬间 classList 仍是切换前的状态：处于折叠态说明本次点击将展开它
          if (group.classList.contains('collapsed')) {
            animateItems(group, true);
            setTimeout(() => {
              document
                .querySelectorAll(
                  '.VPSidebar .VPSidebarItem.level-1.collapsible:not(.collapsed)'
                )
                .forEach((g) => {
                  if (g !== group) toggleOne(g);
                });
            }, 0);
          } else {
            // 点击折叠已展开的分组：同样驱动高度过渡
            animateItems(group, false);
          }
        });
        /* ---------- 悬停展开 / 划走折叠（仅桌面端精确指针设备） ---------- */
        if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
          // 当前悬停的阵营分组；行内子项间移动属于同一分组，不重复触发
          let hoverGroup: Element | null = null;
          document.addEventListener('mouseover', (e) => {
            const t = e.target instanceof Element ? e.target : null;
            const group = t?.closest('.VPSidebar .VPSidebarItem.level-1.collapsible') ?? null;
            if (group === hoverGroup) return;
            const prev = hoverGroup;
            hoverGroup = group;
            // 划离上一个阵营行：自动折叠（当前选中角色所在的阵营除外，保持常展开）
            if (prev && !prev.classList.contains('collapsed') && !prev.classList.contains('has-active'))
              toggleOne(prev);
            // 划入新的阵营行：自动展开
            if (group && group.classList.contains('collapsed')) toggleOne(group);
          });
          document.addEventListener('mouseout', (e) => {
            // relatedTarget 为空说明鼠标已离开窗口，折叠当前悬停的阵营（当前选中阵营除外）
            if (e.relatedTarget instanceof Element) return;
            if (
              hoverGroup &&
              !hoverGroup.classList.contains('collapsed') &&
              !hoverGroup.classList.contains('has-active')
            )
              toggleOne(hoverGroup);
            hoverGroup = null;
          });
        }
        // 当前选中角色所在的阵营始终展开：拦截阵营行点击折叠（行内角色链接不受影响）
        document.addEventListener(
          'click',
          (e) => {
            if (!e.isTrusted) return;
            const t = e.target instanceof Element ? e.target : null;
            if (!t) return;
            const group = t.closest('.VPSidebar .VPSidebarItem.level-1.collapsible');
            if (!group || !group.classList.contains('has-active')) return;
            // 仅拦截阵营行本身（.item）的点击，行内的角色链接照常放行
            const item = group.querySelector(':scope > .item');
            if (!item || !item.contains(t)) return;
            if (!group.classList.contains('collapsed')) {
              e.stopPropagation(); // 拦在 Vue 切换监听之前，阻止折叠
            }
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
    app.component('StatGrid', StatGrid);
    app.component('HomeHeroSearch', HomeHeroSearch);
  },
};
