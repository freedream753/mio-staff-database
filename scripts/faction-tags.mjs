/**
 * 阵营关系表 #标签 引用映射（供 parse-wiki.mjs 生成链接、audit.mjs 校验共用）。
 * 与角色列表 #角色名 标签同款：渲染为站内链接，保留 # 前缀。
 */

/* 标签（含 # 前缀）→ 阵营页 label（须与 factionIndex 中的 label 完全一致）。
   站务指定映射：#GRU → 「"P"部门」；#AR机器人 → AR-安德森机器人-猎鹰小组；
   其余条目按 factionIndex 现有 label 推演收录 */
export const FACTION_TAG_LINKS = {
  '#混沌分裂者': '混沌分裂者',
  '#蛇之手': '蛇之手',
  '#深红王之子': 'Children of The Scarlet King 深红王之子',
  '#特异事故处': 'FBI特异事故处',
  '#特异事故处/陆军': 'FBI特异事故处',
  '#特异事故处/特工组': 'FBI特异事故处',
  '#特异事故处/收容小组': 'FBI特异事故处',
  '#特异事故处/NGSW班组': 'FBI特异事故处 NGSW班组',
  '#AR机器人': 'AR-安德森机器人-猎鹰小组',
  '#D级人员': 'D级人员',
  '#SCP': 'SCP',
  '#GOC': '全球超自然联盟',
  '#GOC/攻击组': '全球超自然联盟',
  '#GOC/HEOF': '全球超自然联盟',
  '#GOC/奇术打击二组': 'GOC奇术打击2组',
  '#SKP': 'SKP异界探索C组',
  '#基金会单位/科研': '科研部门',
  '#基金会单位/特殊科研': '特殊科研人员',
  '#基金会单位/Alpha-9': '机动特遣队 Alpha-9 "最后的希望"',
  '#基金会单位/火箭侠': '机动特遣队 Nu-22 "火箭侠"',
  '#基金会单位/STS-5队': 'STS-5队 "清理者"',
  '#基金会单位/反叛之狐': '反叛之狐小队',
  '#GRU': '"P"部门',
  '#GRU/偿还者': 'GRU-CI "偿还者" 增援部队',
  '#GRU/救援小队': 'GRU-CI 救援小队',
  '#GRU/突袭部队': 'GRU-CI 突袭部队',
  '#The Flesh': '5K模式 · 可控生物武器"The Flesh"',
};

/* 站务指定：纯文本展示、不做链接的标签（如泛指的 #基金会单位；
   细分单位如 #基金会单位/科研 不受影响——匹配按键长降序优先命中长键） */
export const FACTION_TAG_NO_LINK = ['#基金会单位'];

/* 构建标签匹配正则：映射键与免链接键合并参与匹配，键长降序拼接
   （保证 #基金会单位/科研 优先于 #基金会单位），后瞻 (?=[\s|]|$)
   保证 #The Flesh 这类含空格的长键完整匹配 */
export function factionTagPattern() {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const keys = [...new Set([...Object.keys(FACTION_TAG_LINKS), ...FACTION_TAG_NO_LINK])]
    .sort((a, b) => b.length - a.length);
  return new RegExp(`(?:${keys.map(esc).join('|')})(?=[\\s|]|$)`, 'g');
}
