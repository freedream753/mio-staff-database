<script setup>
defineProps({
  upgrades: { type: Array, required: true },
});
</script>

<template>
  <div class="upgrade-list">
    <div v-for="(up, i) in upgrades" :key="i" class="upgrade">
      <div class="upgrade-head">
        <img v-if="up.icon" :src="up.icon" :alt="up.name || '升级项图标'" class="upgrade-icon" loading="lazy">
        <span class="upgrade-name">{{ up.name || '未命名升级项' }}</span>
        <span class="upgrade-chips">
          <span v-if="up.key" class="chip chip-key">快捷键 <b>{{ up.key }}</b></span>
          <span v-if="up.cost" class="chip">消耗点数 {{ up.cost }}</span>
          <span v-if="up.hp" class="chip">血量上限 {{ up.hp }}</span>
          <span v-if="up.cd" class="chip chip-cd">冷却 {{ up.cd }}</span>
        </span>
      </div>
      <p v-if="up.desc" class="upgrade-desc" v-html="up.desc"></p>
    </div>
  </div>
</template>

<style scoped>
/* 卡片结构与 AbilityList 保持一致（档案风格：细边框、悬停亮边、无多余装饰） */
.upgrade-list { display: flex; flex-direction: column; gap: 8px; }
.upgrade {
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  padding: 9px 12px;
  background: var(--vp-c-bg);
}
.upgrade:hover {
  border-color: var(--vp-c-text-3);
  background: var(--vp-c-bg-soft);
}
.upgrade-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.upgrade-icon {
  width: 60px;
  height: 60px;
  object-fit: contain;
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  background: var(--vp-c-bg-soft);
  padding: 4px;
  box-sizing: border-box;
}
.upgrade-name {
  font-size: 14.5px;
  font-weight: 800;
  color: var(--vp-c-text-1);
  word-break: break-word;
}
.upgrade-chips {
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
.upgrade-desc {
  margin-top: 6px;
  font-size: 14px;
  color: var(--vp-c-text-2);
  text-align: justify;
  word-break: break-word;
}
</style>
