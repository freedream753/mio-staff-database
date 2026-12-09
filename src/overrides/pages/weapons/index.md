---
layout: page
---

<!-- 旧地址兜底（站务指定）：武器展示页已迁移为 /weapons.html（纯静态页，脱离框架）。
     /weapons/ 不再是有效路由，挂载后整页重定向；客户端脚本不可用时显示手动链接。
     注意：docs/weapons 目录重建时会被整体清空，本页必须放在 src/overrides/pages/ 镜像路径下 -->

<script setup>
import { onMounted } from 'vue';

onMounted(() => {
  location.replace('/weapons.html');
});
</script>

<div style="padding: 2rem 0;">

正在跳转至武器展示页……若未自动跳转，请点击 [武器展示页](/weapons.html)。

</div>
