import { defineConfig } from 'vitepress';
import { buildSidebar } from '../../scripts/gen-sidebar.mjs';

const REPO = 'freedream753/mio-staff-database';

// 分板块侧边栏：角色 / 事件 / 物品 / 站务各自独立，页面只挂载所属板块的导航
const charSidebar = buildSidebar('characters');
const eventSidebar = buildSidebar('events');
const itemSidebar = buildSidebar('items');
const metaSidebar = [
  {
    text: '站务中心',
    items: [
      { text: 'Wiki使用条例', link: '/meta/rules' },
      { text: '内容格式指导', link: '/meta/format' },
      { text: '未来开发计划', link: '/meta/roadmap' },
      { text: '站长公告专区', link: '/meta/announcements' },
      { text: '站点页面导航', link: '/meta/navigation' },
      { text: '投稿指南', link: '/guides/contribution' },
    ],
  },
];

export default defineConfig({
  lang: 'zh-CN',
  title: 'RXSEND MIO服 档案库',
  description: '由玩家社区维护的 MIO 服角色档案库',
  lastUpdated: true,
  cleanUrls: true,
  // 迁移期放宽死链检查：旧版备份路径 + 中文编码链接可能产生误报
  // ignoreDeadLinks: true,

  head: [['meta', { name: 'theme-color', content: '#202329' }]],

  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      {
        text: '角色',
        items: [
          { text: '角色档案总览', link: '/characters/' },
          { text: '开局阵营', link: '/characters/#开局阵营' },
          { text: '基金会常规支援', link: '/characters/#基金会常规支援' },
          { text: '未知支援阵营', link: '/characters/#未知支援阵营' },
          { text: '事件支援阵营', link: '/characters/#事件支援阵营' },
          { text: '事件特殊角色', link: '/characters/#事件特殊角色' },
          { text: '5K模式', link: '/characters/#5k模式' },
        ],
      },
      { text: '事件', link: '/events/' },
      { text: '物品', link: '/items/' },
      {
        text: '站务',
        items: [
          { text: 'Wiki使用条例', link: '/meta/rules' },
          { text: '内容格式指导', link: '/meta/format' },
          { text: '未来开发计划', link: '/meta/roadmap' },
          { text: '站长公告专区', link: '/meta/announcements' },
          { text: '站点页面导航', link: '/meta/navigation' },
          { text: '投稿指南', link: '/guides/contribution' },
        ],
      },
      { text: '旧版站点', link: '/legacy/index.html' },
    ],
    sidebar: {
      '/characters/': charSidebar,
      '/factions/': charSidebar,
      '/events/': eventSidebar,
      '/items/': itemSidebar,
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
    docFooter: { prev: '上一名角色', next: '下一名角色' },
    returnToTop: true,
    footer: {
      message:
        '更新可能存在延迟，以服务器内实际更新为准<br>RXSEND MIO服 档案库 · 开放式玩家社区数字档案馆',
      copyright:
        '遵循 <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.zh" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a> 协议发布 · <a href="https://github.com/freedream753/mio-staff-database" target="_blank" rel="noopener noreferrer">GitHub 仓库</a> · <a href="/meta/rules.html">Wiki使用条例</a>',
    },
  },
});
