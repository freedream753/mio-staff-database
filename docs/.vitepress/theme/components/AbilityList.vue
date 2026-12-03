<script setup>
import { computed } from 'vue';
import { sanitizeDesc } from '../sanitize-desc.js';
import { imgSize } from '../img-size.js';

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
          <img v-if="ab.icon" :src="ab.icon" :alt="ab.name || '技能图标'" class="ability-icon" v-bind="imgSize(ab.icon)" loading="lazy" decoding="async">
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
        <p v-if="ab.desc" class="ability-desc" v-html="sanitizeDesc(ab.desc)"></p>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 卡片盒 / 图标 / 标签族 / 描述等共享样式抽至 theme/card-list.css 全局维护，
   此处仅保留本组件特有的分组标签规则 */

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
