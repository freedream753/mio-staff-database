<script setup>
// 更新日志数据：由 scripts/gen-changelog.mjs 在构建前从 git 提交历史生成
// （仅保留改动过 src/ 源数据的提交：报告错误、新增角色、数据修正等内容更改）
import changelog from '../.vitepress/generated/changelog.json'
</script>

# 更新日志

站点内容更改记录（报告错误、新增角色、数据修正等），由仓库提交自动生成，按时间倒序排列。

<div class="home-tl meta-changelog">
  <div v-for="(item, i) in changelog" :key="i" class="home-tl-item">
    <span class="home-tl-meta">
      <span class="home-tl-date">{{ item.date }}</span>
      <span class="home-tl-tag">{{ item.tag }}</span>
    </span>
    <span class="home-tl-body">
      <span class="home-tl-title">{{ item.fullTitle || item.title }}</span>
      <span class="home-tl-text is-open"><span class="home-tl-text-inner">{{ item.detail }}<span v-if="item.links.length" class="home-tl-links">涉及页面：<a v-for="l in item.links" :key="l.url" :href="l.url">{{ l.label }}</a></span></span></span>
    </span>
  </div>
</div>
