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
      /* ---------- 展开/折叠高度动效：不依赖点击监听器与 Vue 类名翻转的时序，
         改用 MutationObserver 在类名翻转完成后、绘制前驱动 Web Animations API——
         展开方向从 0 过渡到全高，折叠方向先行内强制显示测得全高再过渡到 0，
         快速连续切换时从当前动画高度平滑反向 ---------- */
      const runningAnims = new WeakMap<HTMLElement, Animation>();
      const animateItems = (items: HTMLElement, expanding: boolean) => {
        const prev = runningAnims.get(items);
        // 折叠后主题规则会把 .items 置为 display:none，动画期间行内强制显示并裁剪
        if (!expanding) {
          items.style.setProperty('display', 'block', 'important');
          items.style.setProperty('overflow', 'hidden');
        }
        const from =
          prev && prev.playState === 'running'
            ? parseFloat(getComputedStyle(items).maxHeight) || 0
            : expanding
              ? 0
              : items.scrollHeight;
        prev?.cancel();
        const to = expanding ? items.scrollHeight : 0;
        const cleanup = () => {
          items.style.removeProperty('display');
          items.style.removeProperty('overflow');
        };
        if (Math.abs(to - from) < 1) {
          cleanup();
          return;
        }
        const anim = items.animate(
          [{ maxHeight: `${from}px` }, { maxHeight: `${to}px` }],
          { duration: 240, easing: 'ease' }
        );
        anim.finished.catch(() => {});
        anim.onfinish = cleanup;
        anim.oncancel = cleanup;
        runningAnims.set(items, anim);
      };
      // 对阵营分组（level-1 可折叠组）派发一次切换点击：无链接分组靠点击 .item 行切换，
      // 带链接的分组靠点击 .caret 箭头切换（动效由 MutationObserver 统一驱动）
      const toggleOne = (g: Element) => {
        const hit = g.classList.contains('is-link')
          ? g.querySelector(':scope > .item > .caret')
          : g.querySelector(':scope > .item');
        (hit as HTMLElement | null)?.click();
      };
      onMounted(() => {
        // 类名翻转 → 驱动高度动效（观察器回调在绘制前运行，动画从本帧开始）
        const sidebar = document.querySelector('.VPSidebar');
        if (sidebar) {
          const mo = new MutationObserver((muts) => {
            for (const m of muts) {
              const section = m.target as Element;
              if (!section.classList.contains('collapsible')) continue;
              const items = section.querySelector(
                ':scope > .items'
              ) as HTMLElement | null;
              if (!items) continue;
              animateItems(items, !section.classList.contains('collapsed'));
            }
          });
          mo.observe(sidebar, {
            subtree: true,
            attributes: true,
            attributeFilter: ['class']
          });
        }
        // 手风琴：点击使某阵营展开时，收起其余已展开的阵营。
        // 点击引发的类名翻转在宏任务中必然已完成，此时读类名判断最终状态
        document.addEventListener('click', (e) => {
          if (!e.isTrusted) return; // 忽略程序派发的点击，避免死循环
          const target = e.target;
          if (!(target instanceof Element)) return;
          const group = target.closest(
            '.VPSidebar .VPSidebarItem.level-1.collapsible'
          );
          if (!group) return;
          setTimeout(() => {
            if (!group.classList.contains('collapsed')) {
              document
                .querySelectorAll(
                  '.VPSidebar .VPSidebarItem.level-1.collapsible:not(.collapsed)'
                )
                .forEach((g) => {
                  if (g !== group) toggleOne(g);
                });
            }
          }, 0);
        });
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
      // 跳转到其他阵营的页面后（含页尾上一名/下一名角色切换），收起未包含当前页的阵营
      watch(
        () => route.path,
        () => {
          if (typeof document === 'undefined') return;
          setTimeout(() => {
            document
              .querySelectorAll(
                '.VPSidebar .VPSidebarItem.level-1.collapsible:not(.collapsed):not(.has-active)'
              )
              .forEach((g) => toggleOne(g));
          }, 0);
        }
      );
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
