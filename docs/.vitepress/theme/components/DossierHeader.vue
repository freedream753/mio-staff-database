<script setup>
import { useData } from 'vitepress';
import { imgSize } from '../img-size.js';

const { page } = useData();
const fm = page.value.frontmatter;

// 徽章四色体系，与旧站 styles.css 的 .badge-lv/-fac/-role/-scp 一致
const badges = [
  { key: '等级', value: fm.level, cls: 'badge-lv' },
  { key: '阵营', value: fm.factionLabel, cls: 'badge-fac' },
  { key: '角色类型', value: fm.roleType, cls: 'badge-role' },
  { key: '项目等级', value: fm.scpClass, cls: 'badge-scp' },
].filter((b) => b.value);
</script>

<template>
  <div class="dossier">
    <header class="dossier-header">
      <div class="dossier-top">
        <span v-if="fm.mode" class="chip chip-mode">{{ fm.mode }}</span>
        <!-- 阵营标识：仅使用阵营图标根目录的 5K 规格图标；无匹配图标时保留维护印章。
             首屏大图：eager + fetchpriority=high 提升 LCP，宽高属性消除右上角浮动区抖动 -->
        <img v-if="fm.icon" class="emblem" :src="fm.icon" :alt="`${fm.factionLabel} 阵营标识`" v-bind="imgSize(fm.icon)" fetchpriority="high" decoding="async">
        <span v-else class="stamp">第三方<br>维护</span>
      </div>
      <h1 class="dossier-name">{{ fm.name }}</h1>
      <div class="dossier-badges">
        <span v-for="b in badges" :key="b.key" class="badge" :class="b.cls">
          <i>{{ b.key }}</i><b>{{ b.value }}</b>
        </span>
      </div>
    </header>

    <figure v-if="fm.image" class="dossier-portrait">
      <img :src="fm.image" :alt="fm.name" v-bind="imgSize(fm.image)" fetchpriority="high" decoding="async">
    </figure>
  </div>
</template>

<style scoped>
/* 阵营标识：绝对定位盖印在档案头右上角，不占据版式行空间 */
.emblem {
  position: absolute;
  top: 0;
  right: 0;
  width: 96px;
  height: 96px;
  object-fit: contain;
}

/* 旧站 .doc-header：2px 实线下边框；relative 用于右上角盖印阵营标识。
   右侧预留标识宽度（96px + 16px 间距），避免窄比例下名称/徽章延伸到标识下方被遮挡 */
.dossier-header {
  position: relative;
  border-bottom: 2px solid var(--vp-c-text-1);
  padding: 10px 112px 14px 0;
  margin-bottom: 16px;
}
.dossier-top {
  display: flex;
  align-items: flex-start;
  margin-bottom: 6px;
}
/* 旧站 .chip / .chip-mode */
.chip {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  padding: 3px 10px;
  border-radius: var(--radius-tag);
  letter-spacing: 0.04em;
  border: 1px solid var(--vp-c-border);
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  white-space: nowrap;
}
.chip-mode {
  background: var(--vp-c-text-2);
  border-color: var(--vp-c-text-2);
  color: var(--vp-c-bg);
}
/* 旧站 .stamp：旋转印章 + stampIn 入场 */
.stamp {
  position: absolute;
  top: 0;
  right: 0;
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
  color: var(--mio-red);
  border: 2px solid var(--mio-red);
  padding: 6px 10px;
  border-radius: var(--radius-tag);
  letter-spacing: 0.1em;
  line-height: 1.4;
  transform: rotate(-4deg);
  animation: mio-stampIn 0.55s 0.4s cubic-bezier(0.19, 1, 0.22, 1) both;
}
.dossier-name {
  font-size: 34px !important;
  line-height: 1.2;
  margin: 4px 0 12px !important;
  border: none !important;
  padding: 0 !important;
}
/* 旧站 .badge 四色体系 */
.dossier-badges { display: flex; flex-wrap: wrap; gap: 10px 12px; }
.badge {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  padding: 4px 12px;
  border-radius: var(--radius-tag);
  line-height: 1.3;
}
.badge i {
  font-style: normal;
  font-size: 10.5px;
  opacity: 0.75;
  letter-spacing: 0.08em;
}
.badge b {
  font-family: var(--vp-font-family-mono);
  font-size: 15px;
  font-weight: 800;
  word-break: break-all;
}
.badge-lv { background: var(--mio-red); color: #fff; }
.badge-lv i { opacity: 0.85; }
.badge-fac { background: var(--vp-c-text-1); color: var(--vp-c-bg); }
.badge-role { background: var(--vp-c-bg); border: 1px solid var(--vp-c-text-1); color: var(--vp-c-text-1); }
.badge-scp { background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-border); color: var(--vp-c-text-1); }

/* 窄屏下同步缩小标识与预留宽度，避免标识挤占过多正文宽度 */
@media (max-width: 560px) {
  .emblem {
    width: 64px;
    height: 64px;
  }
  .dossier-header {
    padding-right: 80px;
  }
}

/* 旧站 .portrait：居中、max-height 300px、contain */
.dossier-portrait { margin: 0 0 20px; text-align: center; }
.dossier-portrait img {
  margin: auto;
  max-width: 100%;
  max-height: 300px;
  object-fit: contain;
  display: block;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--radius-control);
}
</style>
