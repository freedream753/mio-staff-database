<script setup>
defineProps({
  stats: { type: Object, required: true },
});
</script>

<template>
  <div class="stat-grid">
    <div v-for="(v, k) in stats" :key="k" class="stat">
      <span class="stat-k">{{ k }}</span>
      <span class="stat-v">{{ v }}</span>
    </div>
  </div>
</template>

<style scoped>
/* 完全复刻旧站 .stat-grid / .stat 卡片标准 */
.stat-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.stat {
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  padding: 6px 10px;
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex: 1 1 130px;
  min-width: 0;
  box-sizing: border-box;
}
.stat:hover { border-color: var(--vp-c-text-3); }
.stat-k {
  font-size: 12px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.08em;
}
.stat-v {
  font-family: var(--vp-font-family-mono);
  font-size: 15px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  word-break: break-word;
}
</style>
