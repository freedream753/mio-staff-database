<script setup>
// 页面切换过渡：仅在路由路径真实变化（页面导航）时重放内容区淡入动画。
// 不使用 onContentUpdated——VitePress 把该钩子挂在页面组件的每次重渲染上
// （Content.js 的 onVnodeUpdated），页面内任意交互状态变化都会触发，
// 导致点击首页更新日志折叠时整个正文重播淡入（视觉上像整页重载）。
// 仅操作透明度，不使用 transform，因此不会影响固定定位的侧边栏与导航栏。
import { nextTick, onMounted, watch } from 'vue';
import { useRoute } from 'vitepress';

function play() {
  const el = document.querySelector('.VPContent');
  if (!el) return;
  el.classList.remove('page-enter');
  void el.offsetWidth; // 强制回流，确保动画可重复触发
  el.classList.add('page-enter');
}

const route = useRoute();
watch(
  () => route.path,
  () => nextTick(play)
);
onMounted(play);
</script>

<template>
  <span aria-hidden="true" class="page-fade-anchor"></span>
</template>

<style scoped>
.page-fade-anchor {
  display: none;
}
</style>
