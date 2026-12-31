/* 战绩档案：每局结束留一条，只存在本机。纯函数，不碰页面和存储。
   一条 = { id, mode, level, day, sum, mine, theirs, same, best, mate, said, traps, apart }
   mine 是真人出的题，theirs 是 AI 出的题（只有一人局有），各为 [题数, 猜中, 第一次就中, 猜中时的图标总数]。
   same 只有默契挑战有，为 [题数, 对上的图标总数]。mate 是两人局搭档的名字，没记名或其他模式为空串。
   said 只有两人局有，是说通了的线索 [[词, [图标]]]：猜中那一版的图标，默契挑战则是两人选得一样的。供默契词典用。
   apart 只有默契挑战有，是想得最不一样的几题，最多三个，每个 [词, 甲的图标, 乙的图标]，见 apart.js。那个词后来又再配过，就在末尾多一项，记最近一次对上几个。
   traps 是真人出题时惹出误会的图标 [[谜底, 猜成, 图标, 所在相关事物的物类，谜底那组为空串]]，自由出题和默契挑战没有词库可查，为空。
   best 是本局最精炼的线索 { target, icons, snapshot }，可为 null。
   聚会每次人不同，不记；重玩的题已经知道答案，也不记，由界面把关。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS, RELS } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const M = T.match || require('./match.js');
  const C = T.calendar || require('./calendar.js');
  const { BOOK } = T.words || require('./words.js');
  const X = T.apart || require('./apart.js');
  const MODES = ['solo', 'duo', 'free', 'pair'], KEEP = 60, TOP = 3, MOST = 18; // MOST：一局最多猜错几次

  const uniq = list => [...new Set(list)];
  /* 默契词典的原料。只收物类和属性，关系说的是两件事怎么连，单列出来看不懂 */
  const said = (m, list) => list.flatMap((x, r) => {
    const icons = x.reason === 'pair' ? x.same.a.map(k => k.split(':')[1]) : x.reason === 'hit' ? m.games[r].versions[x.attempt - 1].flat() : [];
    const all = icons.filter(id => id && has(ICONS, id)), ids = x.reason === 'pair' ? all : uniq(all); // 默契挑战不去重，apart 要靠它数出当时对上几个
    return ids.length ? [[m.games[r].target, ids]] : [];
  });

  /* 一人局只记你出的题；关系图标和「不是」那一组不算，说的不是图标像什么 */
  const trapsOf = m => (['solo', 'duo'].includes(m.mode) ? M.mistakes(m) : []).filter(x => x.why && has(ICONS, x.why.id) && x.clue.rel !== 'not' && M.roles(m, x.round).author !== 'ai')
    .map(x => [x.target, x.word, x.why.id, x.why.no > 1 ? x.clue.cls : '']);

  /* 从打完的一局算出一条 */
  function digest(m, day, mate = '') {
    const out = { id: m.id, mode: m.mode, level: m.level, day, sum: M.total(m), mine: null, theirs: null, same: null, best: null, mate: m.mode === 'solo' ? '' : M.tidyName(mate) }, list = M.results(m);
    out.said = m.mode === 'solo' ? [] : said(m, list);
    out.traps = trapsOf(m);
    if (m.mode === 'pair') { out.same = [list.length, out.sum]; out.apart = X.briefs(m); return out; }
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
  const isSaid = s => Array.isArray(s) && typeof s[0] === 'string' && s[0].length > 0 && s[0].length <= 20 && Array.isArray(s[1]) && s[1].length > 0 && s[1].length <= E.MAX_ICONS && s[1].every(id => has(ICONS, id));
  const isTrap = t => Array.isArray(t) && t.length === 4 && has(BOOK, t[0]) && has(BOOK, t[1]) && t[0] !== t[1] && has(ICONS, t[2]) && (t[3] === '' || has(ICONS, t[3], 'class'));
  /* 第 26 轮及以前一局只留一个词，直接写在 apart 里，再配的结果另写在 later；第 23 轮及以前没有这一项 */
  const readApart = x => {
    const list = !Array.isArray(x.apart) ? [] : typeof x.apart[0] !== 'string' ? x.apart : [X.isBrief([...x.apart, x.later]) ? [...x.apart, x.later] : x.apart];
    return list.filter(X.isBrief).slice(0, M.REDO);
  };
  function clean(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !MODES.includes(x.mode) || !M.isLevel(x.level) || !C.isDay(x.day) || !int(x.sum, M.MAX)) return null;
    const { id, mode, level, day, sum } = x, out = { id, mode, level, day, sum, mine: null, theirs: null, same: null, best: isBest(x.best) ? x.best : null, mate: mode === 'solo' ? '' : M.tidyName(x.mate), said: mode !== 'solo' && Array.isArray(x.said) ? x.said.filter(isSaid).slice(0, M.SIZE) : [], traps: ['solo', 'duo'].includes(mode) && Array.isArray(x.traps) ? x.traps.filter(isTrap).slice(0, MOST) : [] }; // 第 15 轮及以前的记录没有 said，第 21 轮及以前没有 traps
    if (mode === 'pair') return Array.isArray(x.same) && x.same.length === 2 && int(x.same[0], 6) && x.same[0] && int(x.same[1], x.same[0] * 3) ? { ...out, same: x.same, best: null, apart: readApart(x) } : null;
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

  /* 默契词典：每个属性图标说通过哪些词，词多的在前，同数取最近用过的。物类谁都会用，看不出默契，不列 */
  function lexicon(log) {
    const book = new Map();
    log.forEach((x, i) => (x.said || []).forEach(([word, ids]) => ids.filter(id => ICONS[id].kind === 'attr').forEach(id => {
      const row = book.get(id) || { id, words: [] };
      row.words = [word, ...row.words.filter(w => w !== word)]; // 最近的在前
      row.last = i;
      book.set(id, row);
    })));
    return [...book.values()].sort((a, b) => b.words.length - a.words.length || b.last - a.last).map(({ id, words }) => ({ id, words }));
  }

  /* 默契挑战里想得最不一样的词，最近一局的在前，同一局里最不一样的在前；同一个词只列最近一次。before 是当时对上几个，later 是再配后对上几个，没再配过为 null */
  function apart(log) {
    const all = [...log].reverse().flatMap(x => (x.apart || []).map(row => ({ row, said: x.said || [] })));
    return all.filter((x, i) => all.findIndex(y => y.row[0] === x.row[0]) === i).map(({ row: [word, a, b, later = null], said }) => {
      const same = said.find(s => s[0] === word);
      return { word, a, b, clash: a.length > 0 && b.length > 0 && X.isFoe(a[0], b[0]), before: same ? same[1].length : 0, later };
    });
  }
  /* 从列出的词里挑还没靠近的再配，交给 M.create 的 redo；词表里已经没有的词配不了 */
  const again = rows => rows.filter(x => !(x.later > x.before) && M.topicOf(x.word)).slice(0, M.REDO).map(x => ({ word: x.word, before: x.later === null ? x.before : x.later }));
  /* 再配完，把结果记到和这个搭档最近一次想得不一样的那一条上。list 是 apart.js 的 closer；放弃的和档案里没有的不记，没有要改的就原样返回 */
  function settle(log, list, mate = '') {
    let out = log;
    list.forEach(({ word, now }) => {
      const i = now === null ? -1 : out.findLastIndex(x => x.mate === mate && (x.apart || []).some(y => y[0] === word));
      if (i >= 0 && out[i].apart.find(y => y[0] === word)[3] !== now) out = out.map((x, k) => (k === i ? { ...x, apart: x.apart.map(y => (y[0] === word ? [...y.slice(0, 3), now] : y)) } : x));
    });
    return out;
  }

  /* 常被误会的图标：惹出误会次数多的在前，同数取最近的。cases 里最近的在前，同样的误会只列一次；known 判断哪些已经教过 AI，不再列 */
  function traps(log, known = () => false) {
    const book = new Map();
    log.forEach((x, i) => (x.traps || []).map(([target, wrong, id, cls]) => ({ target, wrong, id, cls })).filter(c => !known(c)).forEach(c => {
      const row = book.get(c.id) || { id: c.id, n: 0, cases: [] };
      row.n++;
      row.last = i;
      row.cases = [c, ...row.cases.filter(y => y.target !== c.target || y.wrong !== c.wrong || y.cls !== c.cls)];
      book.set(c.id, row);
    }));
    return [...book.values()].sort((a, b) => b.n - a.n || b.last - a.last).map(({ id, n, cases }) => ({ id, n, cases }));
  }

  /* 记过名字的搭档，最近一起玩的在前 */
  const mates = log => [...new Set(log.map(x => x.mate).filter(Boolean).reverse())];
  /* 只看和某人的两人局，空串是没记名的；一人局不受影响 */
  const withMate = (log, mate) => log.filter(x => x.mode === 'solo' || (x.mate || '') === mate);

  // —— 每日挑战和每周主题的成绩。log 是 { 日期: 得分，null 为没玩完 } ——
  /* 完成几次、过关几次、平均分；只算玩完的，一次都没有时为 null */
  function tally(log) {
    const done = Object.values(log).filter(Number.isInteger);
    return done.length ? { done: done.length, pass: done.filter(n => n >= M.PASS).length, mean: done.reduce((a, b) => a + b, 0) / done.length } : null;
  }
  /* 最长连续完成几天 */
  function longest(log) {
    let best = 0, run = 0, prev = '';
    Object.keys(log).filter(d => Number.isInteger(log[d])).sort().forEach(d => { run = prev && C.shift(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
    return best;
  }
  /* 有成绩的头一个月到这个月，形如 2026-12。跨月的一周，两头的月份都算 */
  function months(daily, weekly, today) {
    const first = [...Object.keys(daily), ...Object.keys(weekly)].map(d => d.slice(0, 7)).sort()[0], out = [];
    let [y, m] = today.split('-').map(Number), s = today.slice(0, 7);
    do { out.unshift(s); if (!--m) { m = 12; y--; } s = `${y}-${String(m).padStart(2, '0')}`; } while (first && s >= first && out.length < 60); // 从这个月往前数，日期错乱时也不会数到没完
    return out;
  }
  /* 一个月的日历，周一开头，固定六行，不在这个月的格子为 null；weeks 是和这个月有重叠、又有成绩的周 */
  function calendar(month, daily, weekly) {
    const first = month + '-01', from = C.shift(first, -C.weekday(first)), all = Array.from({ length: 42 }, (_, i) => C.shift(from, i));
    const read = (log, day) => ({ day, score: Object.prototype.hasOwnProperty.call(log, day) ? log[day] : undefined });
    return { cells: all.map(d => (d.slice(0, 7) === month ? read(daily, d) : null)),
      weeks: all.filter((d, i) => i % 7 === 0 && (d.slice(0, 7) === month || C.shift(d, 6).slice(0, 7) === month)).map(d => read(weekly, d)).filter(x => x.score !== undefined) };
  }

  const api = { tally, longest, months, calendar, KEEP, digest, tidy, add, summary, lexicon, apart, again, settle, traps, mates, withMate };
  root.TY = Object.assign(root.TY || {}, { profile: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
