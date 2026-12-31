/* 本地规则型 AI，纯函数。
   猜者 guess 只读 view(局面,'guesser')，出题者 author 只读 view(局面,'author')。
   两者共用公开的词义资料，不接触裁判的完整局面。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { BOOK, GROUPS } = T.words || require('./words.js');
  const { ICONS } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const P = { cls: 4, link: 2, noLink: -2, hit: 2, miss: -1, weak: 1, weakHit: 1, rel: 1, not: -2 };
  const VERSIONS = 3, ALSO = 6; // ALSO：不列在 attrs 里的属性，典型程度排在最后

  // —— 玩家教过的联想：{ 词: { attrs: [属性], links: { 物类: [属性] } } }，公开资料，只影响机器猜词 ——
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isKind = (id, kind) => typeof id === 'string' && own(ICONS, id) && ICONS[id].kind === kind;
  const attrsOf = x => (Array.isArray(x) ? [...new Set(x)].filter(id => isKind(id, 'attr')) : []);
  /* 返回干净的副本，认不出的内容直接丢掉 */
  function tidy(taught) {
    const out = {}, obj = x => (x && typeof x === 'object' ? x : {});
    Object.keys(obj(taught)).filter(w => own(BOOK, w)).forEach(w => {
      const t = obj(taught[w]), attrs = attrsOf(t.attrs), links = {};
      Object.keys(obj(t.links)).filter(c => isKind(c, 'class')).forEach(c => { links[c] = attrsOf(t.links[c]); });
      if (attrs.length || Object.keys(links).length) out[w] = { attrs, links };
    });
    return out;
  }
  const has = (w, cls) => BOOK[w].links.some(l => l.cls === cls);
  /* 词条加上教过的内容 */
  function known(name, taught) {
    const w = BOOK[name], t = taught && own(taught, name) ? taught[name] : null;
    if (!t) return w; // 教过的整组按主要相关事物算，不再是弱关联
    return Object.assign({}, w, { also: [...w.also, ...t.attrs], links: [
      ...w.links.map(l => (own(t.links, l.cls) ? Object.assign({}, l, { also: [...l.also, ...t.links[l.cls]] }) : l)),
      ...Object.keys(t.links).filter(c => !has(name, c)).map(cls => ({ cls, note: '', attrs: [], also: t.links[cls] }))] });
  }
  /* 谜底在各版线索里被扣分的地方，每项可单独教：
     { cls: null, attrs: [属性] } 主组属性；{ cls, attrs: [属性] } 副组属性；{ cls, attrs, link: true } 整组没对上 */
  function missed(name, snapshots, taught) {
    const out = [], add = x => { if (!out.some(y => JSON.stringify(y) === JSON.stringify(x))) out.push(x); };
    const w = known(name, taught);
    snapshots.forEach(snap => {
      const { parts } = score(name, snap, taught);
      snap.forEach(c => {
        const mine = parts.filter(p => p.no === c.no);
        if (c.no > 1 && (mine[0].delta === P.noLink || (mine[0].weak && mine.some(p => !p.rel && !p.delta)))) { if (!w.links.some(l => l.cls === c.cls)) add({ cls: c.cls, attrs: [...c.attrs].sort(), link: true }); }
        else mine.slice(1).filter(p => p.delta === P.miss || p.near).forEach(p => add({ cls: c.no > 1 ? c.cls : null, attrs: [p.id] }));
      });
    });
    return out;
  }
  const isTaught = (taught, name, x) => {
    const t = own(taught, name) ? taught[name] : null, list = t && (x.cls ? own(t.links, x.cls) && t.links[x.cls] : t.attrs);
    return !!list && x.attrs.every(a => list.includes(a));
  };
  /* 教会或忘掉一项，返回新资料 */
  function teach(taught, name, x, on = true) {
    const all = tidy(taught), t = all[name] || (all[name] = { attrs: [], links: {} });
    const mix = list => (on ? [...list, ...x.attrs] : list.filter(a => !x.attrs.includes(a)));
    if (!x.cls) t.attrs = mix(t.attrs);
    else if (!on && x.link) delete t.links[x.cls];
    else {
      t.links[x.cls] = mix(t.links[x.cls] || []);
      if (!t.links[x.cls].length && has(name, x.cls)) delete t.links[x.cls];
    }
    return tidy(all);
  }

  const sum = parts => parts.reduce((t, p) => t + (p.delta || 0), 0);
  /* 意思相近的图标：词库只写了其中一个时，用另一个也不扣分。只收换着用很自然的，不收因果关系 */
  const NEAR = {};
  'glow twinkle;water surface;water under;loud music;smell tasty;fly up;dark secret;joy party;pink love;round spin;watch read'.split(';').map(x => x.split(' '))
    .forEach(([a, b]) => { (NEAR[a] = NEAR[a] || []).push(b); (NEAR[b] = NEAR[b] || []).push(a); });
  const owns = (owner, id) => owner.attrs.includes(id) || owner.also.includes(id);
  /* 常用的加 2；不典型的加 1；只是意思相近的记 0，标上 near；都不是才扣 1 */
  const attrParts = (clue, owner) => clue.attrs.map(id => {
    if (owns(owner, id)) return { no: clue.no, id, delta: P.hit };
    if (owner.far && owner.far.includes(id)) return { no: clue.no, id, delta: P.weakHit };
    return (NEAR[id] || []).some(x => owns(owner, x)) ? { no: clue.no, id, delta: 0, near: true } : { no: clue.no, id, delta: P.miss };
  });
  /* 弱关联：物类和属性各加一点，没列出的属性记 0，不倒扣 */
  const weakParts = (clue, owner) => [{ no: clue.no, id: clue.cls, delta: P.weak, weak: true },
    ...clue.attrs.map(id => ({ no: clue.no, id, delta: owner.attrs.includes(id) ? P.weakHit : 0 }))];

  /* 关系：配上相关事物后，说对了加 1，不对或没收录都不扣。没配上时不计 */
  const relParts = (clue, l) => (clue.rel ? [{ no: clue.no, id: clue.rel, rel: true, delta: !l ? null : (l.rel || []).includes(clue.rel) ? P.rel : 0 }] : []);
  /* 「不是」：不找相关事物，只看候选词自己有没有这些属性，有就扣。没有也不加分，免得没收录的属性变成加分 */
  const notParts = (clue, w) => [{ no: clue.no, id: clue.cls, delta: null },
    ...clue.attrs.map(id => ({ no: clue.no, id, delta: w.attrs.includes(id) || w.also.includes(id) ? P.not : 0 })), { no: clue.no, id: clue.rel, rel: true, delta: null }];

  /* 第 2、3 组与候选词的相关事物一对一配对，取总分最高的一种 */
  function pair(clues, links, w) {
    if (!clues.length) return [];
    const [c, ...rest] = clues;
    if (c.rel === 'not') return [...notParts(c, w), ...pair(rest, links, w)];
    // 没有同类事物：整组只扣一次，组内属性不再计（delta 为 null）
    let best = [{ no: c.no, id: c.cls, delta: P.noLink }, ...c.attrs.map(id => ({ no: c.no, id, delta: null })), ...relParts(c), ...pair(rest, links, w)];
    links.forEach((l, i) => {
      if (l.cls !== c.cls) return;
      const parts = [...(l.also ? [{ no: c.no, id: c.cls, delta: P.link }, ...attrParts(c, l)] : weakParts(c, l)), ...relParts(c, l), ...pair(rest, links.filter((_, j) => j !== i), w)];
      if (sum(parts) > sum(best)) best = parts;
    });
    return best;
  }

  /* 一个词对一版线索的得分与逐图标明细，明细顺序与线索一致 */
  function score(name, snapshot, taught) {
    const w = known(name, taught), main = snapshot.find(c => c.no === 1), subs = snapshot.filter(c => c.no !== 1);
    const parts = [{ no: 1, id: main.cls, delta: main.cls === w.cls ? P.cls : 0 }, ...attrParts(main, w), ...pair(subs, [...w.links, ...(w.weak || [])], w)];
    return { word: name, total: sum(parts), parts };
  }

  /* 猜错的词在哪几组和谜底一样说得通：没有哪组把两者分开，就从这些组改起。按公开词库算，组号从小到大 */
  function blur(target, wrong, snapshot, taught) {
    const [mine, other] = [target, wrong].map(w => score(w, snapshot, taught).parts), of = (parts, no) => sum(parts.filter(p => p.no === no));
    return snapshot.map(c => c.no).filter(no => of(other, no) >= of(mine, no));
  }

  /* 最容易误会的图标：给猜错的词加分、给谜底少加分最多的那个。差不出来（两个词都说得通）时为 null */
  function trip(target, wrong, snapshot, taught) {
    const [mine, other] = [target, wrong].map(w => score(w, snapshot, taught).parts), val = p => p.delta || 0;
    const list = mine.map((p, i) => ({ no: p.no, id: p.id, target: val(p), wrong: val(other[i]) })), lead = x => x.wrong - x.target;
    const worst = list.reduce((a, b) => (lead(b) > lead(a) ? b : a));
    return lead(worst) > 0 ? worst : null;
  }

  /* 怎么把谜底和猜错的词分开：各挑一个属性、一样相关事物，返回 { attr, cls, both }，没有就是 null。
     both 是一起用就能压过全部候选的两个属性，只在 attr 和 cls 单用都压不过时才给。
     先要和猜错的词分得够开（多两分以上），再依次看：不绕弯、同时分得开的其余候选多、分差大、更典型。words 是这一题的候选词，不给就用同组的 */
  const APART = 2;
  function part(target, wrong, words = GROUPS.find(g => g.words.includes(target)).words) {
    const w = BOOK[target], over = (word, clue) => score(target, clue).total - score(word, clue).total, others = words.filter(x => x !== target && x !== wrong), base = word => over(word, [main([])]), main = attrs => ({ no: 1, cls: w.cls, attrs });
    const best = (ids, clue) => {
      const gain = (word, id) => over(word, clue(id)) - base(word), all = ids.map(id => ({ id, n: gain(wrong, id), plain: !w.loose.includes(id), wide: others.filter(x => gain(x, id) >= APART).length })).filter(x => x.n > 0);
      const top = all.sort((a, b) => (b.n >= APART) - (a.n >= APART) || b.plain - a.plain || b.wide - a.wide || b.n - a.n)[0];
      return top ? top.id : null;
    };
    const group = id => [main([]), { no: 2, cls: id, attrs: [] }], lead = clue => Math.min(...[wrong, ...others].map(x => over(x, clue)));
    const attr = best([...w.attrs, ...w.also], id => [main([id])]), cls = best(w.links.map(l => l.cls), group);
    if ((attr && lead([main([attr])]) > 0) || (cls && lead(group(cls)) > 0)) return { attr, cls, both: null };
    /* 先要压得够开，再依次看：带着上面说的那个属性、常用的多、分差大 */
    const ids = [...w.attrs, ...w.also].filter(id => !w.loose.includes(id)), usual = x => x.ids.filter(id => w.attrs.includes(id)).length;
    const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map(b => ({ ids: b === attr ? [b, a] : [a, b], n: lead([main([a, b])]) }))).filter(x => x.n > 0);
    const top = pairs.sort((x, y) => (y.n >= APART) - (x.n >= APART) || y.ids.includes(attr) - x.ids.includes(attr) || usual(y) - usual(x) || y.n - x.n)[0];
    return { attr, cls, both: top ? top.ids : null };
  }

  // —— 相像的候选词：进阶难度用，从同一物类的全部词里挑，不限原来的题组 ——
  const marks = w => new Set([...w.attrs, ...w.also.filter(id => !w.sure.includes(id)), ...w.links.map(l => '/' + l.cls)]);
  /* 两个词有多像，0 到 1：共有的属性和相关物类占多少 */
  function alike(a, b) {
    const x = marks(BOOK[a]), y = marks(BOOK[b]), both = [...x].filter(k => y.has(k)).length;
    return 2 * both / (x.size + y.size);
  }
  const NEAREST = 6; // 从最像的六个里抽五个，同一个谜底不会总是同一排候选
  /* 谜底加五个最像的词，次序打乱。pool 是能用的全部词 */
  function rack(target, pool, seed) {
    const near = pool.filter(w => w !== target && BOOK[w].cls === BOOK[target].cls).map((w, i) => ({ w, i, d: alike(target, w) }))
      .sort((a, b) => b.d - a.d || a.i - b.i).slice(0, NEAREST).map(x => x.w);
    if (near.length > 5) near.splice(draw(seed, 700, near.length), 1);
    const all = [target, ...near], out = [];
    while (all.length) out.push(all.splice(draw(seed, 710 + all.length, all.length), 1)[0]);
    return out;
  }

  /* 平分抽签：只由公开种子和第几猜决定 */
  function draw(seed, k, n) {
    let t = (seed ^ Math.imul(k + 1, 0x9E3779B1)) >>> 0;
    t = Math.imul(t ^ (t >>> 15), 0x85EBCA6B);
    t = Math.imul(t ^ (t >>> 13), 0xC2B2AE35);
    return ((t ^ (t >>> 16)) >>> 0) % n;
  }

  const remaining = v => v.words.filter(w => !v.guesses.some(g => g.word === w));

  /* 同分时先看这些属性在谁身上更典型：词库的 attrs 越靠前越典型，also 排在最后。只比第 1 组，各词命中的个数不同时没法比，照旧抽签 */
  function keen(tied, snapshot, taught) {
    const main = snapshot.find(c => c.no === 1), rank = w => { const o = known(w, taught), hit = main.attrs.filter(id => owns(o, id)); return { n: hit.length, at: hit.reduce((t, id) => t + (o.attrs.includes(id) ? o.attrs.indexOf(id) : ALSO), 0) }; };
    const list = tied.map(w => ({ w, ...rank(w) }));
    if (!main.attrs.length || list.some(x => x.n !== list[0].n || BOOK[x.w].cls !== BOOK[list[0].w].cls)) return tied;
    const best = Math.min(...list.map(x => x.at));
    return list.filter(x => x.at === best).map(x => x.w);
  }

  /* tied 是并列最高的词，keen 是其中说得更典型的；keen 还有几个就按种子抽签 */
  function guess(v, taught) {
    const now = v.snapshots[v.snapshots.length - 1];
    const ranking = remaining(v).map(w => score(w, now, taught)).sort((a, b) => b.total - a.total); // 稳定排序，平分保持候选顺序
    const tied = ranking.filter(r => r.total === ranking[0].total).map(r => r.word);
    const top = keen(tied, now, taught);
    return { word: top[draw(v.seed, v.guesses.length, top.length)], tied, keen: top, ranking };
  }

  // —— 出题 ——
  /* 谜底与最强干扰项的分差；大于 0 即唯一领先 */
  function gap(target, groups, rest) {
    const s = E.snapshot(groups);
    return score(target, s).total - Math.max(...rest.filter(w => w !== target).map(w => score(w, s).total));
  }
  /* 一种两图标说法有多顺：0 是词库里典型的，1 是说得通的，2 是较远的，3 是词库里没有、只因别的词更不像才领先的 */
  function ease(target, s) {
    const w = BOOK[target];
    if (s[1]) return w.links.some(l => l.cls === s[1].cls) ? 0 : (w.weak || []).some(l => l.cls === s[1].cls) ? 1 : 3;
    const [id] = s[0].attrs;
    return w.attrs.includes(id) ? 0 : w.also.includes(id) ? 1 : w.far.includes(id) ? 2 : 3;
  }
  /* 只用两个图标就能让谜底唯一领先的全部说法：谜底的物类，加一个属性或一样相关事物。返回快照，顺口的在前，其次看领先多少 */
  function duets(target, words) {
    const cls = BOOK[target].cls, all = Object.keys(ICONS).map(id => (ICONS[id].kind === 'attr' ? [{ no: 1, cls, attrs: [id] }] : [{ no: 1, cls, attrs: [] }, { no: 2, cls: id, attrs: [] }]));
    return all.map(s => { const t = score(target, s).total; return { s, ease: ease(target, s), lead: t - Math.max(...words.filter(w => w !== target).map(w => score(w, s).total)) }; })
      .filter(x => x.lead > 0).sort((a, b) => a.ease - b.ease || b.lead - a.lead).map(x => x.s);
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
  /* 几个节日共有的属性太多，补线索时还可以用它独有的一个（w.sign），见 words.js */
  const options = (w, groups) => [
    ...w.sign.map(attr => add(w, groups, { attr })),
    ...w.attrs.map(attr => add(w, groups, { attr })),
    ...w.links.filter(l => !groups.some((r, i) => i > 0 && r[0] === l.cls)).map(link => add(w, groups, { link }))
  ].filter(Boolean);

  const base = (w, attr) => [row(w.cls, [attr]), row(null, []), row(null, [])];
  // —— 换着说：同样合格的走法不止一种时，按公开种子挑一种；原题重玩时 take 递增，依次轮换 ——
  const FLOOR = 3; // 唯一领先时，分差到这个数就算一样清楚
  const turn = (list, v, take) => list[(draw(v.seed, 600 + v.snapshots.length, list.length) + take) % list.length];
  /* 和标准走法 usual 一样窄、也走得到第三版唯一领先的全部走法。重玩时已经知道谜底，首版可以多并列一个 */
  function peers(w, usual, last, made, rest, take) {
    const most = rivals(w.name, usual, rest) + (take && !made ? 1 : 0), least = Math.min(gap(w.name, usual, rest), FLOOR);
    const list = (made ? options(w, last) : w.attrs.map(a => base(w, a))).filter(g => {
      const n = rivals(w.name, g, rest);
      return n <= most && (n || gap(w.name, g, rest) >= least) && greedy(w, g, made + 1, rest);
    });
    const own = take ? [] : list.filter(g => w.sign.some(id => g[0].includes(id))); // 独有的说法一样清楚时，第一次玩先用它
    return own.length ? own : list;
  }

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

  // —— 留悬念：熟练只在首版，进阶在前两版；第三版才保证唯一领先 ——
  const rivals = (name, groups, rest) => { const s = E.snapshot(groups), t = score(name, s).total; return rest.filter(x => x !== name && score(x, s).total >= t).length; };
  /* 从这一版起，在第三版之前能否走到唯一领先 */
  const reach = (w, groups, made, rest) => (made >= VERSIONS ? gap(w.name, groups, rest) > 0
    : options(w, groups).some(g => reach(w, g, made + 1, rest)));
  /* 前两版选并列候选最多的走法，首版至多三个，免得等于没说；第二版须比不改时更窄 */
  function veiled(w, v, made, rest, take) {
    const last = v.lastGroups;
    if (made === VERSIONS - 1) return null;
    const before = made ? rivals(w.name, last, rest) : 4;
    const list = (made ? options(w, last) : w.attrs.map(a => base(w, a)))
      .filter(g => reach(w, g, made + 1, rest))
      .map(groups => ({ groups, n: rivals(w.name, groups, rest) })).filter(x => x.n > 0 && x.n < before);
    const most = Math.max(...list.map(x => x.n));
    return list.length ? turn(list.filter(x => x.n >= most - (take && !made ? 1 : 0)), v, take).groups : null;
  }

  // —— 极简：每版都只有三个图标，放不下就换，不再逐版累加 ——
  const subsets = list => list.reduce((out, x) => out.concat(out.map(s => [...s, x])), [[]]);
  function terse(w, v, cap, rest, take) {
    const none = row(null, []), used = v.snapshots.map(s => JSON.stringify(s));
    const best = attrs => {
      const all = subsets(attrs).filter(s => s.length < cap && s.length < E.SLOTS).flatMap(s => [[row(w.cls, s), none, none],
        ...w.links.flatMap(l => subsets(l.attrs).filter(t => s.length + t.length + 2 <= cap).map(t => [row(w.cls, s), row(l.cls, t), none]))])
        .filter(g => !used.includes(JSON.stringify(E.snapshot(g))) && (!v.lastGroups || E.changed(v.lastGroups, g)));
      const gaps = all.map(g => gap(w.name, g, rest)), least = Math.max(...gaps);
      return turn(all.filter((_, i) => gaps[i] >= Math.min(least, FLOOR)), v, take);
    };
    const usual = best(w.attrs);
    return gap(w.name, usual, rest) > 0 ? usual : best([...w.attrs, ...w.also]); // 常用属性说不清时，才用只在猜词时承认的
  }

  /* 给这一版新加的相关事物写上关系：放得下、不妨碍后面走到唯一领先、也不破坏悬念时才写 */
  function relate(w, v, groups, rest, shy) {
    if (!v.rel) return groups;
    const made = v.snapshots.length + 1, last = v.lastGroups;
    const fine = g => g.flat().filter(Boolean).length <= v.cap && (made < VERSIONS ? greedy(w, g, made, rest) : gap(w.name, g, rest) > 0) &&
      (!shy || rivals(w.name, g, rest) === rivals(w.name, groups, rest));
    return groups.reduce((now, r, i) => {
      const l = i && r[0] && !r[E.SLOTS] && !(last && last[i][0]) && w.links.find(x => x.cls === r[0]);
      const next = l && l.rel.length ? swap(now, i, [...r, l.rel[0]]) : now;
      return next !== now && fine(next) ? next : now;
    }, groups);
  }

  /* 各难度里哪几版要留悬念，下标从 0 起；没列出的版本按标准策略走 */
  const SHY = { mid: [0], hard: [0, 1] };
  function author(v, level, take = 0) {
    const w = BOOK[v.target], made = v.snapshots.length, rest = remaining(v);
    if (level === 'mini' && made) return { groups: terse(w, v, v.cap, rest, take), source: 'terse' };
    const shy = (SHY[level] || []).includes(made) && veiled(w, v, made, rest, take);
    if (shy) return { groups: relate(w, v, shy, rest, true), source: 'veiled' };
    const plan = greedy(w, v.lastGroups, made, rest);
    if (plan) return { groups: relate(w, v, turn(peers(w, plan[0], v.lastGroups, made, rest, take), v, take), rest), source: 'greedy' };
    const kept = v.lastGroups || [], safe = reviewed(v.target).map(g => g && g.map((r, i) => (r[0] && kept[i] && kept[i][E.SLOTS] ? [...r, kept[i][E.SLOTS]] : r))); // 写过的关系照留
    if (!made || !E.changed(safe[made - 1], v.lastGroups)) return { groups: safe[made], source: 'reviewed' };
    return { groups: extend(w, v.lastGroups, rest), source: 'best' };
  }

  const api = { P, VERSIONS, SHY, score, draw, guess, author, reviewed, gap, duets, ease, blur, trip, part, alike, rack, NEAR, tidy, teach, isTaught, missed };
  root.TY = Object.assign(root.TY || {}, { ai: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
