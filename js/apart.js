/* 默契挑战里两人想得有多不一样：找出正好相反的图标，挑一局里差得最远的一题。纯函数，揭晓后才用。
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

  /* 一局里想得最不一样的一题：先看有没有相反的，再看对上几个、有几个没对上，同样的取先出现的。
     两人都配完才算；都对上两个以上又没有相反的，说不上不一样，为 null。
     odd 和 clash 按座位排，第一份总是甲的，和这一题谁先配无关 */
  function farthest(m) {
    const all = M.results(m).flatMap((x, round) => {
      if (!x || x.reason !== 'pair') return [];
      const g = m.games[round], [a, b] = g.versions.map(E.snapshot), hit = clash(a, b), sides = [odd(a, x.same.a), odd(b, x.same.b)], flip = M.roles(m, round).author !== M.SEATS[0];
      if (!hit && x.points > 1) return [];
      return [{ round, target: g.target, points: x.points, odd: flip ? sides.reverse() : sides, clash: hit && flip ? hit.reverse() : hit }];
    }).filter(x => x.odd.some(l => l.length));
    const size = x => x.odd.flat().length;
    return all.sort((x, y) => !!y.clash - !!x.clash || x.points - y.points || size(y) - size(x) || x.round - y.round)[0] || null;
  }

  // —— 档案里留的一条：[词, 甲的图标, 乙的图标]，相反的一对放在各自最前面 ——
  const first = (list, id) => [id, ...list.filter(x => x !== id)];
  const brief = x => x && [x.target, ...x.odd.map((l, i) => [...new Set(x.clash ? first(l, x.clash[i]) : l)])];
  const isIcons = l => Array.isArray(l) && l.length <= J.TWIN_CAP && l.every(id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ICONS, id));
  const isBrief = x => Array.isArray(x) && x.length === 3 && typeof x[0] === 'string' && x[0].length > 0 && x[0].length <= 20 && isIcons(x[1]) && isIcons(x[2]) && x[1].length + x[2].length > 0;

  const api = { FOES, isFoe, clash, odd, farthest, brief, isBrief };
  root.TY = Object.assign(root.TY || {}, { apart: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
