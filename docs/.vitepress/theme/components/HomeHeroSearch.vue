<script setup>
// 首页 Hero 搜索框：点击唤起导航栏的本地搜索弹窗（VitePress local search）
function openSearch() {
  const btn = document.querySelector('#local-search button');
  if (btn) btn.click();
}
</script>

<template>
  <button class="home-search" type="button" aria-label="搜索档案" @click="openSearch">
    <svg class="home-search-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
    <span class="home-search-text">搜索角色 / 技能 / 事件 / 物品…</span>
    <span class="home-search-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span>
  </button>
</template>

<style scoped>
.home-search {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 46px;
  padding: 0 14px 0 16px;
  min-width: 300px;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--radius-control);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-3);
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.2s ease, color 0.2s ease, background-color 0.2s ease;
}
.home-search:hover {
  border-color: var(--vp-c-text-3);
  color: var(--vp-c-text-2);
}
.home-search-icon {
  flex: none;
}
.home-search-text {
  flex: 1;
}
.home-search-keys {
  display: inline-flex;
  gap: 4px;
}
.home-search-keys kbd {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  line-height: 1;
  padding: 4px 5px;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--radius-tag);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-3);
}
@media (max-width: 640px) {
  .home-search {
    width: 100%;
    min-width: 0;
  }
  .home-search-keys {
    display: none;
  }
}
</style>
