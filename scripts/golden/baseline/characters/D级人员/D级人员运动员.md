---
name: "D级人员运动员"
group: "开局阵营"
faction: "D级人员"
factionLabel: "D级人员"
icon: "/mio/阵营图标/D%E7%BA%A7%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/D-Class_Athlete.webp"
level: "21"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你是一名体育生，长期的锻炼使得你体力更好跑得更快，利用自己的优势逃离这里！

## 基础玩法

1. 你跑得快，因此可以与GOC抢衣服，虽然大概率被GOC刀死但同样的他也被做局了，开核大概与他无缘了这一把
2. 或者在快速跑步模式下找道德给你招了之后，得益于你的技能，你可以合法的跑的比所有人都快（至少不会被基金会做局了）

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/ClassD/sprint.webp","name":"切换跑步模式","key":null,"desc":"跑的快，或者慢下来","uses":null,"cd":null}]' />

## 注意事项

::: warning
1. 在快速跑步模式下，会有摆臂动作，将会暴露你D级人员的身份。
2. 在被[道德伦理检察官](/characters/科研部门/伦理道德检察官)招募后，将保持当前跑步模式，并将无法更改。
:::

## 属性

<StatGrid :stats='{"生命":"130","体力":"160","速度":"231","背包":"8","出生地点":"轻收容区D级人员牢房","常用外号":"跑得快"}' />
