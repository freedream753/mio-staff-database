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

export default {
  extends: DefaultTheme,
  Layout: () =>
    h(DefaultTheme.Layout, null, {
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
