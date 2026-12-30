// 难度模拟，不属于回归。运行：node tests/sim.js
// 用程序代替玩家，只能比较各难度的相对高低，不代表真人感受。
const { GROUPS, BOOK } = require('../js/words.js');
const { ICONS } = require('../js/icons.js');
const E = require('../js/editor.js');
const J = require('../js/judge.js');
const A = require('../js/ai.js');
const M = require('../js/match.js');

const rng = s => () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
const ATTRS = Object.keys(ICONS).filter(id => ICONS[id].kind === 'attr');
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

/* 新手式出题：先写物类和一两个属性，再逐版补一组；每个属性有四分之一的机会随手乱放 */
function novice(v, rand) {
  const w = BOOK[v.target], pick = list => { const l = rand() < 0.25 ? ATTRS : list; return l[Math.floor(rand() * l.length)]; };
  const g = v.lastGroups ? v.lastGroups.map(r => r.slice()) : [[w.cls, null, null, null], [null, null, null, null], [null, null, null, null]];
  const put = (r, list) => { const s = r.indexOf(null), id = pick(list); if (s > 0 && !r.includes(id) && g.flat().filter(Boolean).length < v.cap) r[s] = id; };
  const n = v.snapshots.length;
  if (!n) { put(g[0], w.attrs); put(g[0], w.attrs); put(g[0], w.attrs); }
  else if (w.links[n - 1] && g.flat().filter(Boolean).length < v.cap) { g[n][0] = w.links[n - 1].cls; put(g[n], w.links[n - 1].attrs); }
  return g;
}
function single(words, target, level, seed, author) {
  let st = J.create(1, words, target, seed, M.LEVELS[level]);
  const rivals = [];
  const send = (seat, a) => { const r = J.act(st, { id: 1, seq: st.seq, seat, ...a }); if (r.error) throw new Error(r.error); st = r.state; };
  while (st.phase !== 'done') {
    let groups = author(J.view(st, 'author'));
    if (J.publishErrors(groups, J.view(st, 'author').lastGroups, J.view(st, 'author').cap).length) groups = A.author(J.view(st, 'author'), level).groups;
    send('author', { type: 'publish', groups });
    const g = A.guess(J.view(st, 'guesser')); rivals.push(g.tied.length);
    send('guesser', { type: 'guess', word: g.word });
  }
  return { points: J.settle(st.guesses, st.gaveUp).points, rivals };
}
const rows = Object.keys(M.LEVELS).map(level => {
  const ai = [], raw = [], ties = [[], []];
  GROUPS.forEach(g => g.words.forEach((t, k) => { for (let s = 0; s < 200; s++) {
    const x = single(g.words, t, level, s, v => A.author(v, level)); ai.push(x.points);
    x.rivals.slice(0, 2).forEach((n, i) => ties[i].push(n));
    const rand = rng(s * 97 + k + 1); raw.push(single(g.words, t, level, s, v => novice(v, rand)).points);
  } }));
  const sums = Array.from({ length: 2000 }, (_, s) => M.plan(s).slice(0, M.sizeOf(level)).reduce((sum, q, r) => sum + single(q.words, q.target, level, s + r, v => A.author(v, level)).points, 0));
  return { 难度: level, 首版并列: mean(ties[0]).toFixed(2), 次版并列: mean(ties[1]).toFixed(2), 单题均分: mean(ai).toFixed(2), 新手出题均分: mean(raw).toFixed(2), 整局均分: mean(sums).toFixed(1), 过关率: (100 * mean(sums.map(x => +(x >= M.passOf(level))))).toFixed(0) + '%' };
});
console.table(rows);
