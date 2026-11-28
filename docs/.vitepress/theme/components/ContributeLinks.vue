<script setup>
import { useData } from 'vitepress';

const { page } = useData();
const REPO = 'freedream753/mio-staff-database';

const title = encodeURIComponent(page.value.title ?? '');
const file = encodeURIComponent(page.value.filePath ?? '');
const errorUrl = `https://github.com/${REPO}/issues/new?template=report-error.yml&title=${title}：内容有误&page=${file}`;
const addUrl = `https://github.com/${REPO}/issues/new?template=supplement.yml&title=${title}：补充资料&page=${file}`;

// 页脚弱化的资料状态标识（原显眼位置的「资料已验证」横幅）
const statusMap = {
  verified: '资料已验证',
  draft: '资料待补充，欢迎提交',
  outdated: '资料可能过期，以服务器内实际为准',
};
const status = statusMap[page.value.frontmatter.status] ?? null;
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
