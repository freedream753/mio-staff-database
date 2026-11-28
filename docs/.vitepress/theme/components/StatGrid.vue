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
.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 10px;
}
.stat {
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.stat-k {
  font-size: 11px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.12em;
}
.stat-v {
  font-family: var(--vp-font-family-mono);
  font-size: 15px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  word-break: break-all;
}
</style>
