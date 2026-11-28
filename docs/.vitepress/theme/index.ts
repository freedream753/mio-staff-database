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
      onMounted(() => {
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
