---
name: "D级人员生存者"
group: "开局阵营"
faction: "D级人员"
factionLabel: "D级人员"
icon: "/mio/阵营图标/D%E7%BA%A7%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/D-Class_Survivor.webp"
level: "35"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你很会生存，对比其他D级人员来讲，依靠你的天赋逃出设施吧！

## 基础玩法

1. 造反时你的被动会给你带来一定的优势，在生死存亡之际也会发挥作用

## 技能

<AbilityList :abilities='[{"icon":"/mio/BUFF/buff/effect_survivor.webp","name":"生存者本能","key":null,"desc":"被动，受到非致命伤害时立刻获得3s5级SCP抗性，5s3级子弹抗性和5s3级移速增加","uses":null,"cd":"60s"}]' />

## 注意事项

::: warning
1. 技能是被动技能，有一定CD
:::

## 属性

<StatGrid :stats='{"生命":"135","体力":"135","速度":"242","背包":"8","出生地点":"轻收容区D级人员牢房","常用外号":"我很会生存"}' />
