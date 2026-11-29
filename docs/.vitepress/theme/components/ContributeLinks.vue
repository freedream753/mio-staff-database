<script setup>
import { computed } from 'vue';
import { useData } from 'vitepress';

const { page } = useData();
const REPO = 'freedream753/mio-staff-database';

// 全部走 computed：本组件挂在 Layout 的 doc-footer-before 槽位，实例跨路由复用，
// setup 只执行一次；一次性读取 page.value 会得到首次挂载页的数据，
// SPA 跳转后「报告错误 / 补充资料」的工单预填标题与 page 参数将指向过期页面
const title = computed(() => {
  // 角色页 frontmatter 只有 name 没有 title，预填标题按 name → title 回退
  const raw = page.value.frontmatter.name ?? page.value.title ?? '';
  return encodeURIComponent(String(raw));
});
const file = computed(() => encodeURIComponent(page.value.filePath ?? ''));
const errorUrl = computed(
  () => `https://github.com/${REPO}/issues/new?template=report-error.yml&title=${title.value}：内容有误&page=${file.value}`
);
const addUrl = computed(
  () => `https://github.com/${REPO}/issues/new?template=supplement.yml&title=${title.value}：补充资料&page=${file.value}`
);

// 页脚弱化的资料状态标识（原显眼位置的「资料已验证」横幅）
const statusMap = {
  verified: '资料已验证',
  draft: '资料待补充，欢迎提交',
  outdated: '资料可能过期，以服务器内实际为准',
};
const status = computed(() => statusMap[page.value.frontmatter.status] ?? null);
</script>

<template>
  <div class="contrib-links">
    <a :href="errorUrl" target="_blank" rel="noopener">报告错误</a>
    <a :href="addUrl" target="_blank" rel="noopener">补充资料</a>
    <span v-if="status" class="contrib-status">{{ status }}</span>
    <span class="contrib-note">不会 Git？点上面的链接提交工单即可，由维护者代为修改</span>
  </div>
</template>

<style scoped>
.contrib-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding-top: 14px;
  margin-top: 14px;
  border-top: 1px dashed var(--vp-c-border);
  font-size: 13px;
}
.contrib-links a {
  color: var(--vp-c-brand-1);
  text-decoration: none;
  font-weight: 600;
}
.contrib-links a:hover { text-decoration: underline; }
/* 资料状态：弱化显示，仅作为页脚附注 */
.contrib-status {
  font-size: 12px;
  color: var(--vp-c-text-3);
  padding: 1px 8px;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--radius-tag);
}
.contrib-note { color: var(--vp-c-text-3); font-size: 12px; }
</style>
