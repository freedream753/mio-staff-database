// 构建期图片尺寸查询：parse-wiki 生成 docs/.vitepress/generated/image-sizes.json
// （键为解码后的 /mio/ URL 路径，值 [宽, 高]），组件据此注入宽高属性，
// 让浏览器在图片加载前预留布局空间，消除懒加载撑开的抖动。未收录的路径返回 null（不渲染属性）。
import manifest from '../generated/image-sizes.json';

export function imgSize(src) {
  if (!src) return null;
  try {
    const dim = manifest[decodeURIComponent(src)];
    return dim ? { width: dim[0], height: dim[1] } : null;
  } catch {
    return null;
  }
}
