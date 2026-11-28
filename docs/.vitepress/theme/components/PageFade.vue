<script setup>
// 页面切换过渡：监听内容更新（路由切换 / 首次挂载），
// 重新触发内容区的淡入动画。仅操作透明度，不使用 transform，
// 因此不会影响固定定位的侧边栏与导航栏。
import { onMounted } from 'vue';
import { onContentUpdated } from 'vitepress';

function play() {
  const el = document.querySelector('.VPContent');
  if (!el) return;
  el.classList.remove('page-enter');
  void el.offsetWidth; // 强制回流，确保动画可重复触发
  el.classList.add('page-enter');
}

onMounted(play);
onContentUpdated(play);
</script>

<template>
  <span aria-hidden="true" class="page-fade-anchor"></span>
</template>

<style scoped>
.page-fade-anchor {
  display: none;
}
</style>
