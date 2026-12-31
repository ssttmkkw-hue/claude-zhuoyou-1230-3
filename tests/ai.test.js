// 运行：node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { GROUPS, BOOK } = require('../js/words.js');
const { ICONS } = require('../js/icons.js');
const E = require('../js/editor.js');
const J = require('../js/judge.js');
const A = require('../js/ai.js');
const M = require('../js/match.js');

const n = null, none = [n, n, n, n], W = GROUPS[0].words;
const snap = (...groups) => E.snapshot([...groups, none, none].slice(0, 3));
const total = (w, ...g) => A.score(w, snap(...g)).total;
const act = (st, seat, type, extra) => { const r = J.act(st, { id: st.id, seq: st.seq, seat, type, ...extra }); assert.equal(r.error, undefined); return r.state; };
const pub = (st, groups) => act(st, 'author', 'publish', { groups });
const guess = (st, word) => act(st, 'guesser', 'guess', { word });
const everyTarget = fn => GROUPS.forEach(g => g.words.forEach(t => fn(g.words, t)));

test('熊猫例：主组两者均 6 分，加副组后 10 对 4', () => {
  const main = ['animal', 'bw', n, n], bamboo = ['plant', 'slim', n, n];
  assert.deepEqual([total('熊猫', main), total('斑马', main)], [6, 6]);
  assert.deepEqual([total('熊猫', main, bamboo), total('斑马', main, bamboo)], [10, 4]);
});

test('逐项计分：类别、命中、缺失、无分支时属性不计', () => {
  assert.equal(total('熊猫', ['animal', 'red', n, n]), 3);
  assert.equal(total('熊猫', ['food', 'bw', n, n]), 2);
  assert.equal(total('熊猫', ['animal', n, n, n], ['plant', 'red', n, n]), 5);
  assert.equal(total('熊猫', ['animal', n, n, n], ['vehicle', 'red', 'fast', n]), 2);
  assert.equal(total('熊猫', ['animal', 'slim', n, n]), 3, '副组的细长不能算到主组');
});

test('副组一对一：同一分支不能重复用，配对取总分最高，与先后无关', () => {
  const m = ['animal', n, n, n];
  assert.equal(total('熊猫', m, ['plant', 'slim', n, n], ['plant', 'green', n, n]), 4 + 4 - 2);
  // 造一个有两条同类分支的词，先到先得会配错
  BOOK['试'] = { name: '试', cls: 'animal', attrs: [], also: [], links: [
    { cls: 'plant', attrs: ['slim', 'green'], also: [] }, { cls: 'plant', attrs: ['slim'], also: [] }] };
  const a = ['plant', 'slim', n, n], b = ['plant', 'green', n, n];
  assert.equal(total('试', m, a, b), 12);
  assert.equal(total('试', m, b, a), 12);
  delete BOOK['试'];
});

test('猜者决策不随谜底变化，同种子可重现，且不猜已排除的词', () => {
  for (let seed = 0; seed < 200; seed++) {
    const run = t => {
      let st = pub(J.create(1, W, t, seed), [['animal', 'bw', n, n], none, none]);
      const first = A.guess(J.view(st, 'guesser'));
      if (first.word === t) return [first];
      st = pub(guess(st, first.word), [['animal', 'bw', 'soft', n], none, none]);
      const second = A.guess(J.view(st, 'guesser'));
      assert.notEqual(second.word, first.word);
      return [first, second];
    };
    assert.deepEqual(run('蜗牛'), run('长颈鹿'));
    assert.deepEqual(run('蜗牛'), run('蜗牛'));
  }
});

test('平分先挑说得更典型的，还分不出就抽签，且各词都有机会', () => {
  const seen = {};
  for (let seed = 0; seed < 600; seed++) {
    const g = A.guess(J.view(pub(J.create(1, W, '蜗牛', seed), [['animal', 'cold', 'bw', n], none, none]), 'guesser'));
    assert.equal(g.word, '企鹅', '唯一领先时不抽签');
    const t = A.guess(J.view(pub(J.create(1, W, '蜗牛', seed), [['animal', 'stripe', n, n], none, none]), 'guesser'));
    assert.deepEqual(t.tied, ['斑马', '老虎']); assert.deepEqual(t.keen, ['老虎'], '条纹在老虎身上排第一'); assert.equal(t.word, '老虎');
    const p = A.guess(J.view(pub(J.create(1, W, '蜗牛', seed), [['animal', 'bw', n, n], none, none]), 'guesser')); assert.equal(p.keen.length, 3); assert.deepEqual(p.keen, p.tied);
    seen[p.word] = (seen[p.word] || 0) + 1;
  }
  const food = GROUPS.find(g => g.words.includes('面条')).words, noodle = A.guess({ seed: 7, words: food, guesses: [], snapshots: [snap(['food', 'slim', 'many', n])] }); assert.equal(noodle.word, '面条'); assert.ok(noodle.tied.includes('香蕉'), '仍如实说并列');
  assert.ok(Object.values(seen).length === 3 && Math.min(...Object.values(seen)) > 130, JSON.stringify(seen));
});

test('题库资料：六词一组、图标存在、分支不超过两组、常用属性不独占', () => {
  assert.equal(new Set(GROUPS.flatMap(g => g.words)).size, GROUPS.length * 6);
  GROUPS.forEach(g => {
    assert.equal(g.items.length, 6);
    g.items.forEach(w => {
      const attrs = [...w.attrs, ...w.also];
      assert.equal(new Set(attrs).size, attrs.length, w.name);
      assert.equal(w.cls, g.items[0].cls, '候选须同类');
      assert.ok(w.links.length <= 2 && new Set(w.links.map(l => l.cls)).size === w.links.length, w.name);
      w.links.forEach(l => { assert.ok(l.note && l.attrs.length >= 1 && l.attrs.length <= 3); assert.equal(ICONS[l.cls].kind, 'class'); attrs.push(...l.attrs, ...l.also); });
      attrs.forEach(a => assert.equal(ICONS[a] && ICONS[a].kind, 'attr', w.name + a));
      w.attrs.forEach(a => assert.ok(g.items.some(x => x !== w && [...x.attrs, ...x.also].includes(a)), `${w.name} 的 ${a} 没有同组词共有`));
    });
  });
  assert.ok(GROUPS.length >= 8 && Object.keys(ICONS).length >= 48, '内容数量');
  const used = new Set(Object.values(BOOK).flatMap(w => [w.cls, ...w.attrs, ...w.also, ...w.links.flatMap(l => [l.cls, ...l.attrs, ...l.also])]));
  assert.deepEqual(Object.keys(ICONS).filter(id => !used.has(id)), [], '每个图标都要有词用到，否则对 AI 必然扣分');
});

/* 相邻两版只多一个属性或一整组 */
function oneStep(a, b, name) {
  const added = [];
  b.forEach((r, g) => r.forEach((id, s) => { if (a[g][s]) assert.equal(id, a[g][s], name + '只增不减'); else if (id) added.push([g, s]); }));
  assert.ok(added.length === 1 || (added.length > 1 && added.every(x => x[0] === added[0][0]) && added[0][1] === 0), name);
}

test('预审路径：三版合法递进，终版谜底唯一领先', () => {
  everyTarget((words, t) => {
    const p = A.reviewed(t);
    assert.equal(p.length, 3);
    p.forEach((g, i) => { assert.ok(g, t); assert.deepEqual(E.validate(g), []); if (i) oneStep(p[i - 1], g, t); });
    assert.ok(A.gap(t, p[2], words) > 0, `${t} 终版分差 ${A.gap(t, p[2], words)}`);
  });
});

for (const rel of [false, true]) test(`AI 出题：遍历全部谜底与全部错猜顺序，首版不唯一、终版唯一领先（${rel ? '写关系' : '不写关系'}）`, () => {
  const sources = {}, low = []; let wrote = 0;
  everyTarget((words, t) => {
    const others = words.filter(w => w !== t);
    others.forEach(a => others.filter(b => b !== a).forEach(b => {
      let st = J.create(1, words, t, 0, undefined, rel), last = null;
      [a, b, t].forEach((w, i) => {
        const v = J.view(st, 'author'), r = A.author(v);
        assert.deepEqual(A.author(v), r);
        sources[r.source] = (sources[r.source] || 0) + 1;
        if (last) oneStep(last, r.groups, t);
        const rest = words.filter(x => !v.guesses.some(g => g.word === x)), d = A.gap(t, r.groups, rest);
        if (!i) assert.ok(d <= 0, `${t} 首版就能唯一确定`);
        if (i === 2) { assert.ok(d > 0, t); low.push(d); if (r.groups.some(g => g[4])) wrote++; }
        last = r.groups;
        st = guess(pub(st, r.groups), w);
      });
      assert.equal(J.view(st, 'guesser').result.points, 1);
    }));
  });
  assert.equal(sources.best, undefined, '不应走到无保证的增补');
  assert.equal(wrote > low.length / 2, rel, `终版写了关系的 ${wrote}/${low.length}`);
  console.log('写关系', wrote, '/', low.length, '出题来源', sources, '终版最小分差', Math.min(...low));
});

test('贪心走不通时回退预审路径', () => {
  // 藏起独有分支，只留分不开的常用属性，再给预审路径可走的分支
  const w = BOOK['斑马'], old = { ...w };
  Object.assign(w, { attrs: ['bw'], path: ['bw', 'stripe', 'place'], links: [old.links[0]] });
  try {
    const v = J.view(J.create(1, W, '斑马'), 'author'), r = A.author(v);
    assert.equal(r.source, 'reviewed');
    const st = guess(pub(J.create(1, W, '斑马'), r.groups), '熊猫');
    assert.deepEqual(A.author(J.view(st, 'author')), { groups: A.reviewed('斑马')[1], source: 'reviewed' });
  } finally { Object.assign(w, old); }
});

test('AI 两边对打：任意种子都能在三次内猜中', () => {
  const hist = [0, 0, 0, 0];
  everyTarget((words, t) => {
    for (let seed = 0; seed < 50; seed++) {
      let st = J.create(1, words, t, seed, undefined, true);
      while (st.phase !== 'done') { st = pub(st, A.author(J.view(st, 'author')).groups); st = guess(st, A.guess(J.view(st, 'guesser')).word); }
      hist[J.view(st, 'guesser').result.points]++;
    }
  });
  assert.equal(hist[0], 0);
  console.log('得分分布 [0,1,2,3]', hist);
});

/* 设计稿的递进要求：每个谜底三版快照逐版核对，结果写明最小分差 */
test('熟练与进阶出题：遍历全部谜底与错猜顺序，守住各版上限，逐档更含蓄，终版唯一领先', () => {
  const wide = { normal: [0, 0], mid: [0, 0], hard: [0, 0] };
  everyTarget((words, t) => {
    const others = words.filter(w => w !== t);
    Object.keys(wide).forEach(level => others.forEach(a => others.filter(b => b !== a).forEach(b => {
      let st = J.create(1, words, t, 0, M.LEVELS[level], true), last = null;
      [a, b, t].forEach((w, i) => {
        const v = J.view(st, 'author'), { groups, source } = A.author(v, level);
        assert.notEqual(source, 'best', t);
        if (last) oneStep(last, groups, t);
        const rest = words.filter(x => !v.guesses.some(g => g.word === x));
        assert.ok(groups.flat().filter(Boolean).length <= M.LEVELS[level][i], `${t} 第 ${i + 1} 版超出上限`);
        if (i < 2) wide[level][i] += rest.filter(x => A.score(x, E.snapshot(groups)).total >= A.score(t, E.snapshot(groups)).total).length;
        else assert.ok(A.gap(t, groups, rest) > 0, t);
        last = groups; st = guess(pub(st, groups), w);
      });
    })));
  });
  assert.ok(wide.mid[0] > wide.normal[0] && wide.hard[0] >= wide.mid[0] && wide.hard[1] > wide.mid[1], JSON.stringify(wide));
  console.log('前两版并列累计', wide);
});

/* —— 教 AI —— */
test('教过的联想：主组属性、副组属性、整组都能教会和忘掉，只影响被教的词', () => {
  const v1 = snap(['animal', 'sharp', n, n], ['plant', 'red', n, n], ['vehicle', 'fast', n, n]), list = A.missed('熊猫', [v1, v1], {});
  assert.deepEqual(list, [{ cls: null, attrs: ['sharp'] }, { cls: 'plant', attrs: ['red'] }, { cls: 'vehicle', attrs: ['fast'], link: true }]);
  const before = A.score('熊猫', v1).total, others = W.slice(1).map(w => A.score(w, v1).total);
  let t = {}; const gains = [3, 3, 6]; let now = before;
  list.forEach((x, i) => { t = A.teach(t, '熊猫', x); assert.ok(A.isTaught(t, '熊猫', x)); assert.equal(A.score('熊猫', v1, t).total, now += gains[i]); });
  assert.deepEqual(A.missed('熊猫', [v1], t), []);
  assert.deepEqual(W.slice(1).map(w => A.score(w, v1, t).total), others);
  assert.equal(A.score('熊猫', v1).total, before, '题库本身不变');
  list.forEach(x => { t = A.teach(t, '熊猫', x, false); assert.equal(A.isTaught(t, '熊猫', x), false); });
  assert.deepEqual(t, {});
});

test('教过的联想损坏时只丢掉坏的部分', () => {
  [null, 1, 'x', [], { constructor: { attrs: ['red'] }, 没有的词: { attrs: ['red'] } }, { 熊猫: null }, { 熊猫: { attrs: 'red', links: 3 } }].forEach(x => assert.deepEqual(A.tidy(x), {}));
  assert.deepEqual(A.tidy({ 熊猫: { attrs: ['red', 'red', 'toString', 'animal', 5], links: { bw: ['red'], place: ['cold', 'x'], constructor: [] } } }), { 熊猫: { attrs: ['red'], links: { place: ['cold'] } } });
});

/* —— 评审（2026-12-30）提到的场景 —— */
test('评审场景：有声、方形器具的地点是电影院；水面与深处分得开轮船和潜水艇', () => {
  const best = (words, ...g) => A.guess({ seed: 1, words, guesses: [], snapshots: [snap(...g)] }), of = w => GROUPS.find(g => g.words.includes(w)).words;
  const cinema = best(of('电影院'), ['place', 'loud', n, n], ['tool', 'square', n, n]);
  assert.deepEqual(cinema.tied, ['电影院']);
  assert.deepEqual([total('电影院', ['place', 'loud', n, n], ['tool', 'square', n, n]), total('图书馆', ['place', 'loud', n, n], ['tool', 'square', n, n])], [8, 7]);
  assert.deepEqual(best(of('轮船'), ['vehicle', 'water', 'surface', n]).tied, ['轮船']);
  assert.deepEqual(best(of('轮船'), ['vehicle', 'water', 'under', n]).tied, ['潜水艇']);
});

test('弱关联：资料合法，每词至少四种相关事物，没列出的属性不倒扣，教会后按主要关联算', () => {
  Object.values(BOOK).forEach(w => {
    const cls = [...w.links, ...w.weak].map(l => l.cls);
    assert.equal(new Set(cls).size, cls.length, w.name + ' 的相关事物重复');
    assert.ok(cls.length >= 4, `${w.name} 只有 ${cls.length} 种相关事物`);
    w.weak.forEach(l => { assert.equal(ICONS[l.cls].kind, 'class'); assert.ok(l.attrs.length && l.attrs.every(a => ICONS[a].kind === 'attr'), w.name + l.cls); });
  });
  const main = ['animal', n, n, n], red = ['person', 'watch', 'red', n], v = snap(main, red);
  assert.equal(total('熊猫', main, red), 4 + 1 + 1 + 0);
  const [x] = A.missed('熊猫', [v], {});
  assert.deepEqual(x, { cls: 'person', attrs: ['red', 'watch'], link: true });
  const t = A.teach({}, '熊猫', x);
  assert.equal(A.score('熊猫', v, t).total, 4 + 2 + 2 + 2); assert.deepEqual(A.missed('熊猫', [v], t), []);
  assert.deepEqual(A.missed('熊猫', [snap(main, ['person', 'watch', n, n])], {}), [], '全认得就不必教');
});

/* —— 第二份评审（2026-12-30 21:23）提到的场景 —— */
test('评审场景：流星用坠落、闪烁、拖尾一版说清；每个新图标都有几个词认得，每类不超过一屏', () => {
  const words = GROUPS.find(g => g.words.includes('流星')).words, pick = (...g) => A.guess({ seed: 1, words, guesses: [], snapshots: [snap(...g)] }).tied;
  for (const a of ['fall', 'tail', 'twinkle']) assert.ok(pick(['sky', a, n, n]).includes('流星'), a);
  assert.deepEqual(pick(['sky', 'glow', 'fall', n]), ['流星']); assert.deepEqual(pick(['sky', 'tail', n, n]), ['流星']); assert.deepEqual(pick(['sky', 'white', 'fall', n]), ['大雪']);
  for (const id of ['white', 'twinkle', 'tail', 'old', 'joy', 'sad', 'wish', 'fall', 'vanish']) {
    const own = Object.values(BOOK).filter(w => w.also.includes(id)).length, any = Object.values(BOOK).filter(w => [w, ...w.links, ...w.weak].some(x => [...x.attrs, ...(x.also || [])].includes(id))).length;
    assert.ok(any >= 5 && own >= 2, `${id} ${own}/${any}`);
  }
  const { CATS } = require('../js/icons.js'); CATS.forEach(c => assert.ok(Object.values(ICONS).filter(x => x.cat === c.id).length <= 12, c.name));
  Object.values(BOOK).forEach(w => [w, ...w.links].forEach(x => { const all = [...x.attrs, ...x.also]; assert.equal(new Set(all).size, all.length, w.name); all.forEach(a => assert.equal(ICONS[a].kind, 'attr')); }));
});

/* —— 第 11 轮：关系计分、题库检查、新手练习 —— */
test('关系：配上后说对加 1，不对不扣；没配上不计；「不是」只扣有这个属性的词；不写关系时得分不变', () => {
  const main = ['animal', 'bw', n, n], bamboo = r => ['plant', 'slim', n, n, r];
  assert.deepEqual([total('熊猫', main, bamboo('need')), total('斑马', main, bamboo('need'))], [11, 4]);
  assert.equal(total('熊猫', main, bamboo('like')), 10);
  const not = ['animal', 'stripe', n, n, 'not'];
  assert.deepEqual(['熊猫', '斑马', '企鹅'].map(w => total(w, main, not)), [6, 4, 6]);
  assert.equal(total('熊猫', main, not, bamboo('need')), 11, '「不是」不占用相关事物的配对');
  assert.deepEqual(A.missed('熊猫', [snap(main, bamboo('like'), not)], {}), [], '关系不对不算没认出的联想');
  // 明细逐项对齐，解释表才能并排
  const s = snap(main, bamboo('need'), not); assert.deepEqual(A.score('熊猫', s).parts.map(p => p.no + p.id), A.score('斑马', s).parts.map(p => p.no + p.id));
});

test('关系资料：每词两组都写明，用到的关系都存在，没有写给不存在的词', () => {
  const { RELS } = require('../js/icons.js');
  Object.values(BOOK).forEach(w => {
    [...w.links, ...w.weak].forEach(l => assert.ok(Array.isArray(l.rel) && l.rel.every(r => RELS[r] && r !== 'not'), w.name + l.cls));
    assert.ok(w.links.some(l => l.rel.length), w.name + ' 一种关系都没有');
  });
  Object.keys(RELS).filter(r => r !== 'not').forEach(r => assert.ok(Object.values(BOOK).filter(w => w.links.some(l => l.rel.includes(r))).length >= 5, r));
});

test('题库：每个词至少有两种互不重样的线索，四个图标以内就能唯一领先', () => {
  const few = [];
  everyTarget((words, t) => {
    const w = BOOK[t], attrs = [...w.attrs, ...w.also], ways = [];
    attrs.forEach((a, i) => attrs.slice(i + 1).forEach(b => ways.push({ use: [a, b], g: [[w.cls, a, b, n], none, none] })));
    attrs.forEach(a => [...w.links, ...w.weak].forEach(l => l.attrs.forEach(b => ways.push({ use: [a, l.cls + b], g: [[w.cls, a, n, n], [l.cls, b, n, n], none] }))));
    const good = ways.filter(x => A.gap(t, x.g, words) > 0);
    const apart = good.some((x, i) => good.slice(i + 1).some(y => !x.use.some(u => y.use.includes(u))));
    if (!apart) few.push(`${t} ${good.length}`);
  });
  assert.deepEqual(few, []);
});

test('新手练习：任意点法都先猜错、再猜中得 2 分；说不通的图标不放进去', () => {
  const L = require('../js/lesson.js'); let ends = 0;
  const walk = s => {
    const x = L.step(s);
    if (!x) { ends++; assert.deepEqual([s.guesses.length, s.guesses[1]], [2, L.TARGET]); return; }
    x.show.filter(id => !x.ok.includes(id)).forEach(id => { const t = L.tap(s, id); assert.deepEqual(t.groups, s.groups); assert.notEqual(t.say, s.say); });
    x.ok.forEach(id => { const t = L.tap(s, id); if (JSON.stringify(t.groups) !== JSON.stringify(s.groups)) walk(t); });
    if (L.ready(s)) { const t = L.guess(s); assert.equal(t.guesses.length, s.guesses.length + 1); if (t.guesses.length === 1) assert.notEqual(t.guesses[0], L.TARGET); walk(t); }
    else assert.equal(L.guess(s), s);
  };
  walk(L.create()); assert.ok(ends > 20, String(ends));
});

/* —— 第 13 轮：不典型的属性、意思相近的图标、改线索的位置 —— */
test('属性四档：常用加 2，不典型加 1，意思相近记 0，其余扣 1；不典型和相近的都能教成常用', () => {
  const main = (...a) => ['animal', ...a, n, n, n].slice(0, 4);
  assert.deepEqual([total('企鹅', main('bw')), total('企鹅', main('watch')), total('企鹅', main('read')), total('企鹅', main('red'))], [6, 5, 3, 3]);
  assert.equal(total('萤火虫', main('twinkle')), 6); assert.equal(total('鲨鱼', main('music')), 3); assert.equal(total('斑马', main('music')), 4, '有声的动物，写成乐声不扣分');
  const clue = snap(main('music')); assert.deepEqual(A.missed('斑马', [clue], {}), [{ cls: null, attrs: ['music'] }]);
  assert.equal(A.score('斑马', clue, A.teach({}, '斑马', { cls: null, attrs: ['music'] })).total, 6);
  assert.equal(A.score('斑马', snap(main('bw'), ['person', 'music', n, n, 'not'])).total, 6, '「不是」只看有没有，不管相近');
});

test('不典型的属性：词和图标都存在，不与常用重复；相近的图标两两对称', () => {
  const { FAR } = require('../js/words.js');
  Object.entries(FAR).forEach(([id, list]) => { assert.equal(ICONS[id].kind, 'attr', id); const all = list.split(' '); assert.equal(new Set(all).size, all.length, id); all.forEach(w => { assert.ok(BOOK[w], `${id}：没有「${w}」`); assert.ok(BOOK[w].far.includes(id), `${w} 的 ${id} 已是常用属性，不必再写`); }); });
  Object.entries(A.NEAR).forEach(([a, list]) => list.forEach(b => { assert.equal(ICONS[a].kind, 'attr'); assert.ok(A.NEAR[b].includes(a)); }));
});

test('改线索的位置：指出哪几组分不开谜底和猜错的词', () => {
  assert.deepEqual(A.blur('熊猫', '斑马', snap(['animal', 'bw', n, n])), [1]);
  assert.deepEqual(A.blur('熊猫', '斑马', snap(['animal', 'bw', n, n], ['plant', 'slim', n, n])), [1]);
  assert.deepEqual(A.blur('熊猫', '斑马', snap(['animal', 'soft', n, n], ['plant', 'slim', n, n])), []);
  assert.deepEqual(A.blur('熊猫', '斑马', snap(['animal', 'bw', n, n], ['place', 'big', n, n])), [1, 2]);
});

/* —— 第 15 轮：换着说、易混词对 —— */
test('AI 换着说：同一题重玩时换路径，每条都守上限、终版唯一领先；同种子同次数结果不变', () => {
  const some = {}, spread = {}, same = [];
  Object.keys(M.LEVELS).forEach(level => { some[level] = 0; spread[level] = 0; });
  everyTarget((words, t) => {
    const others = words.filter(w => w !== t);
    Object.entries(M.LEVELS).forEach(([level, caps]) => {
      const run = (seed, take) => { // 前两次都猜错，走满三版
        let st = J.create(1, words, t, seed, caps, true);
        for (let i = 0; i < 3; i++) {
          const v = J.view(st, 'author'), { groups, source } = A.author(v, level, take);
          assert.notEqual(source, 'best', t);
          assert.ok(groups.flat().filter(Boolean).length <= caps[i], `${t} ${level}`);
          const rest = words.filter(x => !v.guesses.some(g => g.word === x));
          if (!i) assert.ok(A.gap(t, groups, rest) <= 0 || level === 'mini', t);
          if (i === 2) assert.ok(A.gap(t, groups, rest) > 0, `${t} ${level} ${take}`);
          st = guess(pub(st, groups), i < 2 ? others[(seed + i) % 5] : t);
        }
        return JSON.stringify(st.versions);
      };
      const again = [0, 1, 2, 3].map(k => run(7, k));
      assert.equal(run(7, 1), again[1]);
      if (again[1] === again[0]) same.push(`${level} ${t}`);
      const first = x => JSON.stringify(JSON.parse(x)[0]);
      some[level] += first(again[1]) !== first(again[0]);
      spread[level] += new Set(Array.from({ length: 12 }, (_, s) => run(s * 5, 0))).size;
    });
  });
  const all = GROUPS.length * 6;
  assert.ok(same.length <= all * 4 * 0.02, `重玩时三版线索全没变：${same.join('、')}`); // 个别词只有一条合格的走法
  Object.keys(some).forEach(level => assert.ok(some[level] / all > 0.6, `${level} 重玩时首版换掉的只有 ${some[level]}/${all}`));
  console.log('重玩时首版不同', some, '共', all, '；十二个种子平均几种走法', Object.fromEntries(Object.entries(spread).map(([k, n]) => [k, (n / all).toFixed(1)])));
});

test('易混词对：同组任意两词，双方都有至少两个属性、一组相关事物能单独把对方甩开', () => {
  const bad = [];
  everyTarget((words, t) => words.filter(r => r !== t).forEach(r => {
    const w = BOOK[t], lead = g => { const s = E.snapshot(g); return A.score(t, s).total - A.score(r, s).total; };
    const attrs = [...w.attrs, ...w.also].filter(a => lead([[w.cls, a, n, n], none, none]) >= 3);
    const links = w.links.filter(l => [...l.attrs, ...l.also].some(b => lead([[w.cls, n, n, n], [l.cls, b, n, n], none]) >= 2));
    if (attrs.length < 2 || !links.length) bad.push(`${t}≠${r}：${attrs.length} 个属性，${links.length} 组`);
  }));
  assert.deepEqual(bad, []);
});

/* —— 第 15 轮：进阶的相像候选词、误会来自哪个图标 —— */
// 相像的候选词在 tests/rack.test.js，最慢，单独一份好和别的同时跑

test('误会来自哪个图标：取差距最大的；两词都说得通时没有', () => {
  const s = (...g) => E.snapshot([...g, none, none].slice(0, 3));
  assert.deepEqual(A.trip('熊猫', '老虎', s(['animal', 'soft', 'stripe', n])), { no: 1, id: 'stripe', target: -1, wrong: 2 });
  assert.equal(A.trip('熊猫', '斑马', s(['animal', 'bw', n, n])), null);
});

/* —— 第 22 轮：分开两个词的说法、补典型属性 —— */
test('分开两个词：同物类的任意两词都给得出说法，照着说谜底一定比另一个词得分高', () => {
  const all = Object.values(BOOK); let n = 0;
  all.forEach(a => all.filter(b => b !== a && b.cls === a.cls).forEach(b => {
    const { attr, cls } = A.part(a.name, b.name), lead = (...g) => { const s = snap(...g); return A.score(a.name, s).total - A.score(b.name, s).total; };
    assert.ok(attr || cls, `${a.name} ${b.name}`); n++;
    if (attr) assert.ok(lead([a.cls, attr, null, null]) > 0, `${a.name} ${b.name} ${attr}`);
    if (cls) assert.ok(lead([a.cls, null, null, null], [cls, null, null, null]) > 0, `${a.name} ${b.name} ${cls}`);
  }));
  assert.ok(n > 2000);
});
test('补成典型的属性：加满 2 分，不再让同组的词抢走；进阶的候选词不因此改变', () => {
  const pick = (w, id) => A.guess({ seed: 1, words: GROUPS.find(g => g.words.includes(w)).words, guesses: [], snapshots: [snap([BOOK[w].cls, id, null, null])] }).tied;
  [['辣椒', 'yellow'], ['中秋节', 'joy'], ['老虎', 'watch'], ['熊猫', 'watch'], ['灰姑娘', 'vanish'], ['象棋', 'indoor']].forEach(([w, id]) => assert.ok(pick(w, id).includes(w), `${w} ${id}`));
  Object.values(BOOK).forEach(w => w.sure.forEach(id => assert.ok(w.also.includes(id) && !w.far.includes(id), `${w.name} ${id}`)));
  assert.deepEqual(['熊猫', '灰姑娘', '闪电', '老虎', '象棋'].map(w => A.rack(w, GROUPS.flatMap(g => g.words), 7).join(' ')), ['鲸鱼 企鹅 海龟 天鹅 熊猫 金鱼', '老师 嫦娥 美人鱼 医生 灰姑娘 画家', '乌云 流星 月亮 龙卷风 闪电 台风', '鲨鱼 斑马 长颈鹿 公鸡 老虎 蜜蜂', '剪刀 毛笔 沙发 钢琴 象棋 魔方'], '改之前算出来的，发出去的 close- 链接要靠它');
});

/* —— 第 25 轮：分开的说法兼顾其余候选 —— */
test('分开两个词：同组里大多一个属性就压过全部候选，不用绕弯的说法', () => {
  let n = 0, clear = 0;
  GROUPS.forEach(g => g.words.forEach(a => g.words.filter(b => b !== a).forEach(b => {
    const { attr } = A.part(a, b, g.words); if (!attr) return;
    const of = w => A.score(w, snap([BOOK[a].cls, attr, null, null])).total; n++; assert.ok(!BOOK[a].loose.includes(attr), `${a} ${b} ${attr}`);
    if (g.words.every(w => w === a || of(w) < of(a))) clear++;
  })));
  assert.ok(clear / n > 0.7, `${clear}/${n}`);
  assert.equal(A.part('春节', '生日').attr, 'read');
});

/* —— 第 26 轮：一个图标不够时给两个 —— */
test('分开两个词：单用一个压不过全部候选时给两个属性，照着放谜底唯一领先，不用绕弯的；进阶的候选词也一样', () => {
  const all = GROUPS.flatMap(g => g.words), tally = (racks) => { let n = 0, two = 0, none = 0; racks.forEach(([a, words]) => words.filter(b => b !== a).forEach(b => {
    const { attr, cls, both } = A.part(a, b, words), lead = (...g) => { const s = snap(...g); return Math.min(...words.filter(w => w !== a).map(w => A.score(a, s).total - A.score(w, s).total)); }, c = BOOK[a].cls, row = (...ids) => [...ids, null, null, null].slice(0, 4); n++;
    const alone = (attr && lead(row(c, attr)) > 0) || (cls && lead(row(c), row(cls)) > 0);
    if (both) { two++; assert.ok(!alone, `${a} ${b}`); assert.ok(both.length === 2 && both[0] !== both[1] && lead(row(c, ...both)) > 0, `${a} ${b} ${both}`); assert.ok(both.every(id => !BOOK[a].loose.includes(id))); } else if (!alone) none++;
  })); return { n, two, none }; };
  const same = tally(GROUPS.flatMap(g => g.words.map(w => [w, g.words]))), hard = tally(all.map((w, i) => [w, A.rack(w, all, i)]));
  assert.ok(same.two > 50 && same.none === 0, JSON.stringify(same)); assert.ok(hard.none / hard.n < 0.01, JSON.stringify(hard));
});
