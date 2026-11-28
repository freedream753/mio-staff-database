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
        <span class="ability-chips">
          <span v-if="ab.key" class="chip chip-key">快捷键 <b>{{ ab.key }}</b></span>
          <span v-if="ab.cost" class="chip">消耗点数 {{ ab.cost }}</span>
          <span v-if="ab.hp" class="chip">血量上限 {{ ab.hp }}</span>
          <span v-if="ab.cd" class="chip chip-cd">冷却 {{ ab.cd }}</span>
        </span>
      </div>
      <p v-if="ab.desc" class="ability-desc" v-html="ab.desc"></p>
    </div>
  </div>
</template>

<style scoped>
/* 完全复刻旧站 .ability 卡片标准 */
.ability-list { display: flex; flex-direction: column; gap: 8px; }
.ability {
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  padding: 9px 12px;
  background: var(--vp-c-bg);
}
.ability:hover {
  border-color: var(--vp-c-text-3);
  background: var(--vp-c-bg-soft);
}
.ability-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
/* 旧站技能图例 60px 标准 */
.ability-icon {
  width: 60px;
  height: 60px;
  object-fit: contain;
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  background: var(--vp-c-bg-soft);
  padding: 4px;
  box-sizing: border-box;
}
.ability-name {
  font-size: 14.5px;
  font-weight: 800;
  color: var(--vp-c-text-1);
  word-break: break-word;
}
.ability-chips {
  margin-left: auto;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  align-items: center;
}
.chip {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 2px;
  letter-spacing: 0.04em;
  border: 1px solid var(--vp-c-border);
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  white-space: nowrap;
}
/* 旧站 .chip-key / .chip-cd 配色 */
.chip-key {
  border-color: var(--vp-c-text-2);
  color: var(--vp-c-text-2);
  background: transparent;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.chip-key b {
  font-weight: 800;
  min-width: 1.2em;
  text-align: center;
  color: var(--vp-c-text-1);
}
.chip-cd {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  background: transparent;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.ability-desc {
  margin-top: 6px;
  font-size: 14px;
  color: var(--vp-c-text-2);
  text-align: justify;
  word-break: break-word;
}
</style>
