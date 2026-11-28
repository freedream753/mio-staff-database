import { defineConfig } from 'vitepress';
import { buildSidebar } from '../../scripts/gen-sidebar.mjs';

const REPO = 'freedream753/mio-staff-database';

export default defineConfig({
  lang: 'zh-CN',
  title: 'RXSEND MIO服角色档案库',
  description: '由玩家社区维护的 MIO 服角色档案库',
  lastUpdated: true,
  cleanUrls: true,
  // 迁移期放宽死链检查：旧版备份路径 + 中文编码链接可能产生误报
  ignoreDeadLinks: true,

  head: [['meta', { name: 'theme-color', content: '#202329' }]],

  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      { text: '角色', link: '/factions/SCP' },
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
    sidebar: buildSidebar(),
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
        'RXSEND MIO ARCHIVE · 开放式玩家社区数字档案馆<br>数据整理自游戏实测、RXSEND WIKI 及网络公开资料，更新可能存在延迟，以服务器内实际更新为准',
      copyright:
        '遵循 <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.zh" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a> 协议发布 · <a href="https://github.com/freedream753/mio-staff-database" target="_blank" rel="noopener noreferrer">GitHub 仓库</a> · <a href="/meta/rules.html">Wiki使用条例</a>',
    },
  },
});
