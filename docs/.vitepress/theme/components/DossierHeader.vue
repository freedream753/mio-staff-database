<script setup>
import { useData } from 'vitepress';

const { page } = useData();
const fm = page.value.frontmatter;

const statusMap = {
  verified: { cls: 'ok', text: '资料已验证' },
  draft: { cls: 'warn', text: '本页待补充，欢迎通过页面底部「补充资料」提交' },
  outdated: { cls: 'stale', text: '版本可能过期，以服务器内实际更新为准' },
};
const st = statusMap[fm.status] ?? statusMap.draft;

// 徽章四色体系，与旧站 styles.css 的 .badge-lv/-fac/-role/-scp 一致
const badges = [
  { key: '等级', value: fm.level, cls: 'badge-lv' },
  { key: '阵营', value: fm.factionLabel, cls: 'badge-fac' },
  { key: '角色类型', value: fm.roleType, cls: 'badge-role' },
  { key: '项目等级', value: fm.scpClass, cls: 'badge-scp' },
].filter((b) => b.value);
</script>

<template>
  <div class="dossier">
    <div v-if="st" class="dossier-status" :class="st.cls">
      <span>{{ st.text }}</span>
    </div>

    <header class="dossier-header">
      <div class="dossier-top">
        <span v-if="fm.mode" class="chip chip-mode">{{ fm.mode }}</span>
        <span class="stamp">第三方<br>维护</span>
      </div>
      <h1 class="dossier-name">{{ fm.name }}</h1>
      <div class="dossier-badges">
        <span v-for="b in badges" :key="b.key" class="badge" :class="b.cls">
          <i>{{ b.key }}</i><b>{{ b.value }}</b>
        </span>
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
  border-radius: var(--radius-control);
  margin-bottom: 12px;
  border: 1px solid;
}
.dossier-status.ok { color: #1a7f37; border-color: #1a7f37; background: rgba(26, 127, 55, 0.08); }
.dossier-status.warn { color: #9a6700; border-color: #9a6700; background: rgba(154, 103, 0, 0.08); }
.dossier-status.stale { color: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }

/* 旧站 .doc-header：2px 实线下边框 */
.dossier-header {
  border-bottom: 2px solid var(--vp-c-text-1);
  padding: 10px 0 14px;
  margin-bottom: 16px;
}
.dossier-top {
  display: flex;
  align-items: flex-start;
  margin-bottom: 6px;
}
/* 旧站 .chip / .chip-mode */
.chip {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  padding: 3px 10px;
  border-radius: var(--radius-tag);
  letter-spacing: 0.04em;
  border: 1px solid var(--vp-c-border);
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  white-space: nowrap;
}
.chip-mode {
  background: var(--vp-c-text-2);
  border-color: var(--vp-c-text-2);
  color: var(--vp-c-bg);
}
/* 旧站 .stamp：旋转印章 + stampIn 入场 */
.stamp {
  margin-left: auto;
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
  color: var(--mio-red);
  border: 2px solid var(--mio-red);
  padding: 6px 10px;
  border-radius: var(--radius-tag);
  letter-spacing: 0.1em;
  line-height: 1.4;
  transform: rotate(-4deg);
  animation: mio-stampIn 0.55s 0.4s cubic-bezier(0.19, 1, 0.22, 1) both;
}
.dossier-name {
  font-size: 34px !important;
  line-height: 1.2;
  margin: 4px 0 12px !important;
  border: none !important;
  padding: 0 !important;
}
/* 旧站 .badge 四色体系 */
.dossier-badges { display: flex; flex-wrap: wrap; gap: 10px 12px; }
.badge {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  padding: 4px 12px;
  border-radius: var(--radius-tag);
  line-height: 1.3;
}
.badge i {
  font-style: normal;
  font-size: 10.5px;
  opacity: 0.75;
  letter-spacing: 0.08em;
}
.badge b {
  font-family: var(--vp-font-family-mono);
  font-size: 15px;
  font-weight: 800;
  word-break: break-all;
}
.badge-lv { background: var(--mio-red); color: #fff; }
.badge-lv i { opacity: 0.85; }
.badge-fac { background: var(--vp-c-text-1); color: var(--vp-c-bg); }
.badge-role { background: var(--vp-c-bg); border: 1px solid var(--vp-c-text-1); color: var(--vp-c-text-1); }
.badge-scp { background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-border); color: var(--vp-c-text-1); }

/* 旧站 .portrait：居中、max-height 300px、contain */
.dossier-portrait { margin: 0 0 20px; text-align: center; }
.dossier-portrait img {
  margin: auto;
  max-width: 100%;
  max-height: 300px;
  object-fit: contain;
  display: block;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--radius-control);
}
</style>
