# 投稿指南

欢迎为档案库贡献资料！根据你的情况选择下面任意一种方式，**都不会用到命令行**。

## 方式一：发现内容有错 → 提交工单（最简单）

1. 打开对应角色页面，滚动到底部，点击 **「报告错误」** 或 **「补充资料」**
2. GitHub 会打开一个预填好角色名的表单，把正确信息写进去（可以贴截图）
3. 提交即可。维护者会核实后更新页面

## 方式二：想新增角色 → 提交「新增角色」工单

打开 [新增角色](https://github.com/freedream753/mio-staff-database/issues/new?template=add-character.yml)，按表单填写角色名、阵营、简介、技能等。图片可以直接拖拽进输入框。

## 方式三：会一点 GitHub → 网页直接编辑

1. 打开角色页面，点击底部 **「在 GitHub 上编辑此页」**
2. 在网页编辑器里修改 Markdown 文本，改动会实时预览
3. 点「提交更改」，选择「创建新分支」，GitHub 会自动发起合并请求
4. 维护者审核合并后，站点会在约 1~2 分钟内自动更新

## 角色页面格式

每个角色是一个 Markdown 文件，由解析脚本统一生成，结构如下：

```markdown
---
name: "SCP-912"                # 角色名（必填）
group: "开局阵营"               # 所属大类（必填）
faction: "SCP"                 # 阵营目录名（必填）
factionLabel: "SCP"            # 阵营显示名（必填）
icon: "/mio/阵营图标/SCP.webp"   # 阵营标识
image: "/mio/人物模型/xxx.webp"  # 立绘（存放于 docs/public/mio/）
level: "0"                     # 等级
roleType: "初始角色"            # 角色类型
scpClass: "Safe"               # 项目等级（仅 SCP）
status: "draft"                # draft=待补充 / verified=已验证 / outdated=待更新
---

<DossierHeader />

## 描述
正文描述…

## 技能
<AbilityList :abilities='[{"icon":"/mio/技能/xxx/smoke.webp","name":"烟雾弹","key":"F","cd":"55s","desc":"扔出一枚烟雾弹遮挡敌人的视野"}]' />

## 属性
<StatGrid :stats='{"生命":"700","常用外号":"猫娘"}' />
```

- 正文模块固定顺序为 描述 → 基础玩法 → 技能 → 出生物品 → 注意事项 → 补充信息 → 属性，无对应内容的模块自动跳过
- 改数值只需改引号里的文字，别动 `<DossierHeader />` 这类标签
- 不确定某条数据是否准确时，把 `status` 改成 `draft`，别乱标 `verified`

## 授权说明

本站遵守 **CC BY-SA 3.0** 协议，投稿内容会随站点以相同协议发布。
