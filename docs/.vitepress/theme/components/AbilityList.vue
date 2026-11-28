<script setup>
import { computed } from 'vue';

const props = defineProps({
  // 平铺卡片列表（常规角色）
  abilities: { type: Array, default: () => [] },
  // 分形态分组（如 SCP-2012）：[{ label, desc, items }]
  groups: { type: Array, default: null },
});

// 统一为分段结构渲染：无 groups 时退化为单段，卡片模板只保留一份
const sections = computed(() =>
  props.groups ?? [{ label: null, desc: null, items: props.abilities }]
);
</script>

<template>
  <div class="ability-list">
    <template v-for="(g, gi) in sections" :key="gi">
      <p v-if="g.label" class="ability-group-label">{{ g.label }}</p>
      <p v-if="g.desc" class="ability-group-desc">{{ g.desc }}</p>
      <div v-for="(ab, i) in g.items" :key="gi + '-' + i" class="ability">
        <div class="ability-head">
          <img v-if="ab.icon" :src="ab.icon" :alt="ab.name || '技能图标'" class="ability-icon" loading="lazy">
          <span class="ability-name">{{ ab.name || '未命名技能' }}</span>
          <span class="ability-chips">
            <span v-if="ab.key" class="chip chip-key">快捷键 <b>{{ ab.key }}</b></span>
            <span v-if="ab.rage" class="chip">消耗怒气 {{ ab.rage }}</span>
            <span v-if="ab.uses" class="chip">可用次数 {{ ab.uses }}</span>
            <span v-if="ab.cost" class="chip">消耗点数 {{ ab.cost }}</span>
            <span v-if="ab.hp" class="chip">血量上限 {{ ab.hp }}</span>
            <span v-if="ab.cd" class="chip chip-cd">冷却 {{ ab.cd }}</span>
          </span>
        </div>
        <p v-if="ab.desc" class="ability-desc" v-html="ab.desc"></p>
      </div>
    </template>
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
/* 分形态分组标签：墨色加粗，与物品栏分组标签风格一致 */
.ability-group-label {
  margin: 10px 0 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  letter-spacing: 0.02em;
}
.ability-group-desc {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: var(--vp-c-text-2);
}
.ability-group-label + .ability,
.ability-group-desc + .ability {
  margin-top: 6px;
}
</style>
