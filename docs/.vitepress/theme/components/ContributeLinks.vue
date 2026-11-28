<script setup>
import { useData } from 'vitepress';

const { page } = useData();
const REPO = 'freedream753/mio-staff-database';

const title = encodeURIComponent(page.value.title ?? '');
const file = encodeURIComponent(page.value.filePath ?? '');
const errorUrl = `https://github.com/${REPO}/issues/new?template=report-error.yml&title=${title}：内容有误&page=${file}`;
const addUrl = `https://github.com/${REPO}/issues/new?template=supplement.yml&title=${title}：补充资料&page=${file}`;
</script>

<template>
  <div class="contrib-links">
    <a :href="errorUrl" target="_blank" rel="noopener">🐛 报告错误</a>
    <a :href="addUrl" target="_blank" rel="noopener">📝 补充资料</a>
    <span class="contrib-note">不会 Git？点上面的链接提 Issue 即可，由维护者代为修改</span>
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
.contrib-note { color: var(--vp-c-text-3); font-size: 12px; }
</style>
