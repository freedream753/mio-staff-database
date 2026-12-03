---
name: "Feelon"
group: "开局阵营"
faction: "特殊科研人员"
factionLabel: "特殊科研人员"
icon: "/mio/阵营图标/%E7%89%B9%E6%AE%8A%E7%A7%91%E7%A0%94%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/Feelon.webp"
level: "19"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你是地雷特科，你的 "诡雷" 对于SCP非常有用，利用好他恶心SCP，给基金会制造收容机会，你拥有自己的专属技能，作为基金会的高学历，你可不能死在这了，依靠你的技能逃出去吧！

## 基础玩法

1. 你的技能能够放出三枚反SCP地雷，SCP踩中会受到debuff
2. 跟随速通队伍走O5通道或者地表断手
3. 滞留轻收容直到MTF来接人，跟随MTF撤回办公

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/特科/special_mine.webp","name":"反制地雷","key":null,"desc":"部署一枚半透明的反制SCP的特殊地雷（可回收）","uses":"3次","cd":"3s"}]' />

## 出生物品

|  |  |  |
| --- | --- | --- |
| 权限卡 | <img class="legend" src="/mio/物品/权限卡/三级科研权限卡.webp" alt="三级科研权限卡" width="256" height="256" loading="lazy" decoding="async"> | [三级科研权限卡](/items/#三级科研权限卡) |

## 属性

<StatGrid :stats='{"生命":"160","体力":"100","速度":"-","背包":"8","出生地点":"轻收容区随机刷新","常用外号":"地雷特科"}' />
