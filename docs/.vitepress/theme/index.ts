import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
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
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      // 页面切换过渡的触发器（隐藏元素）
      'layout-top': () => h(PageFade),
      // 每个角色页底部渲染「报告错误 / 补充资料」入口
      'doc-footer-before': () => h(ContributeLinks),
    }),
  enhanceApp({ app }) {
    app.component('DossierHeader', DossierHeader);
    app.component('AbilityList', AbilityList);
    app.component('StatGrid', StatGrid);
    app.component('HomeHeroSearch', HomeHeroSearch);
  },
};
