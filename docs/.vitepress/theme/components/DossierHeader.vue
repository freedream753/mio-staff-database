<script setup>
import { useData } from 'vitepress';

const { page } = useData();
const fm = page.value.frontmatter;

const statusMap = {
  verified: { cls: 'ok', icon: '✅', text: '资料已验证' },
  draft: { cls: 'warn', icon: '⚠️', text: '本页待补充，欢迎通过页面底部「补充资料」提交' },
  outdated: { cls: 'stale', icon: '🔄', text: '版本可能过期，以服务器内实际更新为准' },
};
const st = statusMap[fm.status] ?? statusMap.draft;

const badges = [
  ['等级', fm.level],
  ['阵营', fm.factionLabel],
  ['角色类型', fm.roleType],
  ['项目等级', fm.scpClass],
].filter(([, v]) => v !== undefined && v !== null && v !== '');
</script>

<template>
  <div class="dossier">
    <div v-if="st" class="dossier-status" :class="st.cls">
      <span>{{ st.icon }} {{ st.text }}</span>
    </div>

    <header class="dossier-header">
      <div class="dossier-top">
        <span v-if="fm.mode" class="chip-mode">{{ fm.mode }}</span>
      </div>
      <h1 class="dossier-name">{{ fm.name }}</h1>
      <div class="dossier-badges">
        <span v-for="[k, v] in badges" :key="k" class="badge"><i>{{ k }}</i><b>{{ v }}</b></span>
      </div>
    </header>

    <figure v-if="fm.image" class="dossier-portrait">
      <img :src="fm.image" :alt="fm.name" loading="lazy">
    </figure>
  </div>
</template>

<style scoped>
.dossier-status {
  font-size: 13px;
  padding: 8px 14px;
  border-radius: 2px;
  margin-bottom: 12px;
  border: 1px solid;
}
.dossier-status.ok { color: #1a7f37; border-color: #1a7f37; background: rgba(26, 127, 55, 0.08); }
.dossier-status.warn { color: #9a6700; border-color: #9a6700; background: rgba(154, 103, 0, 0.08); }
.dossier-status.stale { color: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }

.dossier-header {
  border-bottom: 2px solid var(--vp-c-text-1);
  padding: 10px 0 14px;
  margin-bottom: 16px;
}
.dossier-top { margin-bottom: 6px; }
.chip-mode {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 2px;
  letter-spacing: 0.04em;
  background: var(--vp-c-text-2);
  color: var(--vp-c-bg);
}
.dossier-name {
  font-size: 32px !important;
  line-height: 1.2;
  margin: 4px 0 12px !important;
  border: none !important;
  padding: 0 !important;
}
.dossier-badges { display: flex; flex-wrap: wrap; gap: 10px 18px; }
.badge { display: inline-flex; align-items: baseline; gap: 6px; }
.badge i {
  font-style: normal;
  font-size: 11px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.12em;
}
.badge b {
  font-family: var(--vp-font-family-mono);
  font-size: 15px;
  font-weight: 800;
  color: var(--vp-c-text-1);
}
.dossier-portrait { margin: 0 0 20px; text-align: center; }
.dossier-portrait img {
  max-width: 100%;
  max-height: 360px;
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
}
</style>
