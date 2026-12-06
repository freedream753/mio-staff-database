<script setup>
// 抗性专用组件（站务指定）：单容器四格分区，扁平纯色样式（无渐变/投影/立体效果）。
// parts 形如 {"头部":"50%","躯干":"30%","手臂":"20%","腿部":"20%"}
// 值为单一百分比时渲染扁平比例条；复合描述（如“左臂20%，右臂10%”）不渲染比例条
import { computed } from 'vue';

const props = defineProps({
  label: { type: String, default: '抗性' },
  parts: { type: Object, required: true },
});

const entries = computed(() => Object.entries(props.parts));
const pct = (v) => {
  const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(String(v).trim());
  return m ? Math.max(0, Math.min(100, parseFloat(m[1]))) : null;
};
</script>

<template>
  <div class="res-block">
    <div class="res-label">{{ label }}</div>
    <div class="res-row">
      <div v-for="[k, v] in entries" :key="k" class="res-cell">
        <span class="res-k">{{ k }}</span>
        <span class="res-v">{{ v }}</span>
        <span v-if="pct(v) !== null" class="res-bar"><span class="res-bar-fill" :style="{ width: pct(v) + '%' }"></span></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.res-block {
  border: 1px solid var(--vp-c-border);
  border-radius: 2px;
  background: var(--vp-c-bg);
  overflow: hidden;
  /* 与上方属性卡片保持同宽（站务指定）：撑满文档内容宽度，不再限宽 */
  width: 100%;
  box-sizing: border-box;
  /* 上方 StatGrid 为 HTML 块元素无外边距，用 8px 与属性卡片行距对齐 */
  margin-top: 8px;
}
.res-block:hover {
  /* 与属性卡片一致：悬停时边框提亮（过渡由 dossier.css 统一提供） */
  border-color: var(--vp-c-text-3);
}
.res-label {
  font-size: 12px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.08em;
  padding: 6px 10px;
  border-bottom: 1px solid var(--vp-c-border);
}
.res-row {
  display: flex;
}
.res-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 6px 10px;
  min-width: 0;
}
.res-cell + .res-cell {
  border-left: 1px solid var(--vp-c-border);
}
.res-k {
  font-size: 12px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.08em;
}
.res-v {
  font-family: var(--vp-font-family-mono);
  font-size: 15px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  white-space: nowrap;
}
/* 扁平比例条：3px 纯色填充，无圆角装饰 */
.res-bar {
  width: 72px;
  max-width: 100%;
  height: 3px;
  background: var(--vp-c-divider);
  margin-top: 3px;
}
.res-bar-fill {
  display: block;
  height: 100%;
  background: var(--vp-c-text-2);
}
</style>
