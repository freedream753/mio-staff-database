---
name: "SCP-062-FR"
group: "开局阵营"
faction: "SCP"
factionLabel: "SCP"
icon: "/mio/阵营图标/SCP.webp"
image: "/mio/人物模型/SCP-062-FR_Perfect-Predator.webp"
level: "0"
roleType: "初始角色"
scpClass: "Keter"
status: "verified"
---

<DossierHeader />

## 描述

SCP-062-FR是一种近战型异常，初始移动速度缓慢，无法使用shift奔跑提速，该捕食者在最初的两个阶段较为弱小，但通过谨慎而巧妙的行动，它可以不断增强自身实力，并向遇到的所有生物倾泻怒火。 解锁能力需要食用尸体，每吃掉五具尸体，你就能进化一次。

## 基础玩法

1. 左键攻击
2. 开局让其他SCP帮忙杀人，然后猛猛吃尸体，吃满后踹飞设施所有人
3. 属于发育型SCP，吃的越多移速越高，生命越多

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/SCP/scp062fr/special_invisible.webp","name":"被动","key":null,"desc":"处于静止状态的FR会进入隐形状态","uses":null,"cd":null},{"icon":"/mio/技能/SCP/scp062fr/scp062fr_evolution.webp","name":"升级树","key":"J","desc":"打开SCP-062-FR技能树","uses":null,"cd":null},{"icon":"/mio/技能/SCP/scp062fr/scp_062_fr_cannibal.webp","name":"吃尸体","key":"R","desc":"会吞噬选定的尸体。该过程需要5秒钟，并且可以随时取消","uses":null,"cd":"8s"},{"icon":"/mio/技能/SCP/scp062fr/scp_682_speedup.webp","name":"捕食者的怒火","key":"G","desc":"短时间内加速自身，并对第一个被撞击的敌人造成大量伤害","cost":"3","hp":"1750","cd":"65s"},{"icon":"/mio/技能/SCP/scp062fr/scp_062_fr_level2.webp","name":"狩猎本能","key":"2","desc":"能够在短时间内透过障碍物看到附近的敌人","cost":"4","hp":"2000","cd":"75s"},{"icon":"/mio/技能/SCP/scp062fr/scp_062_fr_level3.webp","name":"死亡飞扑","key":"3","desc":"进行一次高跳","cost":"5","hp":"2250","cd":"35s"},{"icon":"/mio/技能/SCP/scp062fr/scp_062_fr_level4.webp","name":"尖锐咆哮","key":"4","desc":"发出一声响亮的尖叫，使附近的人类耳聋失明11秒，并使其速度减慢8秒","cost":"13","hp":"2500","cd":"-s"}]' />

## 升级项

<UpgradeList :upgrades='[{"icon":null,"name":"不浪费","key":null,"desc":"吃尸体时获得额外100HP恢复，且有小概率获得额外的升级点（捕食者的怒火分支）","cost":"1","hp":null,"cd":null},{"icon":null,"name":"感知提升","key":null,"desc":"-（狩猎本能分支）","cost":null,"hp":null,"cd":null}]' />

## 注意事项

::: warning
1. SCP-062-FR 在过渡到新阶段时会发出巨大的咆哮声。
2. SCP-062-FR 在吃掉尸体后，会根据食物生前的生命最大值恢复其生命值。
3. SCP-062-FR 可以吞噬其他SCP的尸体。
4. SCP-062-FR 使用技能会导致其他技能进入短时间冷却。
:::

## 属性

<StatGrid :stats='{"生命":"1500","出生地":"重收容区及二楼收容间","常用外号":"小馋猫"}' />

<details class="source-details" open>
<summary>数据来源</summary>

数据来源：[【RXMIO】062-FR 「完美捕食者」技能组演示_游戏热门视频](https://www.bilibili.com/video/BV1rneX6uE8h)

</details>
