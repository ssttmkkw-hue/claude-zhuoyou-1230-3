/* 线索编辑器：纯状态函数，不碰界面，也不知道谜底。
   状态 = { groups: 3×[物类, 属性, 属性, 属性], active: {g,s}|null, max: 本版图标上限, past, future }
   第 2、3 组可在末尾多带一个关系，成为第五格；没有关系的组仍是四格。
   格子位置固定，移除后不左移，避免连点误删相邻图标。 */
(function (root) {
  'use strict';
  const { ICONS, RELS } = root.TY && root.TY.icons ? root.TY.icons : require('./icons.js');
  const MAX_ICONS = 8, GROUPS = 3, SLOTS = 4;

  const blank = () => Array.from({ length: GROUPS }, () => Array(SLOTS).fill(null));
  const create = (max = MAX_ICONS) => ({ groups: blank(), active: { g: 0, s: 0 }, max, past: [], future: [] });
  /* 以已发布的一版为起点继续改；历史清空，因此撤销不会越过发布 */
  const from = (groups, max = MAX_ICONS) => ({ groups: groups.map(r => r.slice()), active: null, max, past: [], future: [] });
  const attrsOf = row => row.slice(1, SLOTS).filter(Boolean), relOf = row => row[SLOTS] || null;
  const isRel = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(RELS, id);
  const count = st => st.groups.flat().filter(Boolean).length;
  const slotKind = s => (s === 0 ? 'class' : 'attr');
  const fail = (state, error) => ({ state, error });
  const inRange = (g, s) => Number.isInteger(g) && Number.isInteger(s) && g >= 0 && g < GROUPS && s >= 0 && s < SLOTS;

  function commit(st, groups, active) {
    return { groups, active, max: st.max, past: st.past.concat({ groups: st.groups, active: st.active }), future: [] };
  }
  function withCell(groups, g, s, value) {
    return groups.map((row, i) => (i === g ? row.map((v, j) => (j === s ? value : v)) : row));
  }

  function select(st, g, s) {
    if (!inRange(g, s)) return fail(st, '没有这个格子');
    return { state: Object.assign({}, st, { active: { g, s } }) };
  }

  /* 能否放入当前格；返回空串表示可以 */
  function whyNot(st, id) {
    const icon = Object.prototype.hasOwnProperty.call(ICONS, id) ? ICONS[id] : null;
    if (!icon) return '没有这个图标';
    if (!st.active) return '先点一个空格，再选图标';
    const { g, s } = st.active;
    if (st.groups[g][s]) return '这一格已有图标，先点它移除';
    if (icon.kind !== slotKind(s)) return s === 0 ? '这一格要放物类图标' : '这一格要放属性图标';
    if (icon.kind === 'attr' && st.groups[g].includes(id)) return `第 ${g + 1} 组已有「${icon.name}」`;
    if (count(st) >= st.max) return `${st.max < MAX_ICONS ? '这一版' : ''}最多放 ${st.max} 个图标`;
    return '';
  }

  function place(st, id) {
    const error = whyNot(st, id);
    if (error) return fail(st, error);
    const { g, s } = st.active;
    const groups = withCell(st.groups, g, s, id);
    const next = groups[g].findIndex((v, i) => i > 0 && !v); // 自动移到本组下一个空属性格
    return { state: commit(st, groups, next > 0 ? { g, s: next } : null) };
  }

  function remove(st, g, s) {
    if (!inRange(g, s) || !st.groups[g][s]) return fail(st, '这一格是空的');
    return { state: commit(st, withCell(st.groups, g, s, null), { g, s }) };
  }

  /* 给第 2 或 3 组写上关系；id 为 null 时去掉 */
  function relate(st, g, id) {
    if (!(g > 0 && g < GROUPS)) return fail(st, '第 1 组说的是谜底本身，不写关系');
    if (id !== null && !isRel(id)) return fail(st, '没有这种关系');
    if (relOf(st.groups[g]) === id) return { state: st };
    if (id && !relOf(st.groups[g]) && count(st) >= st.max) return fail(st, `关系也算一个图标，${st.max < MAX_ICONS ? '这一版' : ''}最多放 ${st.max} 个`);
    return { state: commit(st, st.groups.map((r, i) => (i === g ? [...r.slice(0, SLOTS), ...(id ? [id] : [])] : r)), st.active) };
  }

  function clear(st) {
    if (!count(st)) return fail(st, '还没有放图标');
    return { state: commit(st, blank(), { g: 0, s: 0 }) };
  }

  function step(st, from, to, msg) {
    if (!st[from].length) return fail(st, msg);
    const target = st[from][st[from].length - 1];
    return { state: Object.assign({}, st, {
      groups: target.groups, active: target.active,
      [from]: st[from].slice(0, -1),
      [to]: st[to].concat({ groups: st.groups, active: st.active })
    }) };
  }
  const undo = st => step(st, 'past', 'future', '没有可撤销的操作');
  const redo = st => step(st, 'future', 'past', '没有可重做的操作');

  /* 下一步怎么做，一句话 */
  function advice(st) {
    const [main, ...subs] = st.groups, n = count(st), orphan = subs.findIndex(r => !r[0] && r.some(Boolean));
    if (!main[0]) return '先说谜底是什么：给第 1 组选一个物类';
    if (orphan >= 0) return `第 ${orphan + 2} 组说的是什么？补一个物类`;
    if (!main.slice(1).some(Boolean)) return '再说它什么样：给第 1 组选一两个属性';
    if (n >= st.max) return '这一版放满了，可以发布';
    if (!subs.some(r => r[0])) return '可以发布了。想更清楚，点第 2 组加相关事物';
    if (subs.some(r => r[0] && !attrsOf(r).length)) return '给相关事物也加个属性，会更好认';
    return '可以发布了';
  }

  /* 提交前检查；返回全部问题 */
  function validate(groups) {
    const errors = [];
    if (!groups[0][0]) errors.push('第 1 组说的是谜底本身，必须有一个物类图标');
    groups.forEach((row, g) => {
      const attrs = attrsOf(row), rel = relOf(row);
      if (g > 0 && !row[0] && (attrs.length || rel)) errors.push(`第 ${g + 1} 组有${attrs.length ? '属性' : '关系'}，还缺物类图标`);
      if (rel && (!g || !isRel(rel))) errors.push(`第 ${g + 1} 组的关系不对`);
      if (new Set(attrs).size !== attrs.length) errors.push(`第 ${g + 1} 组有重复属性`);
      row.slice(0, SLOTS).forEach((id, s) => {
        if (id && (!ICONS[id] || ICONS[id].kind !== slotKind(s))) errors.push(`第 ${g + 1} 组有图标放错了格子`);
      });
    });
    if (groups.flat().filter(Boolean).length > MAX_ICONS) errors.push(`图标总数不能超过 ${MAX_ICONS} 个`);
    return errors;
  }

  /* 猜者可见的线索：只含图标，不含空组 */
  const snapshot = groups => groups.map((row, g) => ({ no: g + 1, cls: row[0], attrs: attrsOf(row), ...(relOf(row) ? { rel: relOf(row) } : {}) })).filter(x => x.cls);

  /* 内容是否有实质改动：组内属性顺序、两个副组的先后都不算 */
  function contentKey(groups) {
    const keys = groups.map(row => (row[0] ? [relOf(row) || '', row[0], ...attrsOf(row).sort()].join('+') : ''));
    return [keys[0], ...keys.slice(1).filter(Boolean).sort()].join('|');
  }
  const changed = (a, b) => contentKey(a) !== contentKey(b);

  /* 后一版比前一版加了、去掉了哪些图标，每项为 { no: 组号, id }。去掉的按前一版的组号记。
     两个副组只是对调时不算改动，所以两种对法里取改动少的，一样多就按原来的组号对 */
  function diff(before, after) {
    const ids = c => (c ? [...(c.rel ? [c.rel] : []), c.cls, ...c.attrs] : []), of = (s, no) => s.find(c => c.no === no);
    const list = pairs => {
      const out = { added: [], removed: [] };
      pairs.forEach(([p, q]) => {
        const a = ids(of(before, p)), b = ids(of(after, q));
        b.filter(id => !a.includes(id)).forEach(id => out.added.push({ no: q, id }));
        a.filter(id => !b.includes(id)).forEach(id => out.removed.push({ no: p, id }));
      });
      return out;
    };
    const size = d => d.added.length + d.removed.length, same = list([[1, 1], [2, 2], [3, 3]]), cross = list([[1, 1], [2, 3], [3, 2]]);
    return size(cross) < size(same) ? cross : same;
  }

  const api = { diff, MAX_ICONS, GROUPS, SLOTS, create, from, count, slotKind, select, whyNot, place, remove, relate, isRel, clear, undo, redo, advice, validate, snapshot, changed };
  root.TY = Object.assign(root.TY || {}, { editor: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
