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
      /* ---------- 展开/折叠高度动效：用 Web Animations API 直接驱动 max-height 过渡。
         展开方向测量全高时行内强制 display:block——主题折叠态为 display:none，
         直接取 scrollHeight 会得到 0 导致动画被跳过（折叠方向元素仍显示故不受影响，
         这正是此前「折叠有动效、展开没有」的原因）；快速连续切换时从当前动画高度
         平滑反向 ---------- */
      const runningAnims = new WeakMap<Element, Animation>();
      const animateItems = (g: Element, expanding: boolean) => {
        const items = g.querySelector(':scope > .items') as HTMLElement | null;
        if (!items) return;
        const prev = runningAnims.get(g);
        const from =
          prev && prev.playState === 'running'
            ? parseFloat(getComputedStyle(items).maxHeight) || 0
            : items.getBoundingClientRect().height;
        prev?.cancel();
        let to = 0;
        if (expanding) {
          // 行内强制显示后测量真实内容高度，测完立即还原
          const saved = items.getAttribute('style');
          items.style.setProperty('display', 'block', 'important');
          to = items.scrollHeight;
          if (saved !== null) items.setAttribute('style', saved);
          else items.removeAttribute('style');
        }
        if (Math.abs(to - from) < 1) return;
        const anim = items.animate(
          [{ maxHeight: `${from}px` }, { maxHeight: `${to}px` }],
          { duration: 240, easing: 'ease' }
        );
        runningAnims.set(g, anim);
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
        // 手风琴：点击使某分组展开时，收起同层其余已展开的分组。
        // 事件板块的具体阵营行（level-2）互斥范围限定在同一事件内
        document.addEventListener('click', (e) => {
          if (!e.isTrusted) return; // 忽略程序派发的点击，避免死循环
          const target = e.target;
          if (!(target instanceof Element)) return;
          const group = target.closest(
            '.VPSidebar .VPSidebarItem.level-1.collapsible, .VPSidebar .VPSidebarItem.level-2.collapsible'
          );
          if (!group) return;
          // 点击瞬间 classList 仍是切换前的状态：处于折叠态说明本次点击将展开它
          if (group.classList.contains('collapsed')) {
            animateItems(group, true);
            setTimeout(() => {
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
            }, 0);
          } else {
            // 点击折叠已展开的分组：同样驱动高度过渡
            animateItems(group, false);
          }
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
