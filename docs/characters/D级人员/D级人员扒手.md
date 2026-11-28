---
name: "D级人员扒手"
group: "开局阵营"
faction: "D级人员"
factionLabel: "D级人员"
icon: "/mio/阵营图标/D%E7%BA%A7%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/D-Class_Pickpocket.webp"
level: "25"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你不知道偷了什么东西成了重刑犯，你只知道一觉睡醒就在这里了，这大概证明你偷术了得。现在收容失效了，抓住机会，利用自己的技能偷取自己需要的东西。

## 基础玩法

1. 可以偷安保的枪或者药登的假药，自由发挥吧

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/ClassD/pickpacket.webp","name":"偷窃","key":null,"desc":"对玩家进行偷窃，从其背包中偷一个物品，如果玩家中途移动会打断技能","uses":null,"cd":"45s"}]' />

## 注意事项

::: warning
1. 在被[道德伦理执行官](/characters/科研部门/伦理道德检察官)招安人员成为[科研人员](/factions/科研部门)后，技能将无法使用。
:::

## 属性

<StatGrid :stats='{"生命":"128","体力":"120","速度":"231","背包":"8","出生地点":"轻收容区D级人员牢房","常用外号":"偷子"}' />
