/* 本地规则型 AI，纯函数。
   猜者 guess 只读 view(局面,'guesser')，出题者 author 只读 view(局面,'author')。
   两者共用公开的词义资料，不接触裁判的完整局面。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { BOOK } = T.words || require('./words.js');
  const E = T.editor || require('./editor.js');
  const P = { cls: 4, link: 2, noLink: -2, hit: 2, miss: -1 };
  const VERSIONS = 3;

  const sum = parts => parts.reduce((t, p) => t + (p.delta || 0), 0);
  const attrParts = (clue, owner) => clue.attrs.map(id =>
    ({ no: clue.no, id, delta: owner.attrs.includes(id) || owner.also.includes(id) ? P.hit : P.miss }));

  /* 副组与候选词的相关事物一对一配对，取总分最高的一种 */
  function pair(clues, links) {
    if (!clues.length) return [];
    const [c, ...rest] = clues;
    // 没有同类事物：整组只扣一次，组内属性不再计（delta 为 null）
    let best = [{ no: c.no, id: c.cls, delta: P.noLink }, ...c.attrs.map(id => ({ no: c.no, id, delta: null })), ...pair(rest, links)];
    links.forEach((l, i) => {
      if (l.cls !== c.cls) return;
      const parts = [{ no: c.no, id: c.cls, delta: P.link }, ...attrParts(c, l), ...pair(rest, links.filter((_, j) => j !== i))];
      if (sum(parts) > sum(best)) best = parts;
    });
    return best;
  }

  /* 一个词对一版线索的得分与逐图标明细，明细顺序与线索一致 */
  function score(name, snapshot) {
    const w = BOOK[name], main = snapshot.find(c => c.no === 1), subs = snapshot.filter(c => c.no !== 1);
    const parts = [{ no: 1, id: main.cls, delta: main.cls === w.cls ? P.cls : 0 }, ...attrParts(main, w), ...pair(subs, w.links)];
    return { word: name, total: sum(parts), parts };
  }

  /* 平分抽签：只由公开种子和第几猜决定 */
  function draw(seed, k, n) {
    let t = (seed ^ Math.imul(k + 1, 0x9E3779B1)) >>> 0;
    t = Math.imul(t ^ (t >>> 15), 0x85EBCA6B);
    t = Math.imul(t ^ (t >>> 13), 0xC2B2AE35);
    return ((t ^ (t >>> 16)) >>> 0) % n;
  }

  const remaining = v => v.words.filter(w => !v.guesses.some(g => g.word === w));

  function guess(v) {
    const now = v.snapshots[v.snapshots.length - 1];
    const ranking = remaining(v).map(w => score(w, now)).sort((a, b) => b.total - a.total); // 稳定排序，平分保持候选顺序
    const tied = ranking.filter(r => r.total === ranking[0].total).map(r => r.word);
    return { word: tied[draw(v.seed, v.guesses.length, tied.length)], tied, ranking };
  }

  // —— 出题 ——
  /* 谜底与最强干扰项的分差；大于 0 即唯一领先 */
  function gap(target, groups, rest) {
    const s = E.snapshot(groups);
    return score(target, s).total - Math.max(...rest.filter(w => w !== target).map(w => score(w, s).total));
  }
  const row = (cls, attrs) => [cls, ...attrs, null, null, null].slice(0, E.SLOTS);
  const swap = (groups, g, r) => groups.map((old, i) => (i === g ? r : old));

  /* 加一个属性，或一整组相关事物。加不了返回 null */
  function add(w, groups, step) {
    let next;
    if (step.link) {
      const g = groups.findIndex((r, i) => i > 0 && !r[0]);
      if (g < 0) return null;
      next = swap(groups, g, row(step.link.cls, step.link.attrs));
    } else {
      const s = groups[0].indexOf(null);
      if (s < 1 || groups[0].includes(step.attr)) return null;
      next = swap(groups, 0, groups[0].map((x, i) => (i === s ? step.attr : x)));
    }
    return E.validate(next).length ? null : next;
  }
  const options = (w, groups) => [
    ...w.attrs.map(attr => add(w, groups, { attr })),
    ...w.links.filter(l => !groups.some((r, i) => i > 0 && r[0] === l.cls)).map(link => add(w, groups, { link }))
  ].filter(Boolean);

  const base = (w, attr) => [row(w.cls, [attr]), row(null, []), row(null, [])];
  /* 第一版：选同分或更高的候选最少的属性 */
  function opening(w, rest) {
    const rivals = g => { const s = E.snapshot(g), t = score(w.name, s).total; return rest.filter(x => score(x, s).total >= t).length; };
    return w.attrs.map(a => base(w, a)).reduce((a, b) => (rivals(b) < rivals(a) ? b : a));
  }
  /* 后续版：选分差最大的增补，同分取资料中靠前的 */
  function extend(w, groups, rest) {
    const all = options(w, groups);
    return all.length ? all.reduce((a, b) => (gap(w.name, b, rest) > gap(w.name, a, rest) ? b : a)) : null;
  }
  /* 贪心地走到第三版，返回从下一版起的各版；中途无路则返回 null */
  function greedy(w, last, made, rest) {
    const out = [];
    for (let i = made; i < VERSIONS; i++) {
      last = i ? extend(w, last, rest) : opening(w, rest);
      if (!last) return null;
      out.push(last);
    }
    return gap(w.name, last, rest) > 0 ? out : null;
  }
  function reviewed(name) {
    const w = BOOK[name], [first, ...more] = w.path, out = [base(w, first)];
    more.forEach(id => {
      const l = w.links.find(x => x.cls === id), last = out[out.length - 1];
      out.push(last && add(w, last, l ? { link: l } : { attr: id }));
    });
    return out;
  }

  function author(v) {
    const w = BOOK[v.target], made = v.snapshots.length, rest = remaining(v);
    const plan = greedy(w, v.lastGroups, made, rest);
    if (plan) return { groups: plan[0], source: 'greedy' };
    const safe = reviewed(v.target);
    if (!made || !E.changed(safe[made - 1], v.lastGroups)) return { groups: safe[made], source: 'reviewed' };
    return { groups: extend(w, v.lastGroups, rest), source: 'best' };
  }

  const api = { P, VERSIONS, score, draw, guess, author, reviewed, gap };
  root.TY = Object.assign(root.TY || {}, { ai: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
