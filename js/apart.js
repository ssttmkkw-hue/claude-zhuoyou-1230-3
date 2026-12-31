/* 揭晓后的话头：默契挑战里两人想得有多不一样、哪几个词值得再配一次，接力翻译里哪一条传得最离谱。纯函数。
   配图写成猜者看到的快照：[{ no, cls, attrs }]。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS } = T.icons || require('./icons.js');
  const J = T.judge || require('./judge.js');
  const E = T.editor || require('./editor.js');
  const M = T.match || require('./match.js');
  /* 意思相反的图标，只收谁看都觉得相反的 */
  const FOES = 'cold hot;fast slow;big small;loud quiet;up fall;joy sad;soft hard;dark glow;bw colorful;round square;surface under'.split(';').map(x => x.split(' '));
  const isFoe = (a, b) => FOES.some(f => f.includes(a) && f.includes(b) && a !== b);

  /* 两份配图里正好相反的一对 [第一个人的, 第二个人的]，没有就是 null。要说的是同一样东西才算：都在第 1 组，或在物类相同的相关事物里 */
  function clash(a, b) {
    for (const x of a) for (const y of b) {
      if ((x.no === 1) !== (y.no === 1) || (x.no > 1 && x.cls !== y.cls)) continue;
      for (const p of x.attrs) for (const q of y.attrs) if (isFoe(p, q)) return [p, q];
    }
    return null;
  }
  /* 各自有、对方没有的图标 */
  const odd = (snap, same) => snap.flatMap(c => [c.cls, ...c.attrs].filter(id => !same.includes(`${c.no}:${id}`)));

  /* 一局里想得不一样的题，最不一样的在前：先看有没有相反的，再看对上几个、有几个没对上，同样的取先出现的。
     两人都配完才算；都对上两个以上又没有相反的，说不上不一样，不列。
     odd 和 clash 按座位排，第一份总是甲的，和这一题谁先配无关 */
  function ranked(m) {
    const all = M.results(m).flatMap((x, round) => {
      if (!x || x.reason !== 'pair') return [];
      const g = m.games[round], [a, b] = g.versions.map(E.snapshot), hit = clash(a, b), sides = [odd(a, x.same.a), odd(b, x.same.b)], flip = M.roles(m, round).author !== M.SEATS[0];
      if (!hit && x.points > 1) return [];
      return [{ round, target: g.target, points: x.points, odd: flip ? sides.reverse() : sides, clash: hit && flip ? hit.reverse() : hit }];
    }).filter(x => x.odd.some(l => l.length));
    const size = x => x.odd.flat().length;
    return all.sort((x, y) => !!y.clash - !!x.clash || x.points - y.points || size(y) - size(x) || x.round - y.round);
  }
  const farthest = m => ranked(m)[0] || null;

  // —— 再配一次：聊过以后，把想得不一样的几个词再配一遍，看有没有靠近 ——
  /* 值得再配的词，最不一样的在前，交给 M.create 的 redo */
  const again = m => ranked(m).slice(0, M.REDO).map(x => ({ word: x.target, before: x.points }));
  /* 再配完的每个词：上次对上几个，这次几个；放弃的 now 为 null */
  const closer = m => M.results(m).flatMap((x, i) => (x ? [{ ...m.redo[i], now: x.reason === 'pair' ? x.points : null }] : []));

  // —— 接力翻译：传得最离谱的一条 ——
  /* 只看没传回原词的。变的次数多的在前，其次看头尾两个词共有的字少，再取先出现的；一条都没变时为 null。
     at 是头一次变样在第几次写词，from 和 to 是那一次前后的词 */
  function wildest(m) {
    return M.results(m).flatMap((x, round) => {
      const g = m.games[round];
      if (!x || !x.drift.length || x.points) return [];
      const words = [g.target, ...g.guesses.map(y => y.word)], last = words[words.length - 1], [a, b] = [g.target, last].map(w => [...new Set(J.letters(w))]), at = x.drift[0];
      return [{ round, target: g.target, last, n: x.drift.length, at, from: words[at], to: words[at + 1], near: a.filter(c => b.includes(c)).length / Math.max(a.length, b.length) }];
    }).sort((x, y) => y.n - x.n || x.near - y.near || x.round - y.round)[0] || null;
  }

  // —— 档案里留的：一局最多三个词，就是能再配的那几个，最不一样的在前。每个是 [词, 甲的图标, 乙的图标]，相反的一对放在各自最前面；再配过的在末尾多一项，是最近一次对上几个 ——
  const first = (list, id) => [id, ...list.filter(x => x !== id)];
  const brief = x => [x.target, ...x.odd.map((l, i) => [...new Set(x.clash ? first(l, x.clash[i]) : l)])];
  const briefs = m => ranked(m).slice(0, M.REDO).map(brief);
  const isIcons = l => Array.isArray(l) && l.length <= J.TWIN_CAP && l.every(id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ICONS, id));
  const isBrief = x => Array.isArray(x) && (x.length === 3 || (x.length === 4 && Number.isInteger(x[3]) && x[3] >= 0 && x[3] <= J.TWIN_CAP)) && typeof x[0] === 'string' && x[0].length > 0 && x[0].length <= 20 && isIcons(x[1]) && isIcons(x[2]) && x[1].length + x[2].length > 0;

  const api = { FOES, isFoe, clash, odd, farthest, again, closer, wildest, briefs, isBrief };
  root.TY = Object.assign(root.TY || {}, { apart: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
