---
name: "D级人员强盗"
group: "开局阵营"
faction: "D级人员"
factionLabel: "D级人员"
icon: "/mio/阵营图标/D%E7%BA%A7%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/D-Class_Bandit.webp"
level: "42"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你老霸道了，所以可以夺取别人手中的物品，利用你的霸道逃出设施。

## 基础玩法

1. 你可以通过一个短时间的读条后抢夺别人手上拿取的物品（但是无法夺取特殊物品栏中的物品），抢夺别人的枪或者权限卡

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/ClassD/ability_thief.webp","name":"夺取","key":null,"desc":"使用技能对一名持有手中物品的玩家进行夺取，如果玩家中途移动会打断技能","uses":null,"cd":"120s"}]' />

## 注意事项

::: warning
1. 可被[道德伦理执行官](/characters/科研部门/伦理道德检察官)招募成为[科研人员](/factions/科研部门)，技能会被消除无法使用
2. 无法夺取特殊物品栏物品
:::

## 属性

<StatGrid :stats='{"生命":"150","体力":"100","速度":"261","背包":"8","出生地点":"轻收容区D级人员牢房","常用外号":"强盗"}' />
