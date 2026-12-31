// 难度模拟，不属于回归。运行：node tests/sim.js
// 用程序代替玩家，只能比较各难度的相对高低，不代表真人感受。
const { GROUPS, BOOK } = require('../js/words.js');
const { ICONS } = require('../js/icons.js');
const E = require('../js/editor.js');
const J = require('../js/judge.js');
const A = require('../js/ai.js');
const M = require('../js/match.js');
const C = require('../js/calendar.js');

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
/* 放满了又没有新东西可写时，新手去掉最后一个属性 */
const drop = groups => { const g = groups.map(r => r.slice()); const r = [...g].reverse().find(x => x.slice(1, 4).some(Boolean)); for (let s = 3; s; s--) if (r[s]) { r[s] = null; break; } return g; };
function single(words, target, level, seed, author) {
  let st = J.create(1, words, target, seed, M.LEVELS[level], true);
  const rivals = [], wrong = [];
  const send = (seat, a) => { const r = J.act(st, { id: 1, seq: st.seq, seat, ...a }); if (r.error) throw new Error(r.error); st = r.state; };
  while (st.phase !== 'done') {
    let groups = author(J.view(st, 'author'));
    if (J.publishErrors(groups, J.view(st, 'author').lastGroups, J.view(st, 'author').cap, true).length) groups = A.author(J.view(st, 'author'), level).groups || drop(groups);
    send('author', { type: 'publish', groups });
    const g = A.guess(J.view(st, 'guesser')); rivals.push(g.tied.length);
    if (g.word !== target) wrong.push([g.word, J.view(st, 'guesser').snapshots.at(-1)]);
    send('guesser', { type: 'guess', word: g.word });
  }
  return { points: J.settle(st.guesses, st.gaveUp).points, rivals, wrong };
}
// 进阶的候选词换成相像的六个；另列一行用原题组，看换词的影响
const POOL = GROUPS.flatMap(g => g.words), rows = [...Object.keys(M.LEVELS), 'hard-old'].map(name => {
  const close = name === 'hard', level = name.split('-')[0];
  const ai = [], raw = [], ties = [[], []];
  GROUPS.forEach(g => g.words.forEach((t, k) => { for (let s = 0; s < 200; s++) {
    const words = close ? A.rack(t, POOL, s) : g.words, x = single(words, t, level, s, v => A.author(v, level)); ai.push(x.points);
    x.rivals.slice(0, 2).forEach((n, i) => ties[i].push(n));
    const rand = rng(s * 97 + k + 1); raw.push(single(words, t, level, s, v => novice(v, rand)).points);
  } }));
  const sums = Array.from({ length: 2000 }, (_, s) => M.plan(s, undefined, 'all', close).slice(0, M.sizeOf(level)).reduce((sum, q, r) => sum + single(q.words, q.target, level, s + r, v => A.author(v, level)).points, 0));
  return { 难度: name, 首版并列: mean(ties[0]).toFixed(2), 次版并列: mean(ties[1]).toFixed(2), 单题均分: mean(ai).toFixed(2), 新手出题均分: mean(raw).toFixed(2), 整局均分: mean(sums).toFixed(1), 过关率: (100 * mean(sums.map(x => +(x >= M.passOf(level))))).toFixed(0) + '%' };
});
console.table(rows);

// 关系图标对 AI 猜词的影响：新手出题时，每写一组相关事物就按下列方式附上关系
const { RELS } = require('../js/icons.js'), KINDS = Object.keys(RELS).filter(r => r !== 'not');
const WAYS = {
  不写: () => null,
  写对: (w, cls) => (w.links.find(l => l.cls === cls) || { rel: [] }).rel[0] || null,
  乱写: (w, cls, rand) => KINDS[Math.floor(rand() * KINDS.length)]
};
console.table(Object.entries(WAYS).map(([name, pick]) => {
  const out = { 关系: name };
  ['normal', 'hard'].forEach(level => {
    const got = [];
    GROUPS.forEach(g => g.words.forEach((t, k) => { for (let s = 0; s < 200; s++) {
      const rand = rng(s * 97 + k + 1), luck = rng(s * 31 + k + 7);
      got.push(single(g.words, t, level, s, v => novice(v, rand).map((r, i) => { const x = i && r[0] && r.length === 4 && [...r, pick(BOOK[t], r[0], luck)]; return x && x[4] && v.cap === 8 ? x : r; })).points);
    } }));
    out[level + ' 均分'] = mean(got).toFixed(3); out[level + ' 失败率'] = (100 * mean(got.map(x => +!x))).toFixed(2) + '%';
  });
  return out;
}));

// 不典型的说法：玩家每个属性有一半机会选词库列为「不典型」的。同一批线索，比较 AI 认不认这些属性和相近图标
const strip = () => { const kept = Object.values(BOOK).map(w => [w, w.far]), near = { ...A.NEAR }; Object.values(BOOK).forEach(w => { w.far = []; }); Object.keys(near).forEach(k => delete A.NEAR[k]); return () => { kept.forEach(([w, far]) => { w.far = far; }); Object.assign(A.NEAR, near); }; };
const FARS = Object.fromEntries(Object.values(BOOK).map(w => [w.name, w.far]));
const loose = (t, seed, odd) => { // 首版：物类加两个属性，直接看 AI 第一次猜不猜得中
  const w = BOOK[t], rand = rng(seed), one = () => { const l = rand() < odd && FARS[t].length ? FARS[t] : w.attrs; return l[Math.floor(rand() * l.length)]; };
  for (let i = 0; i < 5; i++) rand(); // 小种子的头几个数偏小，先丢掉
  return [[w.cls, ...new Set([one(), one()]), null, null].slice(0, 4), [null, null, null, null], [null, null, null, null]];
};
const first = odd => { let hit = 0, all = 0; GROUPS.forEach(g => g.words.forEach((t, k) => { for (let s = 1; s <= 200; s++) { all++; hit += A.guess({ seed: s, words: g.words, guesses: [], snapshots: [E.snapshot(loose(t, s * 97 + k, odd))] }).word === t; } })); return (100 * hit / all).toFixed(1) + '%'; };
const ODDS = { 全用典型的: 0, 一半不典型: 0.5, 全不典型: 1 }, back = strip(), without = Object.values(ODDS).map(first); back();
console.table(Object.keys(ODDS).map((name, i) => ({ 首版两个属性: name, '不认时首猜命中': without[i], '认时首猜命中': first(ODDS[name]) })));

// AI 的联想能力要不要随难度变：同一批新手出题，属性一半不典型，比较 AI 认得全和「只认典型说法」时整题的结果
const wide = (v, rand) => { // 与 novice 相同，只是每个属性有一半机会换成不典型的
  const w = BOOK[v.target], far = FARS[v.target];
  const g = v.lastGroups ? v.lastGroups.map(r => r.slice()) : [[w.cls, null, null, null], [null, null, null, null], [null, null, null, null]];
  const put = (r, list) => { const l = rand() < 0.5 && far.length ? far : list, id = l[Math.floor(rand() * l.length)], s = r.indexOf(null); if (s > 0 && !r.includes(id) && g.flat().filter(Boolean).length < v.cap) r[s] = id; };
  const n = v.snapshots.length, link = w.links[n - 1];
  if (!n) { put(g[0], w.attrs); put(g[0], w.attrs); }
  else if (link && g.flat().filter(Boolean).length < v.cap) { g[n][0] = link.cls; put(g[n], link.attrs); }
  return g;
};
const trial = level => { const got = []; GROUPS.forEach(g => g.words.forEach((t, k) => { for (let s = 1; s <= 60; s++) { const rand = rng(s * 97 + k), words = level === 'hard' ? A.rack(t, POOL, s) : g.words; for (let i = 0; i < 5; i++) rand(); got.push(single(words, t, level, s, v => wide(v, rand)).points); } })); return [mean(got).toFixed(2), (100 * mean(got.map(x => +!x))).toFixed(1) + '%']; };
const LV = ['mini', 'normal', 'mid', 'hard'], know = LV.map(trial), undo = strip(), narrow = LV.map(trial); undo();
console.table(LV.map((level, i) => ({ 难度: level, 认得全均分: know[i][0], 认得全失败: know[i][1], 只认典型均分: narrow[i][0], 只认典型失败: narrow[i][1] })));
/* 最少图标：玩家每版从「这个词说得通的属性」里随手挑一个（不看别的候选），AI 有把握才猜。看随便挑能得几分，也看有几种说法 */
for (const heed of [false, true]) { // heed：分不清以后，避开标了 ≈ 的词也有的属性
  const rand = rng(17), pts = [], ways = [];
  M.create({ id: 'x', mode: 'few', seed: 1 }); // 确认这种玩法还在
  for (let seed = 0; seed < 400; seed++) M.fewPlan(seed).forEach(({ words, target }) => {
    const w = BOOK[target], bag = [...w.attrs, ...w.also], out = []; let got = 0, near = [];
    for (let i = 0; i < 3 && !got; i++) {
      const ok = bag.filter(a => !near.some(x => BOOK[x].attrs.includes(a) || BOOK[x].also.includes(a))), l = ok.length ? ok : bag, id = l[Math.floor(rand() * l.length)]; bag.splice(bag.indexOf(id), 1); const g = A.guess({ seed, words, guesses: out, snapshots: [[{ no: 1, cls: w.cls, attrs: [id] }]] });
      if (g.tied.length > 1) { if (heed) near = g.tied.filter(x => x !== target); continue; }
      if (g.word === target) got = 3 - i; else out.push({ word: g.word });
    }
    pts.push(got); ways.push(A.duets(target, words).length);
  });
  const sum = Array.from({ length: 400 }, (_, i) => pts.slice(i * 6, i * 6 + 6).reduce((a, b) => a + b, 0));
  console.log(`最少图标，${heed ? '避开分不清的' : '随手挑'}：单题均分 ${mean(pts).toFixed(2)}，没猜中 ${(100 * mean(pts.map(x => +!x))).toFixed(0)}%，整局均分 ${mean(sum).toFixed(1)}，过关率 ${(100 * mean(sum.map(x => +(x >= M.PASS)))).toFixed(0)}%；平均 ${mean(ways).toFixed(1)} 种说法，只有一种的占 ${(100 * mean(ways.map(x => +(x === 1)))).toFixed(0)}%`);
}
/* 每周主题：双方都用本地 AI 的策略，熟练难度，看各主题难易是否接近 */
{
  const { THEMES } = require('../js/words.js');
  console.table(THEMES.map(t => {
    const sums = Array.from({ length: 1000 }, (_, s) => M.plan(s, t.bank, t.id).reduce((sum, q, r) => sum + single(q.words, q.target, C.DAILY, s + r, v => A.author(v, C.DAILY)).points, 0));
    return { 主题: t.name, 题组数: t.groups.length, 整局均分: mean(sums).toFixed(1), 过关率: (100 * mean(sums.map(x => +(x >= M.PASS)))).toFixed(0) + '%' };
  }));
}
/* 逐词抽查：新手出题（首版两个属性，之后逐版补一组相关事物，四分之一乱放），列出最难猜中的词。
   分两种新手：只从 attrs 挑的，和从词库认得的全部属性挑的。attrs 每个都和同组别的词共有，彩虹的「多彩」、钢琴的「黑白」都不在里面，只看前一种会把词冤枉成难词 */
{
  const one = (t, words, s, wide) => {
    const w = BOOK[t], rand = rng(s * 97 + 3), out = [], snaps = [], bag = x => (wide ? [...x.attrs, ...x.also] : x.attrs), g = [[w.cls], [], []]; for (let i = 0; i < 5; i++) rand();
    const put = (r, list) => { const l = rand() < 0.25 ? ATTRS : list, id = l[Math.floor(rand() * l.length)]; if (!r.includes(id)) r.push(id); };
    for (let k = 0; k < 3; k++) {
      if (!k) { put(g[0], bag(w)); put(g[0], bag(w)); } else { const l = w.links[k - 1]; g[k] = [l.cls]; put(g[k], wide ? [...l.attrs, ...(l.also || [])] : l.attrs); }
      snaps.push(g.filter(r => r.length).map((r, i) => ({ no: i + 1, cls: r[0], attrs: r.slice(1) })));
      const x = A.guess({ seed: s, words, guesses: out, snapshots: snaps });
      if (x.word === t) return [3 - k, out]; out.push({ word: x.word });
    }
    return [0, out];
  };
  for (const wide of [false, true]) {
    const rows = GROUPS.flatMap(g => g.words.map(t => { const pts = [], mix = {}; for (let s = 1; s <= 400; s++) { const [p, out] = one(t, g.words, s, wide); pts.push(p); out.forEach(x => { mix[x.word] = (mix[x.word] || 0) + 1; }); } return { 词: t, 单题均分: mean(pts).toFixed(2), 失败率: (100 * mean(pts.map(x => +!x))).toFixed(1) + '%', 最常猜成: Object.entries(mix).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join('、') }; }));
    console.log(wide ? '从认得的全部属性里挑' : '只从常用属性里挑'); console.table(rows.sort((a, b) => a.单题均分 - b.单题均分).slice(0, 12));
  }
}
