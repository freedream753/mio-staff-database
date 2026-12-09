import { defineConfig } from 'vitepress';
import { buildSidebar, buildFactionNav } from '../../scripts/gen-sidebar.mjs';

const REPO = 'freedream753/mio-staff-database';

// 站务板块条目（nav 下拉与 metaSidebar 共用一份，增删页面只需改此处）
const META_ITEMS = [
  { text: 'Wiki使用条例', link: '/meta/rules' },
  { text: '内容格式指导', link: '/meta/format' },
  { text: '未来开发计划', link: '/meta/roadmap' },
  { text: '更新日志', link: '/meta/announcements' },
  { text: '站点页面导航', link: '/meta/navigation' },
  { text: '投稿指南', link: '/guides/contribution' },
];

// 分板块侧边栏：角色 / 5K / 事件 / 物品 / 武器 / 站务各自独立，页面只挂载所属板块的导航
const charSidebar = buildSidebar('characters');
const fivekSidebar = buildSidebar('5k');
const eventSidebar = buildSidebar('events');
const itemSidebar = buildSidebar('items');
const weaponSidebar = buildSidebar('weapons');
const metaSidebar = [
  {
    text: '站务中心',
    items: META_ITEMS,
  },
];

export default defineConfig({
  lang: 'zh-CN',
  title: 'RXSEND MIO服 档案库',
  description: '由玩家社区维护的 MIO 服角色档案库',
  lastUpdated: true,
  cleanUrls: true,

  // 武器图鉴页为 public 直出的独立静态页（脱离 VitePress 框架，站务指定），
  // 不参与 md 路由生成，站内指向 /weapons.html 的链接在此豁免死链检测
  ignoreDeadLinks: [/^\/weapons\.html$/],
  // 迁移期放宽死链检查：旧版备份路径 + 中文编码链接可能产生误报
  // ignoreDeadLinks: true,

  head: [
    ['meta', { name: 'theme-color', content: '#202329' }],
    ['link', { rel: 'icon', href: '/favicon.ico', sizes: '48x48' }],
    ['link', { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' }],
    ['link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' }],
    ['link', { rel: 'icon', type: 'image/png', sizes: '96x96', href: '/favicon-96x96.png' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['link', { rel: 'manifest', href: '/site.webmanifest' }],
  ],

  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      {
        // 主选项点击直达角色集成页（跳转逻辑在 theme/index.ts 中拦截实现）；
        // 下拉展示 6 个大分类，点击直达该分类下第一个阵营总览页（/factions/<阵营>）
        text: '角色',
        items: [
          ...buildFactionNav(),
        ],
      },
      { text: '5K', link: '/5k/' },
      { text: '事件', link: '/events/' },
      { text: '武器', link: '/weapons.html' },
      { text: '物品', link: '/items/' },
      {
        text: '站务',
        items: [...META_ITEMS],
      },
    ],
    sidebar: {
      '/5k/': fivekSidebar,
      '/characters/': charSidebar,
      '/factions/': charSidebar,
      '/events/': eventSidebar,
      '/items/': itemSidebar,
      '/weapons/': weaponSidebar,
      '/meta/': metaSidebar,
      '/guides/': metaSidebar,
    },
    search: {
      provider: 'local',
      options: {
        translations: {
          search: { placeholder: '搜索角色 / 技能 / 阵营…' },
        },
      },
    },
    outline: { level: [2, 3], label: '本页目录' },
    editLink: {
      pattern: `https://github.com/${REPO}/edit/main/docs/:path`,
      text: '在 GitHub 上编辑此页',
    },
    lastUpdated: { text: '最后更新' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    returnToTop: true,
    footer: {
      message:
        '更新可能存在延迟，以服务器内实际更新为准<br>RXSEND MIO服 档案库 · 开放式玩家社区数字档案馆',
      copyright:
        `遵循 <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.zh" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a> 协议发布 · <a href="https://github.com/${REPO}" target="_blank" rel="noopener noreferrer">GitHub 仓库</a> · <a href="/meta/rules">Wiki使用条例</a>`,
    },
  },
});
