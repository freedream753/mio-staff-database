---
name: "Shieldmeh"
group: "开局阵营"
faction: "特殊科研人员"
factionLabel: "特殊科研人员"
icon: "/mio/阵营图标/%E7%89%B9%E6%AE%8A%E7%A7%91%E7%A0%94%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/Shieldmeh.webp"
level: "35"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你是护盾特科，你拥有一个无敌的护盾，在领域展开的时候无人可以伤害到你，利用好你的技能保护好其他人以及你自己，你拥有自己的专属技能，作为基金会的高学历，你可不能死在这了，依靠你的技能逃出去吧！

## 基础玩法

1. 你的技能能够保护你自己和旁人，领域展开的时候子弹无法穿过你的护盾
2. 跟随速通队伍走O5通道或者地表断手
3. 滞留轻收容直到MTF来接人，跟随MTF撤回办公

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/特科/special_shield.webp","name":"护盾","key":null,"desc":"生成一个圆形护盾，保护附近的人，持续15s","uses":null,"cd":"200s"}]' />

## 出生物品

|  |  |  |
| --- | --- | --- |
| 权限卡 | <img class="legend" src="/mio/物品/权限卡/三级科研权限卡.webp" alt="三级科研权限卡" width="256" height="256" loading="lazy" decoding="async"> | [三级科研权限卡](/items/#三级科研权限卡) |

## 注意事项

::: warning
1. 在护盾内会阻止一些交互行为，如撕书、开门、开枪等行为，子弹无法射入护盾
:::

## 属性

<StatGrid :stats='{"生命":"180","体力":"100","速度":"-","背包":"8","出生地点":"轻收容区随机刷新","常用外号":"护盾特科"}' />
