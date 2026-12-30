/* 战绩档案：每局结束留一条，只存在本机。纯函数，不碰页面和存储。
   一条 = { id, mode, level, day, sum, mine, theirs, same, best, mate }
   mine 是真人出的题，theirs 是 AI 出的题（只有一人局有），各为 [题数, 猜中, 第一次就中, 猜中时的图标总数]。
   same 只有默契挑战有，为 [题数, 对上的图标总数]。mate 是两人局搭档的名字，没记名或其他模式为空串。
   best 是本局最精炼的线索 { target, icons, snapshot }，可为 null。
   聚会每次人不同，不记；重玩的题已经知道答案，也不记，由界面把关。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS, RELS } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const M = T.match || require('./match.js');
  const MODES = ['solo', 'duo', 'free', 'pair'], KEEP = 60, TOP = 3;

  /* 从打完的一局算出一条 */
  function digest(m, day, mate = '') {
    const out = { id: m.id, mode: m.mode, level: m.level, day, sum: M.total(m), mine: null, theirs: null, same: null, best: null, mate: m.mode === 'solo' ? '' : M.tidyName(mate) }, list = M.results(m);
    if (m.mode === 'pair') { out.same = [list.length, out.sum]; return out; }
    const row = ai => {
      const t = [0, 0, 0, 0];
      list.forEach((x, r) => {
        if ((M.roles(m, r).author === 'ai') !== ai) return;
        t[0]++;
        if (x.reason !== 'hit') return;
        t[1]++;
        if (x.attempt === 1) t[2]++;
        t[3] += m.games[r].versions[x.attempt - 1].flat().filter(Boolean).length;
      });
      return t;
    };
    out.mine = row(false);
    if (m.mode === 'solo') out.theirs = row(true);
    const { best } = M.recap(m);
    if (best) out.best = { target: best.target, icons: best.icons, snapshot: best.snapshot };
    return out;
  }

  // —— 读存档：逐条核对，坏的丢掉 ——
  const int = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  const isRow = t => Array.isArray(t) && t.length === 4 && int(t[0], 6) && int(t[1], t[0]) && int(t[2], t[1]) && int(t[3], t[1] * E.MAX_ICONS) && t[3] >= t[1];
  const has = (o, k, kind) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k) && (!kind || o[k].kind === kind);
  const isClue = c => !!c && int(c.no, E.GROUPS) && c.no > 0 && has(ICONS, c.cls, 'class') && Array.isArray(c.attrs) && c.attrs.length < E.SLOTS && c.attrs.every(a => has(ICONS, a, 'attr')) && (c.rel === undefined || has(RELS, c.rel));
  const isBest = b => !!b && typeof b.target === 'string' && b.target.length > 0 && b.target.length <= 20 && int(b.icons, E.MAX_ICONS) && b.icons > 0 && Array.isArray(b.snapshot) && b.snapshot.length > 0 && b.snapshot.length <= E.GROUPS && b.snapshot.every(isClue);
  function clean(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !MODES.includes(x.mode) || !M.isLevel(x.level) || !M.isDay(x.day) || !int(x.sum, M.MAX)) return null;
    const { id, mode, level, day, sum } = x, out = { id, mode, level, day, sum, mine: null, theirs: null, same: null, best: isBest(x.best) ? x.best : null, mate: mode === 'solo' ? '' : M.tidyName(x.mate) };
    if (mode === 'pair') return Array.isArray(x.same) && x.same.length === 2 && int(x.same[0], 6) && x.same[0] && int(x.same[1], x.same[0] * 3) ? { ...out, same: x.same, best: null } : null;
    if (!isRow(x.mine) || (mode === 'solo' && !isRow(x.theirs))) return null;
    return { ...out, mine: x.mine, theirs: mode === 'solo' ? x.theirs : null };
  }
  const tidy = log => (Array.isArray(log) ? log.map(clean).filter((x, i, all) => x && all.findIndex(y => y && y.id === x.id) === i).slice(-KEEP) : []);
  /* 同一局只记一次，最多留最近六十局 */
  const add = (log, entry) => (log.some(x => x.id === entry.id) ? log : [...log, entry].slice(-KEEP));

  // —— 汇总 ——
  const sum = rows => rows.reduce((t, r) => t.map((n, i) => n + r[i]), [0, 0, 0, 0]);
  /* 一行：题数、猜中率、首猜命中率（都以全部题数为分母）、猜中时平均图标数；没有题或没猜中时为 null */
  function line(rows) {
    const [n, hit, first, icons] = sum(rows);
    return { n, hit: n ? hit / n : null, first: n ? first / n : null, icons: hit ? icons / hit : null };
  }
  /* 图标最少的几条线索，同数取较近的；同一个词只留最好的一条 */
  function top(log) {
    const all = log.map((x, i) => ({ ...x.best, day: x.day, i })).filter(x => x.target).sort((a, b) => a.icons - b.icons || b.i - a.i);
    return all.filter((x, i) => all.findIndex(y => y.target === x.target) === i).slice(0, TOP).map(({ target, icons, snapshot, day }) => ({ target, icons, snapshot, day }));
  }
  function summary(log) {
    const solo = log.filter(x => x.mode === 'solo'), two = log.filter(x => x.mode === 'duo' || x.mode === 'free'), pair = log.filter(x => x.mode === 'pair');
    const [n, same] = pair.reduce(([a, b], x) => [a + x.same[0], b + x.same[1]], [0, 0]);
    return {
      solo: { games: solo.length, mine: line(solo.map(x => x.mine)), theirs: line(solo.map(x => x.theirs)), top: top(solo) },
      two: { games: two.length, all: line(two.map(x => x.mine)), top: top(two) },
      pair: { games: pair.length, each: n ? same / n : null, best: pair.length ? Math.max(...pair.map(x => x.sum)) : null }
    };
  }

  /* 记过名字的搭档，最近一起玩的在前 */
  const mates = log => [...new Set(log.map(x => x.mate).filter(Boolean).reverse())];
  /* 只看和某人的两人局，空串是没记名的；一人局不受影响 */
  const withMate = (log, mate) => log.filter(x => x.mode === 'solo' || (x.mate || '') === mate);

  const api = { KEEP, digest, tidy, add, summary, mates, withMate };
  root.TY = Object.assign(root.TY || {}, { profile: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
