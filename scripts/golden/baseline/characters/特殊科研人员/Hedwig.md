---
name: "Hedwig"
group: "开局阵营"
faction: "特殊科研人员"
factionLabel: "特殊科研人员"
icon: "/mio/阵营图标/%E7%89%B9%E6%AE%8A%E7%A7%91%E7%A0%94%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/Hedwig.webp"
level: "17"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你是眼睛特科，你的双眼看透全设施，一览无余SCP们，掌握他们的动向报告给基金会，你拥有自己的专属技能，作为基金会的高学历，你可不能死在这了，依靠你的技能逃出去吧！

## 基础玩法

1. 你的技能能够全设施透视SCP，你可以利用好你的技能躲避SCP，在开局的时候可以前往安保室告诉基金会本次收容失效的SCP是何物，以此让基金会更好的应对收容失效
2. 跟随速通队伍走O5通道或者地表断手
3. 滞留轻收容直到MTF来接人，跟随MTF撤回办公

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/特科/spy_chaos_focus.webp","name":"休谟眼镜","key":null,"desc":"持续透视一段时间的SCP位置","uses":null,"cd":"60s"}]' />

## 出生物品

|  |  |  |
| --- | --- | --- |
| 权限卡 | <img class="legend" src="/mio/物品/权限卡/三级科研权限卡.webp" alt="三级科研权限卡" width="256" height="256" loading="lazy" decoding="async"> | [三级科研权限卡](/items/#三级科研权限卡) |

## 注意事项

::: warning
技能效果是全设施穿墙透视，SCP会被标注红框
:::

## 属性

<StatGrid :stats='{"生命":"130","体力":"100","速度":"-","背包":"8","出生地点":"轻收容区随机刷新","常用外号":"透视特科"}' />
