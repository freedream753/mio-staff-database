---
name: "Matilda"
group: "开局阵营"
faction: "特殊科研人员"
factionLabel: "特殊科研人员"
icon: "/mio/阵营图标/%E7%89%B9%E6%AE%8A%E7%A7%91%E7%A0%94%E4%BA%BA%E5%91%98.webp"
image: "/mio/人物模型/Matilda.webp"
level: "5"
roleType: "初始角色"
status: "verified"
---

<DossierHeader />

## 描述

你是医疗特科，在撤离路上救死扶伤吧，你拥有自己的专属技能，作为基金会的高学历，你可不能死在这了，依靠你的技能逃出去吧！

## 基础玩法

1. 你的技能能够治愈附近的人类，利用好它，同时你拥有一个除颤仪可以复活刚死之人
2. 跟随速通队伍走O5通道或者地表断手
3. 滞留轻收容直到MTF来接人，跟随MTF撤回办公

## 技能

<AbilityList :abilities='[{"icon":"/mio/技能/特科/special_heal.webp","name":"范围治疗","key":null,"desc":"为附近人员进行一次过量治疗，恢复45HP","uses":null,"cd":"65s"}]' />

## 出生物品

|  |  |  |
| --- | --- | --- |
| 权限卡 | <img class="legend" src="/mio/物品/权限卡/三级科研权限卡.webp" alt="三级科研权限卡" width="256" height="256" loading="lazy" decoding="async"> | [三级科研权限卡](/items/#三级科研权限卡) |
| 物品栏 | <img class="legend" src="/mio/物品/医疗物品/便携式除颤仪.webp" alt="除颤仪" width="256" height="256" loading="lazy" decoding="async"> | [除颤仪](/items/#除颤仪) |

## 属性

<StatGrid :stats='{"生命":"140","体力":"100","速度":"-","背包":"8","出生地点":"轻收容区随机刷新","常用外号":"医疗特科"}' />
