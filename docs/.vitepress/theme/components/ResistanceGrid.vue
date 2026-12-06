<script setup>
// 抗性专用组件（站务指定）：单容器四格分区，扁平纯色样式（无渐变/投影/立体效果）。
// parts 形如 {"头部":"50%","躯干":"30%","手臂":"20%","腿部":"20%"}
// 复合描述（“胸腹30%，装备部位20%”“左臂20%，右臂10%”）拆分为多条子行，
// 每条独立比例条；单一百分比（“50%”）为单条显示
import { computed } from 'vue';

const props = defineProps({
  label: { type: String, default: '抗性' },
  parts: { type: Object, required: true },
});

/* 解析为分段：按中英文逗号拆分，每段提取「子标签 + 百分比」；
   无法解析出百分比的段原样保留（pct 为 null，不渲染比例条） */
function parseSegs(v) {
  return String(v)
    .split(/[，,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /^(.*?)(\d+(?:\.\d+)?)\s*%$/.exec(s);
      if (!m) return { sub: null, text: s, pct: null };
      const sub = m[1].trim() || null;
      const p = Math.max(0, Math.min(100, parseFloat(m[2])));
      return { sub, text: `${p}%`, pct: p };
    });
}

const entries = computed(() => Object.entries(props.parts).map(([k, v]) => ({ k, segs: parseSegs(v) })));
</script>

<template>
  <div class="res-block">
    <div class="res-label">{{ label }}</div>
    <div class="res-row">
      <div v-for="cell in entries" :key="cell.k" class="res-cell">
        <span class="res-k">{{ cell.k }}</span>
        <template v-if="cell.segs.length > 1">
          <span v-for="(s, i) in cell.segs" :key="i" class="res-sub">
            <span v-if="s.sub" class="res-sub-label">{{ s.sub }}</span>
            <span class="res-v">{{ s.text }}</span>
            <span v-if="s.pct !== null" class="res-bar"><span class="res-bar-fill" :style="{ width: s.pct + '%' }"></span></span>
          </span>
        </template>
        <template v-else>
          <span class="res-v">{{ cell.segs[0].text }}</span>
          <span v-if="cell.segs[0].pct !== null" class="res-bar"><span class="res-bar-fill" :style="{ width: cell.segs[0].pct + '%' }"></span></span>
        </template>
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
  /* 行内出现复合值子行时格子会被撑高，其余单值格子内容垂直居中（站务指定） */
  justify-content: center;
  gap: 2px;
  padding: 8px 6px 10px;
  min-width: 0;
}
.res-cell + .res-cell {
  border-left: 1px solid var(--vp-c-border);
}
/* 复合值多子行时行间距略放宽 */
.res-cell:has(.res-sub) {
  gap: 6px;
}
.res-k {
  font-size: 12px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.08em;
}
/* 复合值子标签（胸腹/装备部位/左臂/右臂等） */
.res-sub {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.res-sub-label {
  font-size: 11px;
  color: var(--vp-c-text-3);
  letter-spacing: 0.05em;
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
