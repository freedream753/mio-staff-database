<script setup>
import { sanitizeDesc } from '../sanitize-desc.js';
import { imgSize } from '../img-size.js';

defineProps({
  upgrades: { type: Array, required: true },
});
</script>

<template>
  <div class="upgrade-list">
    <div v-for="(up, i) in upgrades" :key="i" class="upgrade">
      <div class="upgrade-head">
        <img v-if="up.icon" :src="up.icon" :alt="up.name || '升级项图标'" class="upgrade-icon" v-bind="imgSize(up.icon)" loading="lazy" decoding="async">
        <span class="upgrade-name">{{ up.name || '未命名升级项' }}</span>
        <span class="upgrade-chips">
          <span v-if="up.key" class="chip chip-key">快捷键 <b>{{ up.key }}</b></span>
          <span v-if="up.cost" class="chip">消耗点数 {{ up.cost }}</span>
          <span v-if="up.hp" class="chip">血量上限 {{ up.hp }}</span>
          <span v-if="up.cd" class="chip chip-cd">冷却 {{ up.cd }}</span>
        </span>
      </div>
      <p v-if="up.desc" class="upgrade-desc" v-html="sanitizeDesc(up.desc)"></p>
    </div>
  </div>
</template>

<style scoped>
/* 卡片盒 / 图标 / 标签族 / 描述等共享样式抽至 theme/card-list.css 全局维护，
   本组件无特有规则 */
</style>
