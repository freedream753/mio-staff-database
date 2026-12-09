---
name: "AR猎鹰\"突击\""
group: "未知支援阵营"
faction: "AR-安德森机器人-猎鹰小组"
factionLabel: "AR-安德森机器人-猎鹰小组"
icon: "/mio/阵营图标/AR.webp"
image: "/mio/人物模型/AR_Falcon-Assault.webp"
level: "35"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

护送AR员工逃离设施，安全返回公司！

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/AR/falcon_assault.webp","name":"猎杀协议","key":null,"desc":"扫描周围敌人并持续提供其位置，同时获得4级后坐力降低，2级换弹加速，4级子弹护盾，直至所有扫描敌人被消灭，若持续时间内未消灭所有被扫描的敌人，则获得10级后坐力提升","uses":null,"cd":"70s"}]' />

## 出生物品

|  |  |  |
| --- | --- | --- |
| 特殊物品栏 | <img class="legend" src="/mio/物品/夜视仪/特种夜视仪.webp" alt="特种夜视仪" width="256" height="256" loading="lazy" decoding="async"> | [特种夜视仪](/items/#特种夜视仪) |
| 武器 | <img class="legend" src="/mio/武器/r301.webp" alt="R-301突击步枪" width="256" height="256" loading="lazy" decoding="async"> | [R-301突击步枪](/weapons/archive#r-301突击步枪) |

## 注意事项

::: warning
1. 机器人没有体力，可以无限奔跑
2. 机器人死亡后可以使用工具箱维修复活
:::

## 属性

<StatGrid :stats='{"生命":"170","体力":"无限","速度":"-","背包":"3","出生地点":"重收容2楼机器人放置房间","常用外号":"突击"}' />
