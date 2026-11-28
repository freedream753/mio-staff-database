<script setup>
defineProps({
  abilities: { type: Array, required: true },
});
</script>

<template>
  <div class="ability-list">
    <div v-for="(ab, i) in abilities" :key="i" class="ability">
      <div class="ability-head">
        <img v-if="ab.icon" :src="ab.icon" :alt="ab.name || '技能图标'" class="ability-icon" loading="lazy">
        <span class="ability-name">{{ ab.name || '未命名技能' }}</span>
        <span v-if="ab.key" class="chip-key">{{ ab.key }}</span>
        <span v-if="ab.cd" class="chip-cd">冷却 {{ ab.cd }}</span>
      </div>
      <p v-if="ab.desc" class="ability-desc">{{ ab.desc }}</p>
    </div>
  </div>
</template>

<style scoped>
.ability-list { display: flex; flex-direction: column; gap: 10px; }
.ability {
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  padding: 10px 14px;
  background: var(--vp-c-bg-soft);
}
.ability-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 4px;
}
.ability-icon {
  width: 36px;
  height: 36px;
  object-fit: cover;
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  background: var(--vp-c-bg);
}
.ability-name { font-weight: 700; }
.chip-key {
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  padding: 2px 7px;
  border-radius: 2px;
  border: 1px solid var(--vp-c-text-2);
  color: var(--vp-c-text-2);
  white-space: nowrap;
}
.chip-cd {
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 2px;
  border: 1px solid var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  white-space: nowrap;
}
.ability-desc { margin: 0; font-size: 14px; color: var(--vp-c-text-2); }
</style>
