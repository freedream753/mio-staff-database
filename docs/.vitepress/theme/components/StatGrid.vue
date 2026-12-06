<script setup>
defineProps({
  stats: { type: Object, required: true },
  label: { type: String, default: '' },
});
</script>

<template>
  <div class="stat-block">
    <div v-if="label" class="stat-block-label">{{ label }}</div>
    <div class="stat-grid">
      <div v-for="(v, k) in stats" :key="k" class="stat">
        <span class="stat-k">{{ k }}</span>
        <span class="stat-v">{{ v }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 分组标签（站务指定：抗性等分组名），不使用 Markdown 粗体行以避开审计的装备分组标签守护 */
.stat-block-label {
  font-size: 12px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.08em;
  margin-bottom: 4px;
}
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
