/* ---------------- 角色特例规则表（站务指定模式：c.name / c.factionLabel 守卫） ----------------
   extractChar 主流程保持通用；角色级差异全部收敛到下列三张表，新增特例只需加表项。
   本模块零 import：表格处理器需要的解析工具（convertLinks/fixImg/tblMd/tblNoHeaderMd）
   由 extractChar 构造 ctx 时注入（ctx.helpers），handle 顶部统一解构。

   ① 行预处理器：解析前对原始行做修正（修复源数据引用错误 / 批量补链接）。
      既有 wiki 引用先转占位符再替换纯文本，避免替换命中链接语法内部产生嵌套破坏 */
export const CHAR_LINE_PREPROCESSORS = {
  // SCP-542：描述中「医生」的文档内跳转不需要引用，还原为纯文本
  'SCP-542': (lines) => lines.map((l) => l.replaceAll('[[#医生|医生]]', '医生')),
  // D级人员摔跤手：注意事项中 SCP-049 的文档内跳转引用错误，还原为纯文本
  'D级人员摔跤手': (lines) => lines.map((l) => l.replaceAll('[[#SCP-049|SCP-049]]', 'SCP-049')),
};

export const FACTION_LINE_PREPROCESSORS = {
  // D级人员阵营档案：批量补引用——「道德伦理执行官 / 道德伦理检察官」指向
  // 伦理道德检察官角色页，「科研人员」指向科研部门阵营页
  'D级人员': (lines) => {
    const R = '[科研人员](/factions/科研部门)';
    const E = '[道德伦理执行官](/characters/科研部门/伦理道德检察官)';
    const M = '[道德伦理检察官](/characters/科研部门/伦理道德检察官)';
    return lines.map((l) => l
      .replaceAll('[[#科研人员|科研人员]]', '\u0000R\u0000')
      .replaceAll('[[#道德伦理执行官|道德伦理执行官]]', '\u0000E\u0000')
      .replaceAll('[[#道德伦理检察官|道德伦理检察官]]', '\u0000M\u0000')
      .replaceAll('科研人员', R)
      .replaceAll('道德伦理执行官', E)
      .replaceAll('道德伦理检察官', M)
      .replaceAll('\u0000R\u0000', R)
      .replaceAll('\u0000E\u0000', E)
      .replaceAll('\u0000M\u0000', M));
  },
};

/* ② 表格处理器：按数组顺序匹配，首个 when 命中者接管该表格（未命中走 extractChar
   内的通用装备/信息表兜底）。handle 的 ctx 携带解析中间态：
   out（抽取结果）、pendingLabel（紧邻表格的加粗分组标签）、grpBuf（SCP-2012 分形态暂存区）、
   helpers（解析工具注入：convertLinks / fixImg / tblMd / tblNoHeaderMd） */
export const CHAR_TABLE_RULES = [
  {
    // SCP-973（站务指定）：严格按源数据顺序渲染——分支标签、注意事项、升级项表、
    // 技能表按源排列进「技能」模块；表头兼容加粗变体（**图例** 等）
    when: (c) => c.name === 'SCP-973',
    handle: (c, t, ctx) => {
      const { convertLinks, fixImg, tblMd } = ctx.helpers;
      const out = ctx.out;
      const hdr = t.header.map((h) => h.replaceAll('*', ''));
      const col = (h) => hdr.findIndex((x) => x === h);
      if (hdr[0] === '属性') {
        for (const r of t.rows) if (r[0] && r[1]) out.stats.push([r[0], convertLinks(r[1])]);
      } else if (hdr[0] === '图例' && hdr.includes('技能')) {
        const iName = col('技能'), iKey = col('快捷键'), iDesc = col('简介'), iCd = col('冷却'), iRage = col('消耗怒气'), iUses = col('可用次数');
        const cards = [];
        for (const r of t.rows) {
          const icon = r[0]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
          cards.push({
            icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
            name: r[iName] || null,
            key: iKey >= 0 && r[iKey] && r[iKey] !== '-' ? r[iKey] : null,
            desc: r[iDesc] ? convertLinks(r[iDesc]) : null,
            rage: iRage >= 0 && r[iRage] && r[iRage] !== '-' ? r[iRage] : null,
            uses: iUses >= 0 && r[iUses] && r[iUses] !== '-' ? r[iUses] : null,
            cd: iCd >= 0 && r[iCd] && r[iCd] !== '-' ? r[iCd] : null,
          });
        }
        out.seq.push({ type: 'abilities', items: cards });
      } else if (hdr[0] === '升级项') {
        out.seq.push({ type: 'table', md: tblMd({ header: hdr, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }) });
      } else {
        out.extras.push({ label: ctx.pendingLabel, md: tblMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }) });
        ctx.pendingLabel = null;
      }
    },
  },
  {
    // 全球超自然联盟特工（站务指定）：严格按源数据顺序——注意事项 → 装备说明表
    // （保留表头，附分组标签）→ 分甲型（轻/中/重）技能分组；
    // 技能表表头为「类型|图例|技能|...」变体
    when: (c) => c.name === '全球超自然联盟特工',
    handle: (c, t, ctx) => {
      const { convertLinks, fixImg, tblMd } = ctx.helpers;
      const out = ctx.out;
      if (t.header[0] === '属性') {
        for (const r of t.rows) if (r[0] && r[1]) out.stats.push([r[0], convertLinks(r[1])]);
      } else if (t.header.includes('图例') && t.header.includes('技能')) {
        const col = (h) => t.header.findIndex((x) => x === h);
        const iIcon = col('图例'), iName = col('技能'), iDesc = col('简介'), iCd = col('冷却');
        const groups = t.rows.map((r) => {
          const icon = r[iIcon]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
          return {
            label: r[0] || null,
            desc: null,
            items: [{
              icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
              name: r[iName] || null,
              key: null,
              desc: r[iDesc] ? convertLinks(r[iDesc]) : null,
              cd: iCd >= 0 && r[iCd] && r[iCd] !== '-' ? r[iCd] : null,
            }],
          };
        });
        out.seq.push({ type: 'abilities', title: '技能', groups });
      } else {
        out.seq.push({
          type: 'table',
          title: '补充信息',
          label: ctx.pendingLabel,
          md: tblMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }),
        });
        ctx.pendingLabel = null;
      }
    },
  },
  {
    // 通用技能表：首列名兼容「图例/图标」两种写法（如 Ruprecht 的图标表）；
    // 按表头名定位列，兼容有无「快捷键」列的变体。
    // SCP-2012 分形态：技能按源数据形态分段（剑/盾剑/弩），暂存区的形态标签
    // 与说明文字随本表输出为分组
    when: (c, t) => (t.header[0] === '图例' || t.header[0] === '图标') && t.header.includes('技能'),
    handle: (c, t, ctx) => {
      const { convertLinks } = ctx.helpers;
      const col = (h) => t.header.findIndex((x) => x === h);
      const iIcon = 0, iName = col('技能'), iKey = col('快捷键'), iDesc = col('简介'), iCd = col('冷却'), iUses = col('可用次数');
      const cards = [];
      for (const r of t.rows) {
        const icon = r[iIcon]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
        cards.push({
          icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
          name: r[iName] || null,
          key: iKey >= 0 && r[iKey] && r[iKey] !== '-' ? r[iKey] : null,
          desc: r[iDesc] ? convertLinks(r[iDesc]) : null,
          uses: iUses >= 0 && r[iUses] && r[iUses] !== '-' ? r[iUses] : null,
          cd: iCd >= 0 && r[iCd] && r[iCd] !== '-' ? r[iCd] : null,
        });
      }
      if (c.name === 'SCP-2012') {
        ctx.out.abilityGroups.push({ label: ctx.grpBuf[0] ?? null, desc: ctx.grpBuf.slice(1).join('\n') || null, items: cards });
        ctx.grpBuf.length = 0;
      } else {
        ctx.out.abilities.push(...cards);
      }
    },
  },
  {
    // 落锤特战A连指挥官（站务指定）：「智能操作平台」四项子功能表表头为
    // 「图例 | 智能操作平台 | 简介 | 冷却」变体（第二列为技能名而非「技能」字样），
    // 保留为技能模块内的单张无表头表格（四个技能合成一张表格、去头栏，
    // 图例与技能卡图标同规格），ability-table 标记类供主题层定向样式
    when: (c, t) => c.name === '落锤特战A连指挥官' && t.header[0] === '图例' && t.header.includes('简介'),
    handle: (c, t, ctx) => {
      const { convertLinks, fixImg, tblNoHeaderMd } = ctx.helpers;
      ctx.out.abilityTable = `<div class="ability-table">\n\n${tblNoHeaderMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) })}\n\n</div>`;
    },
  },
  {
    // 升级项表（如 SCP-062-FR）：带快捷键/图例的主动升级项并入技能卡片列表尾部，
    // 仅保留无快捷键的分支升级项（如「不浪费」「感知提升」）为独立「升级项」模块
    when: (c, t) => t.header[0] === '图例' && t.header.includes('升级项'),
    handle: (c, t, ctx) => {
      const { convertLinks } = ctx.helpers;
      const col = (h) => t.header.findIndex((x) => x === h);
      const iName = col('升级项'), iKey = col('快捷键'), iDesc = col('简介');
      const iCost = col('消耗点数'), iHp = col('血量上限'), iCd = col('冷却');
      const pick = (r, idx) => (idx >= 0 && r[idx] && r[idx] !== '-' ? r[idx] : null);
      for (const r of t.rows) {
        const icon = r[0]?.match(/\]\(((?:[^()\s]|\([^)]*\))+)\)/)?.[1] ?? null;
        const item = {
          icon: icon ? (icon.startsWith('mio/') ? '/' + icon : icon) : null,
          name: pick(r, iName),
          key: pick(r, iKey),
          desc: iDesc >= 0 && r[iDesc] ? convertLinks(r[iDesc]) : null,
          cost: pick(r, iCost),
          hp: pick(r, iHp),
          cd: pick(r, iCd),
        };
        if (item.key || item.icon) ctx.out.abilities.push(item);
        else ctx.out.upgrades.push(item);
      }
    },
  },
  {
    // SCP-062-DE（站务指定）：武器选型表并入基础玩法尾部，不落入补充信息
    when: (c, t) => c.name === 'SCP-062-DE' && t.header[0] === '武器' && t.header.includes('血量'),
    handle: (c, t, ctx) => {
      const { convertLinks, fixImg, tblMd } = ctx.helpers;
      ctx.out.gameplay.push('', tblMd({ header: t.header, rows: t.rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }));
    },
  },
  {
    // 属性表
    when: (c, t) => t.header[0] === '属性',
    handle: (c, t, ctx) => {
      const { convertLinks } = ctx.helpers;
      for (const r of t.rows) if (r[0] && r[1]) ctx.out.stats.push([r[0], convertLinks(r[1])]);
    },
  },
  {
    // 落锤特战A连无畏战士（站务指定）：源表为「栏|图例|物品|-|-」五列，
    // 尾部两列无意义删除；武器行源数据为同行双列（M240B 与 M134 挤在一行第4/5列），
    // 改为竖排两行并以「或」行分隔（出生时二选一），
    // 「或」行由主题 JS 合并为横跨整行的单元格
    when: (c, t) => c.name === '落锤特战A连无畏战士' && t.header[0] === '栏' && t.header.includes('物品'),
    handle: (c, t, ctx) => {
      const { convertLinks, fixImg, tblMd } = ctx.helpers;
      const rows = [];
      for (const r0 of t.rows) {
        const r = (r0[0] === '-' ? ['', ...r0.slice(1)] : r0).slice(0, 3);
        if (r[0] === '武器' && r0[3] && r0[4]) {
          rows.push(['武器', r[1], r[2]], ['', '', '或'], ['', r0[3], r0[4]]);
        } else rows.push(r);
      }
      ctx.out.extras.push({
        label: ctx.pendingLabel,
        md: tblMd({ header: t.header.slice(0, 3), rows: rows.map((r) => r.map((cell) => convertLinks(fixImg(cell)))) }),
      });
      ctx.pendingLabel = null;
    },
  },
];
