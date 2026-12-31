// 运行：node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { GROUPS, BOOK, DECKS, THEMES } = require('../js/words.js');
const { ICONS } = require('../js/icons.js');
const E = require('../js/editor.js');
const J = require('../js/judge.js');
const A = require('../js/ai.js');
const M = require('../js/match.js');
const C = require('../js/calendar.js');
const S = require('../js/saves.js');
const X25 = require('../js/apart.js');
const P = require('../js/profile.js');

const clone = x => JSON.parse(JSON.stringify(x));
const ok = r => { assert.equal(r.error, undefined); return r.state; };
const seatOf = m => (M.view(m, 'guesser').phase === 'edit' ? 'author' : 'guesser');
const send = (m, a) => { const v = M.view(m, 'guesser'); return M.act(m, { id: v.id, seq: v.seq, seat: seatOf(m), ...a }); };
/* 用现成策略代替真人走一步 */
const step = m => ok(send(m, seatOf(m) === 'author' ? { type: 'publish', groups: A.author(M.view(m, 'author')).groups } : { type: 'guess', word: A.guess(M.view(m, 'guesser')).word }));
const finish = m => { while (M.actor(m)) m = step(m); return m; };
const giveUp = m => ok(send(m, { type: 'giveup' }));

test('选题：同种子相同，六题来自不同题组，各题组和词都会出现', () => {
  const seen = new Set();
  for (let s = 0; s < 3000; s++) {
    const p = M.plan(s);
    assert.deepEqual(M.plan(s), p);
    assert.equal(new Set(p.map(q => q.words)).size, 6);
    p.forEach(q => { assert.ok(q.words.includes(q.target)); seen.add(q.target); });
  }
  assert.equal(seen.size, GROUPS.length * 6);
});

test('六题恰好轮换三次出题；单人局由 AI 接乙的席位', () => {
  for (const [mode, other] of [['solo', 'ai'], ['duo', 'b']]) {
    let m = M.create({ id: 'x', mode, seed: 5 }); const authors = [];
    for (let i = 0; i < 6; i++) {
      const r = M.roles(m); authors.push(r.author);
      assert.deepEqual([r.author, r.guesser].sort(), ['a', other].sort());
      assert.equal(M.actor(m), mode === 'solo' ? 'a' : r.author, 'AI 的步骤会自动走完');
      m = finish(m);
      if (i < 5) m = ok(M.next(m, i));
    }
    assert.deepEqual(authors, ['a', other, 'a', other, 'a', other]);
    assert.equal(M.over(m), true);
    assert.match(M.next(m, 5).error, /不能/);
  }
});

test('换题：未结算、连点和过期题号都无效', () => {
  let m = M.create({ id: 'x', mode: 'duo', seed: 1 });
  assert.equal(M.next(m, 0).state, m);
  const two = ok(M.next(giveUp(m), 0));
  assert.equal(M.round(two), 1);
  assert.equal(M.next(giveUp(two), 0).error, '现在不能进入下一题');
});

test('上一题的动作不能用到下一题', () => {
  const m = M.create({ id: 'x', mode: 'duo', seed: 1 }), v = M.view(m, 'author');
  const two = ok(M.next(giveUp(m), 0));
  assert.match(M.act(two, { id: v.id, seq: v.seq, seat: 'author', type: 'giveup' }).error, /处理过/);
});

test('总分等于各题之和：满分 18，全放弃为 0', () => {
  let best = M.create({ id: 'x', mode: 'duo', seed: 9 }), zero = best;
  for (let i = 0; i < 6; i++) {
    best = ok(send(best, { type: 'publish', groups: A.author(M.view(best, 'author')).groups }));
    best = ok(send(best, { type: 'guess', word: M.view(best, 'author').target }));
    zero = giveUp(zero);
    if (i < 5) { best = ok(M.next(best, i)); zero = ok(M.next(zero, i)); }
  }
  assert.deepEqual([M.total(best), M.total(zero), M.MAX, M.PASS], [18, 0, 18, 12]);
});

test('每一步存取后局面完全相同，续玩结果也相同', () => {
  for (const mode of ['solo', 'duo']) {
    for (let seed = 0; seed < 20; seed++) {
      let m = M.create({ id: 'x', mode, seed });
      for (;;) {
        const back = S.unpack(clone(S.pack(m, null)));
        assert.deepEqual(back.match, m);
        assert.equal(M.total(back.match), M.total(m));
        if (M.over(m)) break;
        m = M.actor(m) ? step(back.match) : ok(M.next(back.match, M.round(m)));
      }
    }
  }
});

test('进阶局：上限由裁判把关，存取保留难度，旧存档按标准读', () => {
  let m = M.create({ id: 'x', mode: 'duo', seed: 3, level: 'hard' });
  const cls = require('../js/words.js').BOOK[M.view(m, 'author').target].cls, n = null, none = [n, n, n, n];
  assert.equal(M.view(m, 'author').cap, 3);
  assert.match(send(m, { type: 'publish', groups: [[cls, 'bw', 'red', 'big'], none, none] }).error, /最多 3 个图标，现在有 4 个/);
  m = ok(send(m, { type: 'publish', groups: [[cls, 'bw', 'red', n], none, none] }));
  m = ok(send(m, { type: 'guess', word: M.view(m, 'author').words.find(w => w !== M.view(m, 'author').target) }));
  assert.equal(M.view(m, 'author').cap, 5);
  const wide = [[cls, 'bw', 'red', 'big'], ['plant', 'slim', n, n], none];
  assert.match(send(m, { type: 'publish', groups: wide }).error, /最多 5 个/);
  assert.equal(S.unpack(clone(S.pack(m, wide))).draft, null, '超限草稿不恢复');
  for (let seed = 0; seed < 20; seed++) {
    let s = M.create({ id: 'x', mode: 'solo', seed, level: 'hard' });
    for (;;) { assert.deepEqual(S.unpack(clone(S.pack(s, null))).match, s); if (M.over(s)) break; s = M.actor(s) ? step(s) : ok(M.next(s, M.round(s))); }
  }
  const old = clone(S.pack(M.create({ id: 'x', mode: 'solo', seed: 3 }))); delete old.level;
  assert.equal(S.unpack(old).match.level, 'normal');
  assert.equal(S.unpack({ ...old, level: 'toString' }), null);
});

test('选新种子：避开近三局的谜底', () => {
  let s = 7; const random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  let recent = [], hits = 0;
  for (let i = 0; i < 200; i++) {
    const t = M.plan(M.fresh(recent, random)).map(q => q.target);
    if (i >= 3) hits += t.filter(w => recent.includes(w)).length;
    recent = [...recent, ...t].slice(-18);
  }
  assert.ok(hits <= 60, `197 局共 1182 题，近三局重复 ${hits} 题`); console.log('近三局重复题数', hits, '/ 1182');
});

test('放弃的题也能恢复', () => {
  let m = giveUp(M.create({ id: 'x', mode: 'duo', seed: 3 }));
  m = giveUp(step(ok(M.next(m, 0)))); // 第二题发布后由猜者放弃
  assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
});

test('损坏、改动或不合法的存档一律作废，不抛错', () => {
  const m = step(M.create({ id: 'x', mode: 'duo', seed: 3 })), good = clone(S.pack(m));
  assert.ok(S.unpack(good));
  const edits = [
    d => { d.v = 99; }, d => { d.mode = 'x'; }, d => { d.seed = -1; }, d => { d.games = []; }, d => { delete d.games; },
    d => { d.games[0].target = '不存在'; }, d => { d.games[0].versions = [[['bw', null, null, null]]]; },
    d => { d.games[0].guesses = ['不存在']; }, d => { d.games[0].versions = []; d.games[0].guesses = [M.plan(3)[0].target]; },
    d => { d.games.push(clone(d.games[0])); }, d => { d.games[0].gaveUp = 'author'; }
  ];
  edits.forEach((f, i) => { const d = clone(good); f(d); assert.equal(S.unpack(d), null, '第 ' + i + ' 种'); });
  [null, 1, 'x', [], {}].forEach(x => assert.equal(S.unpack(x), null));
});

test('草稿随存档恢复；不合法的草稿丢弃但保留对局', () => {
  const m = M.create({ id: 'x', mode: 'solo', seed: 3 }), n = null, none = [n, n, n, n];
  const back = d => S.unpack(clone(S.pack(m, d))).draft;
  const half = [['animal', n, 'bw', n], [n, 'slim', n, n], none];
  assert.deepEqual(back(half), half);
  [[['bw', n, n, n], none, none], [['animal', 'bw', 'bw', n], none, none], [['animal', 'toString', n, n], none, none], [none], 'x'].forEach(d => assert.equal(back(d), null));
});

test('单人局：猜题者看不到谜底，AI 猜题不受谜底影响', () => {
  const m = ok(M.next(giveUp(M.create({ id: 'x', mode: 'solo', seed: 4 })), 0));
  assert.equal('target' in M.view(m, 'guesser'), false);
  // 同一题只换谜底，AI 首猜不变
  const words = GROUPS[3].words, groups = [['vehicle', 'fast', null, null], [null, null, null, null], [null, null, null, null]];
  const first = new Set(words.map(t => A.guess(J.view(J.act(J.create('g', words, t, 77), { id: 'g', seq: 0, seat: 'author', type: 'publish', groups }).state, 'guesser')).word));
  assert.equal(first.size, 1);
});

test('扩充题库后，旧存档仍按当时的八组题续玩', () => {
  assert.ok(GROUPS.length >= 12);
  for (let seed = 0; seed < 30; seed++) {
    const m = step(M.create({ id: 'x', mode: 'solo', seed, bank: 8 })), old = clone(S.pack(m)); delete old.bank; delete old.taught;
    const back = S.unpack(old).match;
    assert.deepEqual(back, m);
    assert.deepEqual(finishAll(back).games.map(g => g.target), M.plan(seed, 8).map(q => q.target));
  }
  const now = clone(S.pack(M.create({ id: 'x', mode: 'solo', seed: 1 })));
  [5, 99, 8.5, '8', null].forEach(bank => assert.equal(S.unpack({ ...now, bank }), null));
});
function finishAll(m) { for (;;) { m = finish(m); if (M.over(m)) return m; m = ok(M.next(m, M.round(m))); } }

test('教过的联想随整局保存、中途不变，AI 猜题用得上且仍不看谜底', () => {
  const taught = { 蜗牛: { attrs: ['fast'], links: {} } }, seed = [...Array(5000).keys()].find(s => M.plan(s)[0].target === '蜗牛');
  const groups = [['animal', 'fast', 'soft', 'hard'], [null, null, null, null], [null, null, null, null]];
  const play = t => { const m = M.create({ id: 'x', mode: 'solo', seed, taught: t }); return [m, ok(send(m, { type: 'publish', groups }))]; };
  const [m, done] = play(taught);
  assert.equal(M.total(done), 3);
  assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
  taught.蜗牛.attrs.push('red'); assert.deepEqual(m.taught.蜗牛.attrs, ['fast']);
  const first = new Set(GROUPS[0].words.map(w => A.guess(J.view(J.act(J.create('g', GROUPS[0].words, w, 77), { id: 'g', seq: 0, seat: 'author', type: 'publish', groups }).state, 'guesser'), m.taught).word));
  assert.deepEqual([...first], ['蜗牛']);
});

test('本局回顾：只评真人出的题，取图标最少的猜中版；总和等于总分', () => {
  const n = null, none = [n, n, n, n];
  let m = M.create({ id: 'x', mode: 'duo', seed: 3 });
  const play = (groups, wrong) => { // wrong 为真时先猜错一次再猜中
    if (wrong) { m = ok(send(m, { type: 'publish', groups: wrong })); const v = M.view(m, 'author'); m = ok(send(m, { type: 'guess', word: v.words.find(w => w !== v.target) })); }
    m = ok(send(m, { type: 'publish', groups })); m = ok(send(m, { type: 'guess', word: M.view(m, 'author').target }));
  };
  assert.equal(M.recap(m).best, null);
  const clue = () => A.author(M.view(m, 'author')).groups, lone = () => [[clue()[0][0], n, n, n], none, none];
  play(lone()); assert.equal(M.recap(m).best, null, '一个词都没排除，不参评'); m = ok(M.next(m, 0));
  play(clue(), lone()); assert.deepEqual([M.recap(m).best.round, M.recap(m).best.attempt], [1, 2]); m = ok(M.next(m, 1));
  play(clue());
  const { best, points } = M.recap(m);
  assert.deepEqual([best.round, best.icons, best.attempt], [2, 2, 1], '同为两个图标，取更早猜中的');
  assert.deepEqual(points, { a: 6, b: 2 });
  for (let seed = 0; seed < 30; seed++) {
    const s = finishAll(M.create({ id: 'x', mode: 'solo', seed, level: 'mid' })), r = M.recap(s);
    assert.equal(r.points.a + r.points.ai, M.total(s));
    if (r.best) assert.equal(r.best.round % 2, 0, 'AI 出的题不参评');
  }
  let zero = M.create({ id: 'x', mode: 'solo', seed: 3 }); for (let i = 0; i < 6; i++) { zero = giveUp(zero); if (i < 5) zero = ok(M.next(zero, i)); }
  assert.deepEqual(M.recap(zero), { points: { a: 0, ai: 0 }, best: null });
});

test('同题口令：往返一致，读出同一套六题；写错的口令不认', () => {
  const m = M.create({ id: 'x', mode: 'solo', seed: 123456789, level: 'mid', bank: 8 }), x = S.decode(S.code(m));
  assert.deepEqual(x, { level: 'mid', bank: 8, seed: 123456789, deck: 'all' });
  assert.deepEqual(M.plan(x.seed, x.bank), M.plan(123456789, 8));
  [null, '', 'mid-8', 'toString-8-1', 'mid-5-1', 'mid-99-1', 'mid-8--1', 'mid-8-9999999999', 'mid-8-1x'].forEach(t => assert.equal(S.decode(t), null, String(t)));
});

// —— 第 8 轮：极简与自由出题 ——
test('极简：四题、满分 12、8 分过关；72 词任意错猜顺序，AI 三版都不超三个图标，终版唯一领先', () => {
  assert.deepEqual([M.sizeOf('mini'), M.maxOf('mini'), M.passOf('mini')], [4, 12, 8]);
  assert.deepEqual([M.sizeOf('hard'), M.maxOf('hard'), M.passOf('hard')], [6, 18, 12]);
  let least = 99;
  GROUPS.forEach(g => g.words.forEach(t => {
    const rest = g.words.filter(w => w !== t);
    rest.forEach(a => rest.filter(b => b !== a).forEach(b => {
      let st = J.create('g', g.words, t, 1, M.LEVELS.mini);
      const send = (seat, x) => { const r = J.act(st, { id: 'g', seq: st.seq, seat, ...x }); assert.equal(r.error, undefined, t); st = r.state; };
      [a, b, null].forEach((wrong, i) => {
        const { groups } = A.author(J.view(st, 'author'), 'mini');
        assert.ok(groups.flat().filter(Boolean).length <= 3);
        const gap = A.gap(t, groups, g.words.filter(w => !st.guesses.some(x => x.word === w)));
        if (i === 2) { assert.ok(gap > 0, `${t} 终版不唯一`); least = Math.min(least, gap); }
        send('author', { type: 'publish', groups });
        if (wrong) send('guesser', { type: 'guess', word: wrong });
      });
    }));
  }));
  console.log('极简终版最小分差', least);
  for (let seed = 0; seed < 30; seed++) {
    let m = M.create({ id: 'x', mode: 'solo', seed, level: 'mini' });
    for (;;) { assert.deepEqual(S.unpack(clone(S.pack(m, null))).match, m); if (M.over(m)) break; m = M.actor(m) ? ok(send(m, seatOf(m) === 'author' ? { type: 'publish', groups: A.author(M.view(m, 'author'), 'mini').groups } : { type: 'guess', word: A.guess(M.view(m, 'guesser')).word })) : ok(M.next(m, M.round(m))); }
    assert.equal(m.games.length, 4);
  }
});

const N = null, NONE = [N, N, N, N], CLUE = [['food', 'hot', N, N], NONE, NONE], CLUE2 = [['food', 'hot', 'red', N], NONE, NONE], CLUE3 = [['food', 'red', N, N], NONE, NONE];
const freeSend = (m, seat, a) => { const v = M.view(m, 'guesser'); return M.act(m, { id: v.id, seq: v.seq, seat, ...a }); };
const freeGame = (word = '火锅', topic = '吃喝') => ok(freeSend(M.create({ id: 'x', mode: 'free', seed: 1 }), 'author', { type: 'write', word, topic }));

test('自由出题：写谜底、发布、判错、改线索、判对得 2 分；猜者看不到谜底', () => {
  let m = freeGame(); const seen = [];
  const look = () => { const v = M.view(m, 'guesser'); assert.equal('target' in v, false); assert.ok(!JSON.stringify(v).includes('火锅')); seen.push(v.phase); return v; };
  assert.deepEqual([look().topic, look().length], ['吃喝', 2]);
  m = ok(freeSend(m, 'author', { type: 'publish', groups: CLUE })); look();
  m = ok(freeSend(m, 'guesser', { type: 'guess', word: '烤肉' })); look();
  assert.equal(M.actor(m), 'a'); assert.equal(M.total(m), 0);
  assert.match(freeSend(m, 'guesser', { type: 'judge', ok: true }).error, /等出题者判定/);
  assert.ok(freeSend(m, 'author', { type: 'giveup' }).error); assert.ok(freeSend(m, 'author', { type: 'judge', ok: 'x' }).error);
  m = ok(freeSend(m, 'author', { type: 'judge', ok: false }));
  assert.ok(freeSend(m, 'author', { type: 'write', word: '面', topic: '吃喝' }).error, '发布后不能换谜底');
  m = ok(freeSend(m, 'author', { type: 'publish', groups: CLUE2 }));
  assert.match(freeSend(m, 'guesser', { type: 'guess', word: ' 烤 肉！' }).error, /猜过/);
  m = ok(freeSend(m, 'guesser', { type: 'guess', word: '麻辣火锅店' })); // 猜者自己的答案可以含谜底
  m = ok(freeSend(m, 'author', { type: 'judge', ok: true }));
  assert.equal(M.total(m), 2); assert.equal(M.view(m, 'guesser').target, '火锅');
  assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
  assert.deepEqual(M.recap(m).best.icons, 3);
});

test('自由出题：字面相同直接算对；空格、标点、大小写不计；不合格的词拒收', () => {
  for (const [word, say] of [['火锅', '火锅。'], ['《西游记》', '西游记'], ['KTV', 'ｋｔｖ'], ['a b', 'AB']]) {
    const m = ok(freeSend(ok(freeSend(freeGame(word, '不限'), 'author', { type: 'publish', groups: CLUE })), 'guesser', { type: 'guess', word: say }));
    assert.equal(M.total(m), 3, word);
  }
  const m = M.create({ id: 'x', mode: 'free', seed: 1 });
  for (const word of ['', '  ', '！？', '一二三四五六七八九十一', 5, null]) assert.ok(freeSend(m, 'author', { type: 'write', word, topic: '不限' }).error, String(word));
  assert.ok(freeSend(m, 'author', { type: 'write', word: '好', topic: 'x' }).error); assert.ok(freeSend(m, 'guesser', { type: 'write', word: '好', topic: '不限' }).error);
  assert.ok(freeSend(m, 'author', { type: 'publish', groups: CLUE }).error, '没写谜底不能发布');
  assert.equal(M.total(ok(freeSend(m, 'author', { type: 'giveup' }))), 0);
});

test('自由出题：第三次等待判定时不提前结算；三次判错为 0 分；每一步都能存取', () => {
  let m = freeGame(); const same = () => assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
  assert.deepEqual(S.unpack(clone(S.pack(M.create({ id: 'x', mode: 'free', seed: 1 })))).match.games[0].phase, 'write'); same();
  [[CLUE, '烤肉'], [CLUE2, '辣条'], [CLUE3, '番茄']].forEach(([groups, word], i) => {
    m = ok(freeSend(m, 'author', { type: 'publish', groups })); same();
    m = ok(freeSend(m, 'guesser', { type: 'guess', word })); same();
    assert.equal(M.results(m)[0], null); assert.equal(M.view(m, 'guesser').phase, 'judge');
    m = ok(freeSend(m, 'author', { type: 'judge', ok: false })); same();
    assert.equal(M.view(m, 'guesser').phase, i < 2 ? 'edit' : 'done');
  });
  assert.equal(M.results(m)[0].reason, 'miss');
  m = ok(M.next(m, 0)); assert.equal(M.roles(m).author, 'b'); same();
  const bad = clone(S.pack(m)); bad.games[0].topic = 'x'; assert.equal(S.unpack(bad), null);
});

test('灵感词：长度合格、互不重复，尽量不重复抽', () => {
  const I = require('../js/ideas.js'), all = I.TOPICS.flatMap(t => t.words);
  assert.equal(new Set(all).size, all.length); all.forEach(w => assert.equal(J.wordError(w), '', w));
  const used = I.TOPICS[0].words.slice(1); assert.equal(I.pick(I.TOPICS[0].name, used, () => 0.99).word, I.TOPICS[0].words[0]);
  assert.ok(I.pick(I.ANY, all, () => 0).word);
});

// —— 第 9 轮：关系图标与默契挑战 ——
test('关系图标：除默契挑战外都能发布，算一个图标，改关系算改动，存取不变，猜者看得到', () => {
  const E = require('../js/editor.js'), n = null, plain = [['food', 'red', n, n], ['tool', 'hot', n, n], [n, n, n, n]];
  const rel = id => [plain[0], [...plain[1], id], plain[2]];
  let m = freeGame(); const same = () => assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
  assert.ok(freeSend(m, 'author', { type: 'publish', groups: [[...plain[0], 'use'], plain[1], plain[2]] }).error, '第 1 组不能写');
  assert.ok(freeSend(m, 'author', { type: 'publish', groups: rel('x') }).error);
  assert.deepEqual(S.unpack(clone(S.pack(m, rel('not')))).draft, rel('not')); assert.equal(S.unpack(clone(S.pack(m, rel('x')))).draft, null);
  m = ok(freeSend(m, 'author', { type: 'publish', groups: rel('use') })); same();
  assert.equal(M.view(m, 'guesser').snapshots[0][1].rel, 'use');
  m = ok(freeSend(ok(freeSend(m, 'guesser', { type: 'guess', word: '烤肉' })), 'author', { type: 'judge', ok: false }));
  assert.ok(freeSend(m, 'author', { type: 'publish', groups: rel('use') }).error); m = ok(freeSend(m, 'author', { type: 'publish', groups: rel('from') })); same();
  const twin = M.create({ id: 'x', mode: 'pair', seed: 1 });
  assert.ok(freeSend(twin, 'author', { type: 'publish', groups: rel('use') }).error, '默契挑战不写关系'); assert.equal(S.unpack(clone(S.pack(twin, rel('use')))).draft, null);
  const alone = ok(freeSend(M.create({ id: 'x', mode: 'solo', seed: 1 }), 'author', { type: 'publish', groups: rel('use') })); // 一人局：AI 看到关系并猜一次
  assert.equal(M.view(alone, 'guesser').guesses.length, 1); assert.deepEqual(S.unpack(clone(S.pack(alone))).match, alone);
  let duo = M.create({ id: 'x', mode: 'duo', seed: 1 }); assert.deepEqual(S.unpack(clone(S.pack(duo, rel('use')))).draft, rel('use'));
  duo = ok(freeSend(duo, 'author', { type: 'publish', groups: rel('use') })); duo = ok(freeSend(duo, 'guesser', { type: 'guess', word: M.view(duo, 'author').target }));
  assert.deepEqual(S.unpack(clone(S.pack(duo))).match, duo); assert.deepEqual([M.recap(duo).best.icons, M.recap(duo).best.rivals], [5, 0]);
  let st = E.from(plain, 5);
  assert.ok(E.relate(st, 0, 'use').error); st = ok(E.relate(st, 1, 'use')); assert.equal(E.count(st), 5); assert.ok(E.relate(st, 2, 'not').error, '超出上限');
  st = ok(E.relate(st, 1, 'not')); st = ok(E.relate(st, 1, null)); assert.deepEqual(st.groups, plain); assert.deepEqual(ok(E.undo(st)).groups, rel('not'));
  assert.match(E.validate([plain[0], [n, n, n, n, 'use'], plain[2]]).join(), /第 2 组有关系，还缺物类/);
});

test('默契挑战：按相同图标计分，相关事物不分先后，对换两人结果一样', () => {
  const s = (...g) => g.map(([no, cls, ...attrs]) => ({ no, cls, attrs })), pts = (a, b) => { const x = J.overlap(a, b), y = J.overlap(b, a); assert.deepEqual([y.b.length, y.a.length], [x.a.length, x.b.length]); return x.a.length; };
  assert.equal(pts(s([1, 'person', 'love', 'secret']), s([1, 'person', 'secret', 'love'])), 3);
  assert.equal(pts(s([1, 'person', 'love']), s([1, 'feel', 'love'])), 1, '物类不同，属性仍可对上');
  assert.equal(pts(s([1, 'person'], [2, 'tool', 'hot']), s([1, 'person'], [3, 'tool', 'hot'])), 3);
  assert.equal(pts(s([1, 'person'], [2, 'tool', 'hot']), s([1, 'feel'], [2, 'food', 'hot'])), 0);
  assert.equal(pts(s([1, 'person'], [2, 'tool'], [3, 'tool', 'hot']), s([1, 'feel'], [2, 'tool', 'hot'])), 2, '取最多的配法');
});

test('默契挑战：先配的图标揭晓前谁也看不到；完整一局，每步可存取', () => {
  const n = null, none = [n, n, n, n], A1 = [['person', 'love', 'secret', n], none, none], B1 = [['person', 'love', 'red', n], none, none];
  let m = M.create({ id: 'x', mode: 'pair', seed: 7, level: 'hard' }); assert.equal(m.level, 'normal');
  const same = () => assert.deepEqual(S.unpack(clone(S.pack(m))).match, m), send = (seat, a) => freeSend(m, seat, a);
  assert.ok(send('guesser', { type: 'publish', groups: A1 }).error); assert.ok(send('author', { type: 'publish', groups: [['person', 'love', 'red', 'hot'], none, none] }).error, '最多三个');
  for (let r = 0; r < 6; r++) {
    assert.equal(M.roles(m).author, r % 2 ? 'b' : 'a');
    m = ok(send('author', { type: 'publish', groups: A1 })); same(); assert.equal(M.seat(m), 'guesser');
    for (const seat of ['author', 'guesser']) assert.ok(!JSON.stringify(M.view(m, seat)).includes('secret'), '提前露出对方的图标');
    assert.deepEqual(S.unpack(clone(S.pack(m, B1))).draft, B1);
    if (r === 5) m = ok(send('guesser', { type: 'giveup' })); else m = ok(send('guesser', { type: 'publish', groups: r ? B1 : A1 }));
    same(); if (r < 5) m = ok(M.next(m, r));
  }
  assert.equal(M.total(m), 3 + 4 * 2); assert.equal(M.over(m), true);
  assert.deepEqual(M.recap(m).best, { round: 0, target: M.pairPlan(7)[0].target, points: 3, icons: ['person', 'love', 'secret'] });
  for (let s = 0; s < 500; s++) assert.equal(new Set(M.pairPlan(s).map(q => q.topic)).size, 6);
});

// —— 第 10 轮：聚会模式、限时、默契同题口令 ——
test('聚会模式：3 到 6 人出题次数相同；猜中者与出题者同分；谜底不外露；每步可存取', () => {
  for (const players of M.PLAYERS) {
    let m = M.create({ id: 'x', mode: 'party', seed: 3, players }); const authors = {}, same = () => assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
    const send = (seat, a) => freeSend(m, seat, a), total = M.size(m); assert.equal(S.code(m), null);
    for (let r = 0; r < total; r++) {
      const me = M.roles(m).author, others = M.SEATS.slice(0, players).filter(k => k !== me); authors[me] = (authors[me] || 0) + 1; same();
      m = ok(send('author', { type: 'write', word: '火锅', topic: '吃喝' })); m = ok(send('author', { type: 'publish', groups: CLUE })); same();
      const v = M.view(m, 'guesser'); assert.deepEqual(v.party, others); assert.ok(!JSON.stringify(v).includes('火锅'));
      assert.ok(send('guesser', { type: 'guess', word: me }).error, '出题者不能算自己猜中'); assert.ok(send('guesser', { type: 'guess', word: 'z' }).error);
      if (r === 0) { m = ok(send('guesser', { type: 'guess', word: others[1] })); same(); assert.deepEqual([M.scores(m)[me], M.scores(m)[others[1]]], [3, 3]); assert.ok(send('guesser', { type: 'guess', word: others[0] }).error, '不能重复结算'); } else {
        m = ok(send('guesser', { type: 'guess', word: J.NOBODY })); same(); assert.ok(send('author', { type: 'publish', groups: CLUE }).error, '补线索要有改动');
        m = ok(send('author', { type: 'publish', groups: CLUE2 }));
        if (r === 1) m = ok(send('guesser', { type: 'guess', word: others[0] })); else { m = ok(send('guesser', { type: 'guess', word: J.NOBODY })); m = ok(send('author', { type: 'publish', groups: CLUE3 })); m = ok(send('guesser', { type: 'guess', word: J.NOBODY })); assert.equal(M.results(m)[r].reason, 'miss'); }
      }
      same(); assert.equal(M.over(m), r === total - 1); if (r < total - 1) m = ok(M.next(m, r));
    }
    assert.deepEqual(Object.values(authors), Array(players).fill(total / players)); assert.equal(Object.values(M.scores(m)).reduce((a, b) => a + b), 10); assert.equal(M.recap(m).best.round, 0);
    assert.equal(S.unpack({ ...clone(S.pack(m)), players: 7 }), null);
  }
  for (const x of [{ mode: 'party' }, { mode: 'party', players: 2 }, { mode: 'duo', players: 3 }, { mode: 'solo', limit: 5 }]) assert.throws(() => M.create({ id: 'x', seed: 1, ...x }));
});

test('限时：到点时去掉没放完的相关事物；发布不了返回空；超时与放弃分得清并可存取', () => {
  const half = [['food', 'hot', N, N], [N, 'red', N, N], NONE];
  assert.deepEqual(J.salvage(half, null, 8, false), CLUE); assert.equal(J.salvage(half, CLUE, 8, false), null, '和上一版相同');
  assert.equal(J.salvage([[N, 'hot', N, N], NONE, NONE], null, 8, false), null); assert.deepEqual(J.salvage([CLUE[0], [N, N, N, N, 'use'], NONE], null, 8, true), CLUE);
  let m = M.create({ id: 'x', mode: 'duo', seed: 1, limit: 30 }); assert.equal(m.limit, 30);
  const out = ok(freeSend(m, 'author', { type: 'giveup', late: true })); assert.equal(M.results(out)[0].late, true); assert.deepEqual(S.unpack(clone(S.pack(out))).match, out);
  assert.equal('late' in M.results(ok(freeSend(m, 'author', { type: 'giveup' })))[0], false);
  m = ok(freeSend(m, 'author', { type: 'publish', groups: CLUE })); assert.equal('late' in M.results(ok(freeSend(m, 'guesser', { type: 'giveup', late: true })))[0], false, '猜题不限时');
  const old = clone(S.pack(m)); delete old.limit; delete old.players; assert.equal(S.unpack(old).match.limit, 0);
});

test('默契挑战的同题口令：还原同样六个词；词表指纹不符时拒绝', () => {
  const m = M.create({ id: 'x', mode: 'pair', seed: 77 }), x = S.decode(S.code(m)); assert.deepEqual(x, { mode: 'pair', level: 'normal', seed: 77, deal: 24 }); assert.equal(S.code(x), S.code(m));
  for (const t of ['pair-1-77', 'pair-7', S.code(m) + '9999999999', 'pair--1']) assert.equal(S.decode(t), null);
});

// —— 第 11 轮：每日挑战 ——
test('每日挑战：同一天同题，相邻几天不同；连续天数跨月跨年都数得对', () => {
  const day = (y, m, d) => C.dayOf(new Date(y, m - 1, d));
  assert.equal(day(2026, 1, 5), '2026-01-05'); assert.ok(C.isDay('2026-01-05')); assert.ok(!C.isDay('2026-1-5') && !C.isDay(null));
  const seeds = Array.from({ length: 400 }, (_, i) => C.dailySeed(day(2026, 12, 1 + i)));
  assert.equal(new Set(seeds).size, seeds.length); assert.ok(seeds.every(s => s === s >>> 0));
  assert.ok(S.decode(S.code(M.create({ id: 'x', mode: 'solo', seed: seeds[0], level: C.DAILY }))), '能做成同题链接');
  const log = { '2026-12-29': 9, '2026-12-30': 0, '2026-12-31': 14 };
  assert.equal(C.streak(log, '2026-12-31'), 3); assert.equal(C.streak(log, '2027-01-01'), 3, '今天还没玩不算断'); assert.equal(C.streak(log, '2027-01-02'), 0);
  assert.equal(C.streak({ ...log, '2027-01-01': null }, '2027-01-01'), 3, '没玩完不算'); assert.equal(C.streak({ ...log, '2027-01-01': 6 }, '2027-01-01'), 4); assert.equal(C.streak({}, '2027-01-01'), 0);
});

/* —— 第 12 轮：题包、名字、战绩档案 —— */
test('题包：每包至少六组不重叠，六题都出自所选题包；口令和存档带得上，旧题库和别的模式不能选', () => {
  const { DECKS, DECK_BANK } = require('../js/words.js'), all = DECKS.flatMap(d => d.groups);
  assert.deepEqual([...all].sort(), GROUPS.map(g => g.id).sort());
  DECKS.forEach(d => {
    assert.ok(d.groups.length >= M.SIZE); assert.equal(GROUPS.slice(0, DECK_BANK).filter(g => d.groups.includes(g.id)).length, 6, '旧口令仍是当时的六组');
    const pool = GROUPS.filter(g => d.groups.includes(g.id)).flatMap(g => g.words), seen = new Set();
    for (let s = 0; s < 500; s++) { const p = M.plan(s, undefined, d.id); assert.equal(new Set(p.map(q => q.words)).size, 6); p.forEach(q => { assert.ok(pool.includes(q.target)); seen.add(q.target); }); }
    assert.equal(seen.size, d.groups.length * 6);
    let m = M.create({ id: 'x', mode: 'solo', seed: 77, level: 'mini', deck: d.id });
    assert.deepEqual(S.decode(S.code(m)), { level: 'mini', bank: GROUPS.length, seed: 77, deck: d.id });
    m = giveUp(m); m = ok(M.next(m, 0));
    const back = S.unpack(clone(S.pack(m))).match; assert.deepEqual(back, m); assert.equal(back.games[1].target, M.plan(77, undefined, d.id)[1].target);
  });
  ['mid-15-3-nature', 'mid-18-3-all', 'mid-18-3-none', 'mid-18-3-', 'mid-18-3-toString'].forEach(x => assert.equal(S.decode(x), null, x));
  assert.equal(S.decode('mid-15-3').deck, 'all');
  ['free', 'pair', 'party'].forEach(mode => assert.throws(() => M.create({ id: 'x', mode, seed: 1, deck: 'life', players: mode === 'party' ? 3 : 0 })));
  assert.throws(() => M.create({ id: 'x', mode: 'solo', seed: 1, deck: 'life', bank: 15 }));
  const recent = []; let k = 1; const random = () => (k = (k * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 2; i++) { const t = M.plan(M.fresh(recent, random, 60, 'solo', 'people'), undefined, 'people').map(q => q.target); assert.ok(!t.some(w => recent.includes(w))); recent.push(...t); }
});

test('聚会名字：没填的用座位称呼，太长截短，重名分得开；随存档保存，损坏时退回座位称呼', () => {
  assert.deepEqual(M.callNames(['小明', ' ', '小明', '一二三四五'], 5), ['小明', '乙', '小明丙', '一二三四', '戊']);
  assert.deepEqual(M.callNames(['乙', '', '乙'], 3), ['乙', '乙乙', '乙丙']);
  assert.deepEqual(M.callNames([null, 3, {}], 3), ['甲', '乙', '丙']);
  const m = M.create({ id: 'x', mode: 'party', seed: 1, players: 3, names: ['阿花', '', '小明'] }), data = clone(S.pack(m));
  assert.deepEqual(m.names, ['阿花', '乙', '小明']); assert.deepEqual(S.unpack(data).match, m);
  delete data.names; assert.deepEqual(S.unpack(data).match.names, ['甲', '乙', '丙']);
  assert.deepEqual(M.create({ id: 'x', mode: 'solo', seed: 1, names: ['阿花'] }).names, []);
});

test('战绩档案：逐题数得对，同一局只记一次，坏记录丢掉，汇总按题数加权', () => {
  const P = require('../js/profile.js'), day = '2026-12-30';
  const whole = m => { while (true) { m = finish(m); if (M.over(m)) return m; m = ok(M.next(m, M.round(m))); } };
  const m = whole(M.create({ id: 'a', mode: 'solo', seed: 9 })), x = P.digest(m, day), list = M.results(m), mine = list.filter((_, i) => !(i % 2));
  assert.deepEqual(x.mine.slice(0, 3), [3, mine.filter(r => r.reason === 'hit').length, mine.filter(r => r.attempt === 1).length]);
  assert.equal(x.theirs[0], 3); assert.equal(x.sum, M.total(m));
  assert.equal(x.mine[3], mine.reduce((t, r, i) => t + (r.reason === 'hit' ? m.games[i * 2].versions[r.attempt - 1].flat().filter(Boolean).length : 0), 0));
  assert.deepEqual(P.tidy(clone([x, x])), [x]); assert.equal(P.add([x], x).length, 1);
  let q = M.create({ id: 'b', mode: 'duo', seed: 3 }); for (let i = 0; i < 6; i++) { q = giveUp(q); if (i < 5) q = ok(M.next(q, i)); }
  const y = P.digest(q, day); assert.deepEqual([y.mine, y.theirs, y.best], [[6, 0, 0, 0], null, null]);
  const pair = { id: 'c', mode: 'pair', level: 'normal', day, sum: 9, same: [6, 9] };
  const bad = [null, 3, {}, { ...x, day: 'x' }, { ...x, mine: [3, 4, 0, 9] }, { ...x, theirs: null }, { ...x, mode: 'party' }, { ...x, level: 'constructor' }, { ...pair, same: [0, 0] }, { ...pair, same: [6, 19] }];
  assert.deepEqual(P.tidy(bad), []); assert.deepEqual(P.tidy('x'), []);
  assert.equal(P.tidy([{ ...x, best: { target: 'x', icons: 2, snapshot: [{ no: 1, cls: '<b>', attrs: [] }] } }])[0].best, null, '坏线索只丢线索');
  const best = (target, icons) => ({ target, icons, snapshot: [{ no: 1, cls: 'animal', attrs: [] }] });
  const log = P.tidy([{ ...x, id: '1', mine: [3, 1, 1, 2], best: best('甲', 3) }, { ...x, id: '2', mine: [2, 2, 0, 10], best: best('乙', 2) }, { ...x, id: '3', mine: [3, 0, 0, 0], best: best('甲', 2) }, y, pair]), s = P.summary(log);
  assert.deepEqual(s.solo.mine, { n: 8, hit: 3 / 8, first: 1 / 8, icons: 4 }); assert.deepEqual(s.solo.top.map(t => [t.target, t.icons]), [['甲', 2], ['乙', 2]]);
  assert.deepEqual(s.two.all, { n: 6, hit: 0, first: 0, icons: null }); assert.deepEqual(s.pair, { games: 1, each: 1.5, best: 9 });
  assert.deepEqual(P.summary([]).solo.mine, { n: 0, hit: null, first: null, icons: null });
  let many = []; for (let i = 0; i < P.KEEP + 5; i++) many = P.add(many, { ...pair, id: String(i) }); assert.deepEqual([many.length, many[0].id], [P.KEEP, '5']);
  assert.deepEqual(P.tidy(clone(many)), P.tidy(many));
});

/* —— 第 13 轮：每日题库按日期固定、默契挑战词表分版 —— */
test('每日挑战：题库版本按日期取，以后加题不影响加题前的日子', () => {
  C.DAILY_BANKS.forEach(([from, bank], i) => { assert.ok(C.isDay(from) && bank >= M.SIZE && bank <= GROUPS.length); if (i) assert.ok(from > C.DAILY_BANKS[i - 1][0]); });
  const table = [['2026-12-30', 18], ['2027-02-01', 21]];
  assert.deepEqual(['2020-01-01', '2026-12-30', '2027-01-31', '2027-02-01', '2027-12-31'].map(d => C.dailyBank(d, table)), [18, 18, 18, 21, 21]);
  assert.equal(C.dailyBank('2026-12-31'), 18);
  // 写死一天的题目：谁改动了抽题或前 18 组，这里会报错
  assert.deepEqual(M.plan(C.dailySeed('2026-12-31'), C.dailyBank('2026-12-31')).map(q => q.target), ['洗衣机', '圣诞节', '瀑布', '想家', '笛子', '高跟鞋']);
});

test('默契挑战词表：旧链接和没记版本的旧存档仍是原来的词，新局用新词表', () => {
  const I = require('../js/ideas.js');
  assert.equal(I.PRINTS[12], 727635, '第 9 到 12 轮发出的链接用的指纹');
  I.TOPICS.forEach(t => assert.equal(t.words.length, I.DEAL, t.name));
  const old = S.decode('pair-727635-77'); assert.equal(old.deal, 12);
  const first = I.TOPICS.flatMap(t => t.words.slice(0, 12)), seen = new Set();
  for (let s = 0; s < 1500; s++) { M.pairPlan(s, 12).forEach(q => assert.ok(first.includes(q.target))); M.pairPlan(s).forEach(q => seen.add(q.target)); }
  assert.equal(seen.size, I.TOPICS.length * I.DEAL, '每个词都抽得到');
  const m = M.create({ id: 'x', mode: 'pair', seed: 77, deal: 12 }), saved = clone(S.pack(m)); assert.equal(S.code(m), 'pair-727635-77'); delete saved.deal;
  assert.deepEqual(S.unpack(saved).match, m); assert.equal(S.unpack({ ...saved, deal: 13 }), null);
  assert.throws(() => M.create({ id: 'x', mode: 'pair', seed: 1, deal: 5 })); assert.throws(() => M.create({ id: 'x', mode: 'solo', seed: 1, deal: 12 }));
});

test('默契挑战：记着近八局的词，连玩二十局，新局与近八局不重复', () => {
  const recent = []; let k = 5, again = 0; const random = () => (k = (k * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 20; i++) { const t = M.pairPlan(M.fresh(recent.slice(-48), random, 60, 'pair')).map(q => q.target); again += t.filter(w => recent.slice(-48).includes(w)).length; recent.push(...t); }
  assert.ok(again <= 2, `重复 ${again} 个`);
});

/* —— 第 14 轮：加题不改旧题、按搭档分开的档案、认图标 —— */
test('加了三组题：当天和旧链接的六题不变，新题库从第二天起用，新词都抽得到', () => {
  assert.equal(C.dailyBank('2027-01-01'), 21);
// 加题前就记下的两套题
  assert.deepEqual(M.plan(3, 18, 'nature').map(q => q.target), ['台风', '草原', '螃蟹', '长颈鹿', '蝴蝶', '玫瑰']);
  assert.deepEqual(M.plan(9, 18).map(q => q.target), ['生日', '花瓶', '面条', '自行车', '警察', '松树']);
  const fresh = GROUPS.slice(18).flatMap(g => g.words), seen = new Set();
  for (let s = 0; s < 1000; s++) { M.plan(s).forEach(q => seen.add(q.target)); M.plan(s, 18).forEach(q => assert.ok(!fresh.includes(q.target))); }
  fresh.forEach(w => assert.ok(seen.has(w), w));
});

test('战绩档案按搭档分开：名字截短，旧记录算没记名，一人局不受影响', () => {
  const P = require('../js/profile.js'), day = '2026-12-31', play = (id, mode, mate) => P.digest(finishAll(M.create({ id, mode, seed: 5 })), day, mate);
  const log = [play('1', 'duo', '小林'), play('2', 'solo', '小林'), play('3', 'duo', ' 一二三四五 '), play('4', 'duo', '小林'), play('5', 'duo')];
  assert.deepEqual(log.map(x => x.mate), ['小林', '', '一二三四', '小林', '']);
  assert.deepEqual(P.mates(log), ['小林', '一二三四']);
  assert.deepEqual(['小林', '一二三四', ''].map(n => { const s = P.summary(P.withMate(log, n)); return [s.two.games, s.solo.games]; }), [[2, 1], [1, 1], [1, 1]]);
  assert.deepEqual(P.tidy(clone(log)), log);
  const old = clone(log); old.forEach(x => delete x.mate); assert.deepEqual(P.mates(P.tidy(old)), []);
  assert.equal(P.tidy([{ ...log[0], mate: 5 }])[0].mate, '');
});

test('认图标：十题不重复，四个选项含答案且同属一种，不放意思相近的；认错的下一轮再出，坏记录丢掉', () => {
  const Q = require('../js/quiz.js'); let k = 7; const random = () => (k = (k * 48271) % 2147483647) / 2147483647, seen = new Set();
  for (let i = 0; i < 400; i++) {
    const q = Q.create({}, random); assert.equal(new Set(q.list.map(x => x.id)).size, Q.SIZE);
    q.list.forEach(({ id, options }) => { seen.add(id); assert.equal(new Set(options).size, 4); assert.ok(options.includes(id)); options.forEach(o => { assert.equal(Q.ALL[o].kind, Q.ALL[id].kind); assert.ok(!(A.NEAR[id] || []).includes(o)); }); });
  }
  assert.equal(seen.size, Q.TOTAL);
  let q = Q.create({}, random), log = {}; assert.equal(Q.next(q), q, '没选不能往下走');
  const wrong = Q.now(q).options.find(x => x !== Q.now(q).id), first = Q.now(q).id;
  while (!Q.over(q)) { const { id } = Q.now(q), x = q.at ? id : wrong; q = Q.pick(q, x); assert.equal(Q.pick(q, id), q, '只算第一次点的'); log = Q.note(log, id, x); q = Q.next(q); }
  assert.deepEqual(Q.missed(q), [{ id: first, as: wrong }]); assert.deepEqual([log[first], Q.known(log)], [[1, 0, wrong], 9]);
  for (let i = 0; i < 20; i++) assert.ok(Q.create(log, random).list.some(x => x.id === first), '认错的要再出');
  assert.equal(Q.known(Q.note(log, first, first)), 10);
  const all = {}; for (let i = 0, n = {}; i < 8; i++) { Q.create(n, random).list.forEach(x => { n = Q.note(n, x.id, x.id); all[x.id] = 1; }); } assert.equal(Object.keys(all).length, Q.TOTAL, '八轮就能见全');
  assert.deepEqual(Q.tidy(clone(log)), log); assert.deepEqual(Q.tidy({ 无: [1, 1, null], bw: [1, 2, null], red: 'x', big: [2, 1, 'toString'], toString: [1, 1, null] }), { big: [2, 1, null] }); [null, 1, 'x', []].forEach(x => assert.deepEqual(Q.tidy(x), {}));
});

test('重玩次数：进存档、只影响 AI 出题；旧存档按第一次算，坏的作废，口令不带', () => {
  const first = take => M.create({ id: 'x', mode: 'solo', seed: 5, take });
  const next = m => { const v = M.view(m, 'author'), r = M.act(m, { id: v.id, seq: v.seq, seat: 'author', type: 'giveup' }); assert.ok(!r.error, r.error); return M.next(r.state, 0).state; };
  const a = next(first(0)), b = next(first(1));
  assert.deepEqual(a.games.map(g => [g.target, g.words]), b.games.map(g => [g.target, g.words]));
  assert.equal(S.code(a), S.code(b));
  const p = JSON.parse(JSON.stringify(S.pack(b))); assert.deepEqual(S.unpack(p).match, b);
  delete p.take; assert.equal(S.unpack(p).match.take, 0, '旧存档');
  [-1, 1.5, '1', 1000].forEach(take => assert.equal(S.unpack({ ...p, take }), null));
  assert.throws(() => first(-1));
});

test('认图标的提醒：只报最近一次认错的，认对就消', () => {
  const Q = require('../js/quiz.js');
  let seen = {}; assert.equal(Q.mixed(seen, 'clear'), null); assert.equal(Q.mixed({}, 'constructor'), null);
  seen = Q.note(seen, 'clear', 'white'); assert.equal(Q.mixed(seen, 'clear'), 'white');
  seen = Q.note(seen, 'clear', 'clear'); assert.equal(Q.mixed(seen, 'clear'), null);
});

/* —— 第 15 轮 —— */
test('进阶换相像候选词：开局、存取、口令一致；旧存档、旧口令和别的难度仍是原来的六个词', () => {
  const m = M.create({ id: 'x', mode: 'solo', seed: 41, level: 'hard' }), old = M.create({ id: 'x', mode: 'solo', seed: 41, level: 'hard', close: false });
  assert.equal(m.close, true); assert.equal(m.games[0].target, old.games[0].target); assert.deepEqual(old.games[0].words, M.plan(41)[0].words);
  assert.deepEqual(m.games[0].words, M.plan(41, undefined, 'all', true)[0].words);
  assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
  const p = clone(S.pack(old)); delete p.close; assert.deepEqual(S.unpack(p).match, old); assert.equal(S.unpack({ ...p, close: 1 }), null); assert.equal(S.unpack({ ...p, close: true, level: 'mid' }), null);
  const bank = GROUPS.length; assert.deepEqual([S.code(m), S.code(old)], [`close-${bank}-41`, `hard-${bank}-41`]);
  assert.deepEqual(S.decode(S.code(m)), { level: 'hard', bank, seed: 41, deck: 'all', close: true }); assert.deepEqual(S.decode('hard-18-41-nature'), { level: 'hard', bank: 18, seed: 41, deck: 'nature' });
  ['normal', 'mid', 'mini'].forEach(level => assert.equal(M.create({ id: 'x', mode: 'duo', seed: 1, level }).close, false)); ['free', 'pair', 'party'].forEach(mode => assert.equal(M.create({ id: 'x', mode, seed: 1, level: 'hard', players: mode === 'party' ? 3 : 0 }).close, false));
  assert.throws(() => M.create({ id: 'x', mode: 'solo', seed: 1, level: 'mid', close: true }));
  const pool18 = GROUPS.slice(0, 18).flatMap(g => g.words); for (let s = 0; s < 300; s++) M.plan(s, 18, 'all', true).forEach(q => q.words.forEach(w => assert.ok(pool18.includes(w), '旧题库的口令混进了新词')));
});

test('本局亮点：猜中几题、一次就中几题、误会挑差得最多的；没猜错时没有', () => {
  const seed = [...Array(5000).keys()].find(s => M.plan(s)[0].target === '熊猫'), n = null, none = [n, n, n, n];
  let m = M.create({ id: 'x', mode: 'duo', seed });
  const pub = g => { m = ok(send(m, { type: 'publish', groups: g })); }, say = word => { m = ok(send(m, { type: 'guess', word })); };
  pub([['animal', 'bw', n, n], none, none]); say('斑马'); assert.equal(M.story(m).oops.why, null);
  pub([['animal', 'bw', 'stripe', n], none, none]); say('老虎'); pub([['animal', 'bw', n, n], ['plant', 'slim', n, n], none]); say('熊猫');
  const s = M.story(m); assert.deepEqual([s.hits, s.first, s.oops.word, s.oops.why.id, s.oops.round], [1, 0, '老虎', 'stripe', 0]);
  m = ok(M.next(m, 0)); pub([[BOOK[M.view(m, 'author').target].cls, n, n, n], none, none]); say(M.view(m, 'author').target); assert.deepEqual([M.story(m).hits, M.story(m).first], [2, 1]);
});

test('全模式随机整局：四种难度，猜对、猜错、超时、放弃、越权和重复动作混着来，每步都能存取，分数对得上', () => {
  let seed = 7; const rand = k => { seed = (seed * 48271) % 2147483647; return seed % k; }, pick = l => l[rand(l.length)], ids = kind => Object.keys(ICONS).filter(i => ICONS[i].kind === kind), C = ids('class'), T = ids('attr');
  const ends = {}; let steps = 0;
  const mess = (cap, last) => { // 随机但合法的一版；和上一版一样就换一个
    for (;;) {
      const row = c => [c, ...Array(3).fill(null)], g = [row(pick(C)), row(null), row(null)]; let left = cap - 1;
      if (rand(2) && left > 1) { g[1][0] = pick(C); left--; }
      for (let i = 0; i < 4 && left; i++) { const r = g[g[1][0] ? rand(2) : 0], s = r.indexOf(null), t = pick(T); if (s > 0 && !r.includes(t)) { r[s] = t; left--; } }
      if (!last || E.changed(last, g)) return g;
    }
  };
  for (const mode of ['solo', 'duo', 'free', 'pair', 'party', 'relay', 'few', 'card']) for (const level of Object.keys(M.LEVELS)) for (let k = 0; k < 25; k++) {
    let m = M.create({ id: 'f', mode, level, seed: rand(1e6), take: rand(3), limit: pick(M.LIMITS), players: M.isCrowd(mode) ? pick(M.PLAYERS) : 0 }), last = null;
    for (;;) {
      steps++; assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
      if (last) assert.ok(M.act(m, last).error, '旧动作不能再生效');
      if (!M.actor(m)) {
        const res = M.results(m).pop(); ends[res.late ? 'late' : res.reason] = (ends[res.late ? 'late' : res.reason] || 0) + 1; assert.ok(res.points >= 0 && res.points <= 3);
        if (M.over(m)) break;
        const before = M.total(m), r = M.round(m); m = ok(M.next(m, r)); last = null; assert.ok(M.next(m, r).error, '连点不跳题'); assert.ok(M.total(m) >= before); continue;
      }
      const seat = M.seat(m), v = M.view(m, seat), base = { id: v.id, seq: v.seq, seat };
      if (seat === 'guesser' && mode !== 'pair') assert.ok(!('target' in v) || v.target === undefined || v.target === null, '猜者看得到谜底');
      assert.ok(M.act(m, { ...base, seat: seat === 'author' ? 'guesser' : 'author', type: 'giveup' }).error, '越权');
      let a = { type: 'giveup', late: seat === 'author' && !!m.limit && !!rand(2) };
      if (v.phase === 'judge') a = { type: 'judge', ok: !!rand(2) };
      else if (rand(12)) a = v.phase === 'write' ? { type: 'write', word: pick(['雨衣', '月饼']), topic: require('../js/ideas.js').TOPICS[0].name } : v.phase === 'tell' ? { type: 'guess', word: pick(['雨衣', '月饼']) } : v.phase === 'guess' ? { type: 'guess', word: mode === 'party' ? pick([...v.party, J.NOBODY]) : mode === 'free' ? pick(['雨衣', '月饼', '猫', '海', '山'].filter(w => !v.guesses.some(x => x.word === w))) : pick(v.words.filter(w => !v.guesses.some(x => x.word === w))) } : { type: 'publish', groups: mess(v.cap, v.lastGroups) };
      last = { ...base, ...a }; m = ok(M.act(m, last));
    }
    assert.equal(M.total(m), M.results(m).reduce((s, x) => s + x.points, 0)); assert.equal(M.results(m).length, M.size(m)); M.story(m); M.recap(m);
  }
  ['hit', 'miss', 'giveup', 'late', 'pair', 'relay', 'card'].forEach(x => assert.ok(ends[x] > 10, x)); console.log('随机整局 800 局', steps, '步', ends);
});

// —— 第 16 轮：接力翻译、默契词典、新题组 ——
test('接力翻译：每人起头一条，写词收尾；每一棒只看得到上一棒交来的；每步可存取', () => {
  const { ANY } = require('../js/ideas.js');
  for (const players of M.PLAYERS) {
    let m = M.create({ id: 'x', mode: 'relay', seed: 3, players, level: 'hard' }); const n = players + players % 2;
    assert.equal(m.level, 'normal'); assert.equal(M.size(m), players); assert.equal(S.code(m), null);
    const same = () => assert.deepEqual(S.unpack(clone(S.pack(m))).match, m), go = (seat, a) => freeSend(m, seat, a);
    for (let r = 0; r < players; r++) {
      const order = M.relayOrder(players, r); assert.equal(order.length, n); assert.equal(order[0], M.SEATS[r]); assert.equal(new Set(order.slice(0, players)).size, players);
      order.forEach((k, i) => assert.notEqual(k, order[i + 1], '不会自己传给自己'));
      assert.equal(M.actor(m), order[0]); assert.ok(go('author', { type: 'write', word: '', topic: ANY }).error);
      m = ok(go('author', { type: 'write', word: '起头词', topic: ANY })); same();
      for (let i = 0; i < n; i += 2) {
        assert.equal(M.actor(m), order[i]); const held = i ? `第${i}棒` : '起头词', a = M.view(m, 'author');
        assert.equal(a.target, held); if (i) assert.ok(!JSON.stringify(a).includes('起头词'), '配图的人看得到原词');
        assert.deepEqual([a.snapshots, a.guesses, a.lastGroups], [[], [], null]);
        m = ok(go('author', { type: 'publish', groups: CLUE })); same();
        assert.equal(M.actor(m), order[i + 1]); const g = M.view(m, 'guesser'); assert.equal(g.snapshots.length, 1); assert.ok(!/起头词|第\d棒/.test(JSON.stringify(g)), '写词的人看得到词');
        assert.ok(go('author', { type: 'guess', word: '越权' }).error); assert.ok(go('guesser', { type: 'guess', word: ' ' }).error);
        m = ok(go('guesser', { type: 'guess', word: r === 0 ? '起头词' : r === 1 && i + 2 === n ? '起头词' : `第${i + 2}棒` })); same();
        if (r === 0) assert.deepEqual(M.view(m, 'author').snapshots.length, i + 2 === n ? n / 2 : 0);
        if (r === 0 && i + 2 < n) { m = ok(go('author', { type: 'giveup' })); break; } // 半路收场
      }
      const res = M.results(m)[r]; assert.equal(M.actor(m), null);
      assert.equal(res.reason, r === 0 ? 'giveup' : 'relay'); assert.equal(res.points, +(r === 1)); assert.equal(res.drift.length, r ? n / 2 : 0);
      if (r < players - 1) m = ok(M.next(m, r));
    }
    assert.equal(M.over(m), true); assert.equal(M.total(m), 1); M.story(m); M.recap(m);
  }
  for (const x of [{ players: 2 }, { players: 0 }, { players: 3, deck: 'life' }]) assert.throws(() => M.create({ id: 'x', mode: 'relay', seed: 1, ...x }));
});
test('接力翻译：最多五个图标；字面相同才算没变，空格和标点不算', () => {
  let m = M.create({ id: 'x', mode: 'relay', seed: 1, players: 3 }); const go = (seat, a) => freeSend(m, seat, a), N = null;
  m = ok(go('author', { type: 'write', word: '热 狗', topic: require('../js/ideas.js').ANY }));
  assert.ok(go('author', { type: 'publish', groups: [['food', 'red', 'hot', 'slim'], ['animal', 'small', N, N], [N, N, N, N]] }).error);
  m = ok(go('author', { type: 'publish', groups: [['food', 'red', 'hot', 'slim'], ['animal', N, N, N], [N, N, N, N]] })); m = ok(go('guesser', { type: 'guess', word: '热狗' }));
  m = ok(go('author', { type: 'publish', groups: CLUE })); m = ok(go('guesser', { type: 'guess', word: '香肠' }));
  assert.deepEqual([M.results(m)[0].drift, M.results(m)[0].points], [[1], 0]);
});
test('默契词典：只收两人局说通的线索，按词数排，旧记录和坏记录不出错', () => {
  const P = require('../js/profile.js'), day = '2026-12-31';
  const duo = M.create({ id: 'd', mode: 'duo', seed: 5 }), done = P.digest(finishAll(duo), day, '小林');
  assert.ok(Array.isArray(done.said)); assert.deepEqual(P.digest(finishAll(M.create({ id: 's', mode: 'solo', seed: 5 })), day).said, []);
  const base = { ...done, said: [['熊猫', ['animal', 'bw']], ['企鹅', ['bw', 'cold']]] }, log = P.tidy([base, { ...base, id: 'e', said: [['斑马', ['bw']], ['熊猫', ['bw', 'slim']]] }]);
  assert.equal(log.length, 2);
  const book = P.lexicon(log); assert.deepEqual(book[0], { id: 'bw', words: ['熊猫', '斑马', '企鹅'] }); assert.ok(!book.some(x => x.id === 'animal'), '物类不列'); assert.equal(book[1].id, 'slim', '同数时近的在前');
  const { said, ...old } = base; assert.deepEqual(P.lexicon(P.tidy([old])), []);
  assert.deepEqual(P.tidy([{ ...base, said: [['x', ['constructor']], [3, ['bw']], null, ['好', ['bw']]] }])[0].said, [['好', ['bw']]]);
});
test('进阶候选词：食物、交通、植物补词后，换得出原题组以外的词', () => {
  const pool = GROUPS.flatMap(g => g.words);
  for (const id of ['food', 'vehicle', 'plant', 'meal', 'ride', 'wood']) { const g = GROUPS.find(x => x.id === id); for (const t of g.words) assert.ok(A.rack(t, pool, 1).some(w => !g.words.includes(w)), t); }
});

// —— 第 17 轮：接力的「意思一样」、最少图标、四组新题 ——
test('接力：揭晓后可把字面不同的词标成意思一样，能取消，存取不丢；传回原词也跟着算', () => {
  const { ANY } = require('../js/ideas.js'), play = words => {
    let m = M.create({ id: 'x', mode: 'relay', seed: 1, players: 5 }); const go = (seat, a) => freeSend(m, seat, a);
    m = ok(go('author', { type: 'write', word: words[0], topic: ANY }));
    words.slice(1).forEach((w, i) => { if (!i) assert.ok(M.mark(m, 0, 0).error, '没揭晓不能标'); m = ok(go('author', { type: 'publish', groups: CLUE })); m = ok(go('guesser', { type: 'guess', word: w })); });
    return m;
  };
  const res = m => { const x = M.results(m)[0]; assert.deepEqual(S.unpack(clone(S.pack(m))).match, m); return [x.drift, x.points]; };
  let m = play(['脚踏车', '自行车', '单车', '摩托车']); assert.deepEqual(res(m), [[0, 1, 2], 0]);
  m = ok(M.mark(m, 0, 1)); m = ok(M.mark(m, 0, 0)); assert.deepEqual(res(m), [[2], 0]); assert.deepEqual(M.view(m, 'guesser').same, [0, 1]);
  m = ok(M.mark(m, 0, 2)); assert.deepEqual(res(m), [[], 1]); m = ok(M.mark(m, 0, 2)); assert.deepEqual(res(m), [[2], 0]);
  m = play(['自行车', '汽车', '马路', '脚踏车']); assert.deepEqual(res(m), [[0, 1, 2], 0]);
  m = play(['脚踏车', '马路', '自行车', '脚踏车']); assert.deepEqual(res(m), [[0, 1, 2], 1]); m = ok(M.mark(m, 0, 2)); assert.deepEqual(res(m), [[0, 1], 1], '变走又变回来');
  m = play(['猫', '猫', '狗', '狗']); [0, 2, 3, -1, 1.5, '1', undefined].forEach(i => assert.ok(M.mark(m, 0, i).error, String(i))); assert.ok(M.mark(m, 1, 0).error); assert.deepEqual(res(ok(M.mark(m, 0, 1))), [[], 1]);
  const bad = clone(S.pack(m)); for (const same of [[0], [9], 'x', [null], {}]) { bad.games[0].same = same; assert.equal(S.unpack(bad), null, JSON.stringify(same)); }
  assert.ok(M.mark(M.create({ id: 'x', mode: 'solo', seed: 1 }), 0, 0).error, '别的模式不能标');
});
test('最少图标：谜底都有两个图标的说法，说得清 AI 就一次猜中，并列就不猜；口令和存取带得上', () => {
  const N = null, none = [N, N, N, N], rows = s => [0, 1, 2].map(g => { const c = s.find(x => x.no === g + 1); return c ? [c.cls, ...c.attrs, N, N, N].slice(0, 4) : none; }), seen = new Set();
  GROUPS.forEach(g => g.words.forEach(t => A.duets(t, g.words).forEach(s => { assert.equal(s.reduce((n, c) => n + 1 + c.attrs.length, 0), 2); assert.deepEqual(A.guess({ seed: 1, words: g.words, guesses: [], snapshots: [s] }).tied, [t]); })));
  for (let seed = 0; seed < 400; seed++) { const p = M.fewPlan(seed); assert.equal(new Set(p.map(q => q.words[0])).size, 6); p.forEach(q => { seen.add(q.target); assert.ok(A.duets(q.target, q.words).length); }); }
  assert.ok(seen.size > GROUPS.length * 6 * 0.85, `能出的词只有 ${seen.size} 个`);
  let m = M.create({ id: 'x', mode: 'few', seed: 9, level: 'hard', taught: { 熊猫: { attrs: ['red'], links: {} } } }); assert.deepEqual([m.level, m.taught, M.size(m)], ['normal', {}, 6]);
  assert.equal(S.code(m), `few-${GROUPS.length}-9`); const x = S.decode(S.code(m)); assert.deepEqual(x, { mode: 'few', level: 'normal', bank: GROUPS.length, seed: 9 }); assert.equal(S.code(x), S.code(m)); for (const s of ['few-3-9', 'few-99-9', 'few-24-99999999999', 'few-24']) assert.equal(S.decode(s), null);
  assert.deepEqual(M.fewPlan(9, 24).map(q => q.words.join()).filter(w => !GROUPS.slice(0, 24).some(g => g.words.join() === w)), [], '旧口令不混进新题');
  for (let r = 0; r < 6; r++) {
    const v = M.view(m, 'author'); assert.deepEqual([M.roles(m).author, M.roles(m).guesser, v.cap, v.rel], ['a', 'ai', 2, undefined]); assert.equal(v.phase, 'edit');
    const { cls } = require('../js/words.js').BOOK[v.target];
    assert.ok(M.act(m, { id: v.id, seq: v.seq, seat: 'author', type: 'publish', groups: [[cls, 'bw', 'red', N], none, none] }).error, '三个图标');
    if (r === 0) { // 只放物类，六个词并列，AI 不猜
      m = ok(send(m, { type: 'publish', groups: [[cls, N, N, N], none, none] })); assert.deepEqual(M.view(m, 'author').guesses, [{ word: J.NOBODY, ok: false }]); assert.equal(M.view(m, 'author').left, 2); assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
    }
    m = ok(send(m, { type: 'publish', groups: rows(A.duets(v.target, v.words)[0]) })); assert.equal(M.results(m)[r].points, r ? 3 : 2);
    if (r < 5) m = ok(M.next(m, r));
  }
  assert.ok(M.over(m)); assert.equal(M.total(m), 17); assert.deepEqual([M.story(m).oops, M.recap(m).best], [null, null]);
  const duo = M.create({ id: 'd', mode: 'duo', seed: 9 }), v = M.view(duo, 'author'), g = ok(send(duo, { type: 'publish', groups: [[require('../js/words.js').BOOK[v.target].cls, 'bw', N, N], none, none] })); assert.ok(send(g, { type: 'guess', word: J.NOBODY }).error, '别的模式不能不猜');
});
test('加了四组题：明天为止的每日题和旧链接不变，新词都抽得到，天象、衣物、时间、心情的进阶候选词换得开', () => {
  assert.deepEqual(['2027-01-02', '2027-01-03'].map(d => C.dailyBank(d)), [24, 28]);
  assert.deepEqual(M.plan(3, 24).map(q => q.target), ['高跟鞋', '草原', '汉堡', '台灯', '西瓜', '公鸡']); const pool = GROUPS.flatMap(g => g.words), seen = new Set(); for (let s = 0; s < 1500; s++) M.plan(s).forEach(q => seen.add(q.target)); assert.equal(seen.size, pool.length);
  for (const id of ['sky', 'wear', 'festival', 'mood', 'weather', 'outfit', 'days', 'knot']) { const g = GROUPS.find(x => x.id === id); for (const t of g.words) assert.ok(A.rack(t, pool, 1).some(w => !g.words.includes(w)), t); }
});

// —— 第 18 轮：我的词、谜题卡片、两图标说法的顺序 ——
test('我的词：拆词、去重、太长和超量的不收；坏存档丢掉；重名、空包、超包数拒绝', () => {
  const K = require('../js/packs.js'), I = require('../js/ideas.js');
  assert.deepEqual(K.parse('老王 小李  老王').words, ['老王', '小李']); assert.deepEqual(K.parse('Tom Cat，甄嬛传\n甄嬛传、 琅琊榜;'), { words: ['Tom Cat', '甄嬛传', '琅琊榜'], long: [], over: 0 });
  assert.deepEqual(K.parse('一二三四五六七八九十一\n！！\n好').words, ['好']); assert.equal(K.parse('一二三四五六七八九十一').long.length, 1); assert.equal(K.parse(Array.from({ length: 65 }, (_, i) => 'w' + i).join('\n')).over, 5); assert.deepEqual(K.parse(null).words, []);
  let { list } = K.put([], -1, ' 同事 ', '老王、小李'); assert.deepEqual(list, [{ name: '同事', words: ['老王', '小李'] }]);
  assert.ok(K.put(list, -1, '同事', '甲').error); assert.ok(K.put(list, -1, '', '甲').error); assert.ok(K.put(list, -1, '剧', ' ，').error); assert.deepEqual(K.put(list, 0, '同事', '老张').list, [{ name: '同事', words: ['老张'] }]);
  for (const n of ['剧', '书', '歌']) list = K.put(list, -1, n, '一').list; assert.ok(K.put(list, -1, '菜', '一').error); assert.deepEqual(K.tidy(clone(list)), list);
  assert.deepEqual(K.tidy([null, 3, { name: '空', words: [] }, { name: '坏', words: [1, '好 的'] }, { name: '坏', words: ['x'] }, { name: 'x', words: 'abc' }]), [{ name: '坏', words: ['好 的'] }]); assert.deepEqual(K.tidy('x'), []);
  const t = I.own('同事'); assert.ok(I.isTopic(t)); assert.equal(I.label(t), '同事'); for (const x of ['我的·', '我的·一二三四五', '同事', '我的· ']) assert.equal(I.isTopic(x), false, x);
  assert.deepEqual(I.pick(t, ['老王'], () => 0, ['老王', '小李']), { word: '小李', topic: t }); assert.equal(I.pick(t, ['老王'], () => 0, ['老王']).word, '老王', '用完了从头来');
  for (const mode of ['free', 'party', 'relay', 'card']) { let m = M.create({ id: 'x', mode, seed: 1, players: M.isCrowd(mode) ? 3 : 0 }); m = ok(freeSend(m, 'author', { type: 'write', word: '小李', topic: t })); assert.deepEqual(S.unpack(clone(S.pack(m))).match, m); if (mode !== 'relay') assert.equal(M.view(m, 'guesser').topic, t); }
});
test('谜题卡片：写词、配一版图就完成，不限时不记分；链接来回一致，看不出谜底，改坏的不认', () => {
  const R = require('../js/riddle.js'), { ANY, own } = require('../js/ideas.js');
  let m = M.create({ id: 'x', mode: 'card', seed: 1, level: 'hard', limit: 30 }); assert.deepEqual([m.level, m.limit, M.size(m), S.code(m)], ['normal', 0, 1, null]);
  m = ok(freeSend(m, 'author', { type: 'write', word: '麻辣火锅', topic: '吃喝' })); assert.equal(M.view(m, 'author').cap, 8); assert.ok(!JSON.stringify(M.view(m, 'guesser')).includes('火锅'));
  m = ok(freeSend(m, 'author', { type: 'publish', groups: CLUE })); assert.ok(M.over(m)); assert.deepEqual(M.results(m)[0], { points: 0, reason: 'card' }); assert.deepEqual(S.unpack(clone(S.pack(m))).match, m);
  const v = M.view(m, 'guesser'), q = { target: v.target, topic: v.topic, words: [], snapshot: v.snapshots[0] }, code = R.encode(q);
  assert.deepEqual(R.decode(code), q); assert.match(code, /^[\w-]+$/); assert.ok(!Buffer.from(code, 'base64url').toString().includes('火锅'));
  for (let i = 0; i < code.length; i++) { const bad = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1), x = R.decode(bad); assert.ok(x === null || JSON.stringify(x) === JSON.stringify(q), `第 ${i} 位改了还认`); }
  for (const x of [null, undefined, '', 'a', '===', code.slice(1), code + 'A', 'x'.repeat(5000)]) assert.equal(R.decode(x), null);
  const snap = [{ no: 1, cls: 'food', attrs: [] }], base = { target: '火锅', topic: ANY, words: [], snapshot: snap };
  assert.deepEqual(R.decode(R.encode({ ...base, topic: own('<b>') })).topic, own('<b>'));
  for (const x of [{ target: '' }, { target: '一二三四五六七八九十一' }, { topic: '没有' }, { words: ['火锅'] }, { words: ['一', '二', '三', '四', '五', '六'] }, { snapshot: [] }, { snapshot: [{ no: 2, cls: 'food', attrs: [] }] }, { snapshot: [{ no: 1, cls: 'red', attrs: [] }] }, { snapshot: [{ no: 1, cls: 'food', attrs: ['constructor'] }] }, { snapshot: [{ no: 1, cls: 'food', attrs: ['red', 'red'] }] }, { snapshot: [{ no: 1, cls: 'food', attrs: [], rel: 'at' }] }, { snapshot: [...snap, ...snap] }]) assert.equal(R.decode(R.encode({ ...base, ...x })), null, JSON.stringify(x));
  for (let seed = 0; seed < 300; seed++) M.plan(seed).forEach(({ words, target }) => { const y = { target, topic: ANY, words, snapshot: snap }; assert.deepEqual(R.decode(R.encode(y)), y); });
});
test('猜谜题：三次机会，字面不管空格标点；写答案的看过谜底可认定同义；图片里没有谜底，标记要转义', () => {
  const R = require('../js/riddle.js'), { ANY, own } = require('../js/ideas.js'), snapshot = [{ no: 1, cls: 'food', attrs: ['red', 'hot', 'soft'] }, { no: 2, cls: 'person', attrs: ['pair'], rel: 'use' }], q = { target: '热狗', topic: own('<b>'), words: [], snapshot };
  const go = (s, w) => { const r = R.guess(s, w); assert.ok(!r.error, r.error); return r.state; }; let s = R.create(q);
  assert.ok(R.guess(s, ' ').error); s = go(s, '香肠'); assert.ok(R.guess(s, '香 肠').error); assert.equal(R.claim(s, 0), s, '没揭晓不能认定'); assert.deepEqual([go(s, '热 狗！').end, go(s, '热狗').at], ['hit', 2]);
  s = go(go(s, '面包'), '汉堡'); assert.deepEqual([s.end, R.left(s)], ['miss', 0]); assert.ok(R.guess(s, '热狗').error); assert.equal(R.claim(s, 5), s); assert.deepEqual([R.claim(s, 0).end, R.claim(s, 0).at], ['hit', 1]);
  assert.equal(R.reveal(R.create(q)).end, 'open');
  const six = { ...q, target: '西瓜', words: ['西瓜', '香蕉', '辣椒', '面条', '汤圆', '冰淇淋'] }; assert.ok(R.guess(R.create(six), '热狗').error); assert.equal(go(R.create(six), '西瓜').end, 'hit'); const miss = R.reveal(go(R.create(six), '香蕉')); assert.equal(R.claim(miss, 0), miss, '选词的不能认定');
  const pic = R.picture(q); assert.ok(!pic.svg.includes('热狗')); assert.ok(!pic.svg.includes('<b>')); assert.match(pic.svg, /2 个字/); assert.ok(R.picture(six).height > pic.height); assert.equal((pic.svg.match(/<svg /g) || []).length, 1 + 4 + 3);
});
test('两图标说法：顺口的在前，每个词至少有一种说得通的，次序不影响出哪些题', () => {
  let odd = 0; GROUPS.forEach(g => g.words.forEach(t => { const e = A.duets(t, g.words).map(s => A.ease(t, s)); assert.deepEqual(e, [...e].sort()); if (e.length) assert.ok(e[0] < 3, t); odd += e.filter(x => x === 3).length; })); assert.ok(odd > 0);
  const bw = A.duets('熊猫', ['熊猫', '香蕉', '西瓜', '雨伞', '飞机', '医生']); assert.equal(A.ease('熊猫', bw[0]), 0);
});

// —— 第 19 轮：二维码、谜题连成一组、词包发给朋友 ——
test('二维码：定位图形和格式信息齐全，内容固定时图案不变，装不下返回 null', () => {
  const Q = require('../js/qr.js'), crypto = require('node:crypto'), print = m => crypto.createHash('sha256').update(m.map(r => r.join('')).join('\n')).digest('hex').slice(0, 16);
  // 指纹对应的图案在第 19 轮用 ZXing 逐个解出过原文，改了编码要重新验证
  const marks = [[20, 'a3e099e1e0c9e07c'], [60, '19c129e174d83394'], [140, '49b689d901c44acc'], [300, '8abea0cfb8fcd9fd'], [560, 'ff619f63f8c20507'], [1019, '8a50a157e3728ca2'], [1271, '17fa5d54f8c414e8']]; for (const [n, want] of marks) { const m = Q.encode('https://a.b/?ask='.padEnd(n, 'Ab_9xZ-')); assert.equal(print(m), want, `长度 ${n}`); assert.equal((m.length - 17) % 4, 0); for (const [x, y] of [[0, 0], [m.length - 7, 0], [0, m.length - 7]]) assert.deepEqual([m[y][x], m[y + 1][x + 1], m[y + 3][x + 3]], [1, 0, 1]); }
  assert.ok(Q.encode('a'.repeat(1273))); assert.equal(Q.encode('a'.repeat(1274)), null); const p = Q.picture(Q.encode('a'), 4); assert.equal(p.width, (21 + 8) * 4); assert.equal((Q.encode('谜题').length - 17) / 4, 1);
});
const OLD_ASK = 'oE3wKgxBw2LUmu7OOdRjyiHMWcs-gtfJinE3-WhHBljY9eYUgzjOWLm-7ZKiHVHEPSQnUdwx2BJKRG3dkFTft__wipTls_2f6qX-kr4_OyDgvveM';
test('谜题连成一组：第 18 轮发出的链接照旧能读；两到五道来回一致，重复和改坏的不认；攒的时候有提示', () => {
  const R = require('../js/riddle.js'), { ANY } = require('../js/ideas.js'), { seal } = require('../js/link.js'), q = (target, words = []) => ({ target, topic: ANY, words, snapshot: [{ no: 1, cls: 'food', attrs: ['red'] }] });
  const old = R.decode(OLD_ASK); assert.equal(old.target, '糖葫芦'); assert.equal(old.snapshot[1].rel, 'from'); assert.equal(R.encode(old), OLD_ASK); assert.deepEqual(R.decodeSet(OLD_ASK), [old]);
  const list = ['火锅', '寿司', '粽子', '月饼', '烤鸭'].map(t => q(t)); list[1] = q('西瓜', ['西瓜', '香蕉', '辣椒', '面条', '汤圆', '冰淇淋']);
  for (let n = 1; n <= 5; n++) { const code = R.encodeSet(list.slice(0, n)); assert.deepEqual(R.decodeSet(code), list.slice(0, n)); if (n > 1) assert.equal(R.decode(code), null); for (let i = 0; i < code.length; i += 7) { const x = R.decodeSet(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)); assert.ok(x === null || JSON.stringify(x) === JSON.stringify(list.slice(0, n))); } }
  const row = t => [t, ANY, [], [[1, 0, 'food', 'red']]]; assert.equal(R.decodeSet(seal([2, row('一'), row('二')])).length, 2); for (const x of [[2], [2, row('一')], [2, row('一'), row('一')], [2, ...'一二三四五六'].map((t, i) => (i ? row(t) : t)), [2, row('一'), null], [2, row('一'), []], [3, row('一'), row('二')], ['pack', '一', ['二']], {}, 5, null]) assert.equal(R.decodeSet(seal(x)), null, JSON.stringify(x));
  let codes = []; for (const x of list) codes = R.gather(codes, x).codes; assert.equal(codes.length, 5); assert.match(R.gather(codes, list[0]).error, /已经在里面/); assert.match(R.gather(codes, q('火 锅', [])).error, /已经有一道/); assert.match(R.gather(codes, q('汤圆')).error, /最多 5 道/);
  assert.deepEqual(R.tidy([...codes, codes[0], 'x', 3]), codes); assert.deepEqual(R.tidy([codes[0], codes[0], null]), [codes[0]]); assert.deepEqual(R.tidy('x'), []);
});
test('猜一组：没揭晓不能往下，按第几次猜中计分，认定同义改分；存取一致，存档坏了从头来', () => {
  const R = require('../js/riddle.js'), { ANY } = require('../js/ideas.js'), list = ['火锅', '寿司', '粽子', '月饼'].map(target => ({ target, topic: ANY, words: [], snapshot: [{ no: 1, cls: 'food', attrs: [] }] })), code = R.encodeSet(list);
  let r = R.run(list); const same = () => assert.deepEqual(R.unpack(clone(R.pack(r, code)), code, list), r), say = w => { const x = R.guess(r.plays[r.at], w); assert.ok(!x.error, x.error); r = R.play(r, x.state); same(); }, next = () => { r = R.next(r); same(); };
  assert.equal(R.next(r), r); say('火锅'); next(); say('饭团'); assert.equal(R.next(r), r); r = R.play(r, R.reveal(r.plays[1])); same(); assert.equal(R.total(r), 3); r = R.play(r, R.claim(r.plays[1], 0)); same(); assert.equal(R.total(r), 6); next();
  say('一'); say('二'); say('三'); assert.equal(R.total(r), 6); r = R.play(r, R.claim(r.plays[2], 2)); same(); assert.equal(R.total(r), 7); next(); say('饼'); say('月饼'); assert.equal(R.total(r), 9); next(); assert.equal(r.at, 4); assert.equal(R.next(r), r);
  const good = clone(R.pack(r, code)); assert.equal(R.unpack(good, 'x', list), null); for (const bad of [null, {}, { ...good, at: 9 }, { ...good, plays: [] }, { ...good, plays: good.plays.map(() => [[], false, -1]) }, { ...good, at: 0 }, { ...good, plays: good.plays.map(() => [['', ''], false, -1]) }]) assert.equal(R.unpack(bad, code, list), null);
});
test('谜题图片：给了网址就带二维码，没有谜底；一组只画第 1 道并写明道数；太长时略过二维码', () => {
  const R = require('../js/riddle.js'), { ANY } = require('../js/ideas.js'), q = { target: '火锅', topic: ANY, words: [], snapshot: [{ no: 1, cls: 'food', attrs: ['red'] }] }, link = 'https://a.b/?ask=' + R.encode(q);
  const a = R.picture(q), b = R.picture(q, { link }), c = R.picture(q, { link, count: 3 }), d = R.picture(q, { link: 'a'.repeat(2000) }); assert.deepEqual([a.code, b.code, c.code, d.code], [false, true, true, false]); assert.ok(b.height > a.height + 200); assert.equal(d.height, a.height);
  assert.match(c.svg, /第 1 道：/); assert.match(c.svg, /一共 3 道/); assert.ok(!/道/.test(b.svg)); for (const x of [a, b, c, d]) assert.ok(!x.svg.includes('火锅'));
});
test('词包链接：来回一致，带空格的词不拆开，最长也读得出；改坏、超量、和谜题混用的不认', () => {
  const K = require('../js/packs.js'), R = require('../js/riddle.js'), { seal } = require('../js/link.js');
  for (const p of [{ name: '同事', words: ['老王', '小李'] }, { name: '剧', words: ['Tom Cat'] }, { name: '<i>', words: Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0') + '一二三四五六七八') }]) { const code = K.encode(p); assert.deepEqual(K.decode(code), p); assert.equal(R.decodeSet(code), null); assert.deepEqual(K.put([], -1, p.name, K.listing(p.words)).list, [p]); assert.equal(K.decode(code.slice(1)), null); assert.equal(K.decode(code + 'A'), null); }
  for (const x of [['pack', '同事', []], ['pack', '', ['一']], ['pack', '一二三四五', ['一']], ['pack', '同事', ['一', '一']], ['pack', '同事', ['一', 3]], ['pack', '同事', ['一、二']], ['pack', '同事', ['一二三四五六七八九十一']], ['pack', '同事', Array.from({ length: 61 }, (_, i) => 'w' + i)], ['pack', '同事', '一'], [1, '同事', ['一']], null, 3]) assert.equal(K.decode(seal(x)), null, JSON.stringify(x));
  for (const x of [null, '', 'abc', OLD_ASK]) assert.equal(K.decode(x), null); assert.ok(K.same({ name: 'a', words: ['x'] }, { name: 'a', words: ['x'] })); assert.ok(!K.same({ name: 'a', words: ['x'] }, { name: 'a', words: ['x', 'y'] }));
});

// —— 第 20 轮：每周主题、调换谜题次序、抽词避开近几局写过的 ——
test('每周主题：周一到周日同一套，跨月跨年和夏令时都数得对；主题轮着来，加主题不影响已经开始的周', () => {
  const at = (y, m, d, h = 12) => C.weekOf(new Date(y, m - 1, d, h)); assert.deepEqual([at(2026, 12, 28, 0), at(2027, 1, 3, 23), at(2027, 1, 4, 0), at(2027, 3, 29)], ['2026-12-28', '2026-12-28', '2027-01-04', '2027-03-29']);
  assert.ok(C.isWeek('2026-12-28') && !C.isWeek('2026-12-29') && !C.isWeek('x') && !C.isWeek(null));
  let day = new Date(2026, 11, 28), prev = null; for (let i = 0; i < 7 * 60; i++, day.setDate(day.getDate() + 1)) { const w = C.weekOf(day); assert.ok(C.isWeek(w), w); if (i % 7 === 0) { assert.notEqual(w, prev); assert.equal(C.weekly(w, undefined, {}).theme, THEMES[i / 7 % 8]); } else assert.equal(w, prev); prev = w; }
  const table = [['2026-12-28', 2], ['2027-01-25', 3]]; assert.deepEqual(['2026-12-28', '2027-01-04', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08'].map(w => THEMES.indexOf(C.weekly(w, table, {}).theme)), [0, 1, 1, 0, 1, 2]);
  assert.deepEqual(C.pastWeeks('2026-12-28', 3), []); assert.deepEqual(C.pastWeeks('2027-01-11', 3), ['2027-01-04', '2026-12-28']); assert.equal(C.pastWeeks('2027-06-07', 3).length, 3);
  // 写死第一周的题：改动了主题的题组或抽题，这里会报错
  const w = C.weekly('2026-12-28'); assert.deepEqual(M.plan(w.seed, w.bank, w.deck).map(q => q.target), ['围巾', '春节', '折扇', '遥控车', '清明节', '睡衣']);
});
test('主题：每个至少六组，名字和代号不重复；六题都出自它，口令和存档带得上；旧题库和别的模式不能选', () => {
  const ids = [...THEMES, ...DECKS].map(t => t.id); assert.equal(new Set(ids).size, ids.length); assert.ok(ids.every(id => /^[a-z]+$/.test(id))); assert.equal(new Set(THEMES.map(t => [...t.groups].sort().join())).size, THEMES.length);
  for (const t of THEMES) {
    assert.ok(t.groups.length >= M.SIZE && new Set(t.groups).size === t.groups.length); for (const id of t.groups) assert.ok(GROUPS.findIndex(g => g.id === id) >= 0 && GROUPS.findIndex(g => g.id === id) < t.bank, id);
    for (let s = 0; s < 40; s++) { const from = M.plan(s, t.bank, t.id).map(q => GROUPS.find(g => g.words === q.words).id); assert.equal(new Set(from).size, 6); assert.ok(from.every(id => t.groups.includes(id))); }
    const m = M.create({ id: 'w', mode: 'solo', seed: 5, level: 'mid', bank: t.bank, deck: t.id }), x = S.decode(S.code(m)); assert.deepEqual([x.deck, x.bank, x.seed], [t.id, 28, 5]); assert.deepEqual(S.unpack(clone(S.pack(m))).match, m); assert.equal(S.decode(`mid-27-5-${t.id}`), null); assert.throws(() => M.create({ id: 'w', mode: 'few', seed: 5, deck: t.id }));
  }
});
test('调换谜题次序：只往前挪一位，第一道和越界的不动；抽词先避开近几局写过的，避不开再放宽', () => {
  const R = require('../js/riddle.js'), I = require('../js/ideas.js'), list = ['a', 'b', 'c']; assert.deepEqual(R.raise(list, 2), ['a', 'c', 'b']); assert.deepEqual(R.raise(list, 1), ['b', 'a', 'c']); for (const i of [0, 3, -1]) assert.equal(R.raise(list, i), list);
  const mine = ['一', '二', '三'], all = (used, past) => [...new Set([0, .4, .8].map(x => I.pick('我的·词', used, () => x, mine, past).word))].join(''); assert.equal(all(['一'], ['二']), '三'); assert.equal(all(['一'], ['二', '三']), '二三'); assert.equal(all(mine, mine), '一二三'); assert.equal(all([], undefined), '一二三');
});

test('每周主题逢节：节日落在那一周里，指定的主题都在，前后两周不重样，没写到的周照旧', () => {
  const real = { '2026-12-28': '2027-01-01', '2027-02-01': '2027-02-06', '2027-04-26': '2027-05-01', '2027-05-31': '2027-06-01', '2027-06-07': '2027-06-09', '2027-09-13': '2027-09-15', '2027-09-27': '2027-10-01', '2027-12-27': '2028-01-01', '2028-01-24': '2028-01-26',
    '2028-05-01': '2028-05-01', '2028-05-22': '2028-05-28', '2028-05-29': '2028-06-01', '2028-09-25': '2028-10-01', '2028-10-02': '2028-10-03', '2029-01-01': '2029-01-01', '2029-02-12': '2029-02-13', '2029-04-30': '2029-05-01', '2029-05-28': '2029-06-01',
    '2029-06-11': '2029-06-16', '2029-09-17': '2029-09-22', '2029-10-01': '2029-10-01', '2029-12-31': '2030-01-01', '2030-01-28': '2030-02-03' }; // 春节、端午、中秋按香港天文台的历表
  const at = day => C.weekOf(new Date(...day.split('-').map((n, i) => n - (i === 1))));
  Object.entries(C.FEASTS).forEach(([w, [feast, id]]) => { assert.ok(C.isWeek(w), w); if (feast) assert.equal(at(real[w]), w, feast); if (id) assert.ok(THEMES.some(t => t.id === id), id); assert.ok(feast || id); });
  const weeks = Array.from({ length: 170 }, (_, i) => C.shift('2026-12-28', 7 * i)), ids = weeks.map(w => C.weekly(w).deck);
  ids.forEach((id, i) => assert.ok(id !== ids[i + 1] && id !== ids[i + 2], `${weeks[i]} 附近重样`));
  weeks.filter(w => !(C.FEASTS[w] || [])[1]).forEach(w => assert.deepEqual({ ...C.weekly(w), feast: '' }, C.weekly(w, undefined, {})));
  const w = C.weekly('2027-02-01'); assert.deepEqual([w.theme.name, w.feast, w.seed], ['过年过节', '春节', C.weekly('2027-02-01', undefined, {}).seed]);
  assert.equal(new Set(M.plan(w.seed, w.bank, w.deck).map(q => q.target)).size, M.SIZE);
});

test('每日和每周的成绩：完成几次、最长连续、有哪些月份、月历格子和跨月的周', () => {
  const daily = { '2026-12-30': 9, '2026-12-31': 12, '2027-01-01': 18, '2027-01-02': null, '2027-01-03': 15 }, weekly = { '2026-12-28': 14, '2027-01-04': null };
  assert.deepEqual(P.tally(daily), { done: 4, pass: 3, mean: 13.5 }); assert.equal(P.tally({}), null); assert.equal(P.tally({ '2027-01-01': null }), null);
  assert.equal(P.longest(daily), 3); assert.equal(P.longest({}), 0);
  assert.deepEqual(P.months(daily, weekly, '2027-02-10'), ['2026-12', '2027-01', '2027-02']); assert.deepEqual(P.months({}, {}, '2027-02-10'), ['2027-02']);
  const odd = P.months({ '1999-01-01': 3, '2099-01-01': 5 }, {}, '2027-02-10'); assert.equal(odd.length, 60); assert.equal(odd.at(-1), '2027-02', '日期错乱也看得到这个月');
  const jan = P.calendar('2027-01', daily, weekly); assert.equal(jan.cells.length, 42);
  assert.deepEqual(jan.cells.slice(0, 4), [null, null, null, null]); assert.deepEqual(jan.cells.slice(4, 8).map(x => x.score), [18, null, 15, undefined], '1 月 1 日是周五');
  assert.equal(jan.cells.filter(Boolean).length, 31); assert.deepEqual(jan.weeks.map(x => x.day), ['2026-12-28', '2027-01-04']);
  assert.deepEqual(P.calendar('2026-12', daily, weekly).weeks.map(x => x.day), ['2026-12-28']); assert.equal(P.calendar('2028-02', {}, {}).cells.filter(Boolean).length, 29);
});

/* —— 第 22 轮：常被误会的图标 —— */
test('误会记进档案：只记真人出的题，坏的丢掉；同样的误会合并，次数多的在前，教过的不列', () => {
  const P = require('../js/profile.js'), day = '2026-12-31', none = Array(4).fill(null);
  const seed = [...Array(5000).keys()].find(s => M.plan(s)[0].target === '熊猫');
  const act = (m, seat, a) => { const v = M.view(m, seat), r = M.act(m, { id: v.id, seq: v.seq, seat, ...a }); assert.equal(r.error, undefined); return r.state; };
  let m = M.create({ id: 't', mode: 'duo', seed });
  m = act(m, 'author', { type: 'publish', groups: [['animal', 'stripe', null, null], none, none] }); m = act(m, 'guesser', { type: 'guess', word: '老虎' });
  m = act(m, 'author', { type: 'publish', groups: [['animal', 'yellow', null, null], none, none] }); m = act(m, 'guesser', { type: 'guess', word: '长颈鹿' });
  assert.deepEqual(M.mistakes(m).map(x => [x.target, x.word, x.why.id, x.clue.no]), [['熊猫', '老虎', 'stripe', 1], ['熊猫', '长颈鹿', 'yellow', 1]]);
  while (!M.over(m)) { if (M.actor(m) === null) m = M.next(m, m.games.length - 1).state; else m = act(m, M.seat(m), { type: 'giveup' }); }
  const x = P.digest(m, day); assert.deepEqual(x.traps[0], ['熊猫', '老虎', 'stripe', '']); assert.deepEqual(P.tidy(clone([x])), [x]);
  const { traps, ...old } = x; assert.deepEqual(P.tidy([old])[0].traps, []); assert.deepEqual(P.traps([old]), []);
  assert.deepEqual(P.tidy([{ ...x, traps: [['熊猫', '<b>', 'stripe', ''], ['熊猫', '熊猫', 'stripe', ''], ['熊猫', '老虎', 'constructor', ''], ['熊猫', '老虎', 'stripe', 'bw'], null, ['熊猫', '老虎', 'stripe', '']] }])[0].traps, [['熊猫', '老虎', 'stripe', '']]);
  const log = [{ traps: [['熊猫', '老虎', 'stripe', ''], ['企鹅', '斑马', 'stripe', '']] }, { traps: [['熊猫', '老虎', 'stripe', ''], ['辣椒', '香蕉', 'yellow', '']] }], rows = P.traps(log);
  assert.deepEqual(rows.map(y => [y.id, y.n, y.cases.map(c => c.target).join()]), [['stripe', 3, '熊猫,企鹅'], ['yellow', 1, '辣椒']]);
  assert.deepEqual(P.traps(log, c => c.id === 'stripe').map(y => y.id), ['yellow']);
  /* 一人局：人只写「物类＋一个惹误会的属性」，猜错就放弃；轮到人猜也放弃 */
  let n = 0; for (let i = 0; i < 20; i++) {
    let g = M.create({ id: 's' + i, mode: 'solo', seed: i });
    while (!M.over(g)) {
      if (M.actor(g) === null) { g = M.next(g, g.games.length - 1).state; continue; }
      const v = M.view(g, M.seat(g)); if (M.seat(g) !== 'author' || v.snapshots.length) { g = act(g, M.seat(g), { type: 'giveup' }); continue; }
      const w = BOOK[v.target], rival = BOOK[v.words.find(x => x !== v.target)], id = rival.attrs.find(a => !w.attrs.includes(a) && !w.also.includes(a)) || rival.attrs[0]; g = act(g, 'author', { type: 'publish', groups: [[w.cls, id, null, null], none, none] });
    }
    const mine = g.games.filter((_, r) => !(r % 2)).map(x => x.target); P.digest(g, day).traps.forEach(t => { n++; assert.ok(mine.includes(t[0]), 'AI 出的题不算'); });
  }
  assert.ok(n > 0, '二十局里总有几次'); assert.deepEqual(P.tidy([{ ...x, mode: 'free' }])[0].traps, [], '自由出题没有词库可查');
});

test('误会练习：每道题只有一个分得开，按 AI 的计分判；最近的误会在前，练会后又犯要重新练', () => {
  const D = require('../js/drill.js'), { ICONS } = require('../js/icons.js'), rng = s => () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, late = s => { const r = rng(s); r(); r(); return r; }; // 小种子的头几个数偏小
  const kinds = {}, none = []; let n = 0;
  // 同物类的任意两词，挑一个惹得出误会的属性，都要能出题
  Object.values(BOOK).forEach(a => Object.values(BOOK).filter(b => b !== a && b.cls === a.cls).forEach(b => {
    const id = [...b.attrs, ...b.also].find(x => !a.attrs.includes(x) && !a.also.includes(x)); if (!id) return;
    const c = { target: a.name, wrong: b.name, id, cls: '', at: 'g' }, q = D.question(c, {}, late(++n)); if (!q) { none.push([a.name, b.name]); return; }
    kinds[q.kind] = (kinds[q.kind] || 0) + 1;
    assert.equal(new Set(q.options.map(x => x.id)).size, 4); assert.ok(!q.options.some(x => x.id === id), '惹过误会的不再给选'); assert.ok(q.options.every(x => ICONS[x.id].kind === q.kind));
    assert.deepEqual(q.options.filter(x => x.mine > x.other).map(x => x.id), [q.right], a.name + b.name);
    const groups = q.kind === 'attr' ? [{ no: 1, cls: a.cls, attrs: [q.right] }] : [{ no: 1, cls: a.cls, attrs: [] }, { no: 2, cls: q.right, attrs: [] }]; assert.ok(A.score(a.name, groups).total > A.score(b.name, groups).total);
  }));
  assert.deepEqual(none, []); assert.ok(kinds.attr > 300 && kinds.class > 300, JSON.stringify(kinds));
  const log = [{ id: 'g1', traps: [['熊猫', '老虎', 'stripe', ''], ['企鹅', '斑马', 'stripe', '']] }, { id: 'g2' }, { id: 'g3', traps: [['熊猫', '斑马', 'yellow', 'plant'], ['熊猫', '老虎', 'stripe', '']] }];
  const list = D.collect(log); assert.deepEqual(list.map(c => c.wrong + c.at), ['斑马g3', '老虎g3', '斑马g1']); assert.equal(D.collect(log, c => c.id === 'stripe').length, 1);
  let s = D.create(list, [], {}, rng(5)), done = [];
  assert.equal(s.list.length, 3); assert.equal(D.next(s), s, '没选不能往下走'); assert.equal(D.pick(s, 'nope'), s);
  done = D.note(done, s.list[0], s.list[0].right); s = D.pick(s, s.list[0].right); assert.equal(D.pick(s, s.list[0].options.find(x => x.id !== s.list[0].right).id), s, '只算第一次'); s = D.next(s);
  const bad = s.list[1].options.find(x => x.id !== s.list[1].right).id; done = D.note(done, s.list[1], bad); s = D.next(D.pick(s, bad));
  assert.deepEqual(D.missed(s).map(q => q.wrong), [s.list[1].wrong]); assert.equal(done.length, 1); assert.ok(D.isDone(done, list[0]));
  assert.equal(D.create(list, done, {}, rng(6)).list.at(-1).wrong + D.create(list, done, {}, rng(6)).list.at(-1).id, '斑马yellow', '练会的排在后面');
  assert.deepEqual(D.tidy(clone(done), log), done); assert.deepEqual(D.tidy(done, []), []); for (const x of [null, {}, 'x', [1, null, {}]]) assert.deepEqual(D.tidy(x, log), []);
  const more = [...log, { id: 'g4', traps: [['熊猫', '斑马', 'yellow', 'plant']] }]; assert.equal(D.isDone(D.tidy(done, more), D.collect(more)[0]), false, '又犯了就重新练');
  assert.deepEqual(D.note(done, list[0], bad), []); assert.equal(D.create([], [], {}, rng(1)).list.length, 0);
  // 教过 AI 的联想会改变对错，仍然只有一个分得开
  const taught = { 老虎: { attrs: ['bw', 'slow', 'soft'], links: {} } }; for (let i = 1; i < 200; i++) { const q = D.question(list[1], taught, rng(i)); assert.equal(q.options.filter(x => x.mine > x.other).length, 1); assert.ok(!['bw', 'slow'].includes(q.right)); }
});

// —— 第 24 轮：想得最不一样的一题、练习的示范说法、节日的区分点 ——
test('想得最不一样：先挑正好相反的，再看对上几个；放弃的不算；按座位排，不管谁先配', () => {
  const X = require('../js/apart.js'), { ICONS } = require('../js/icons.js'), P = require('../js/profile.js'), n = null, none = [n, n, n, n], line = (...ids) => [[...ids, n, n, n, n].slice(0, 4), none, none];
  assert.ok(X.FOES.flat().every(id => ICONS[id] && ICONS[id].kind === 'attr')); assert.ok(X.isFoe('hot', 'cold') && X.isFoe('cold', 'hot') && !X.isFoe('hot', 'hot') && !X.isFoe('hot', 'fast'));
  const s = (...g) => g.map(([no, cls, ...attrs]) => ({ no, cls, attrs }));
  assert.deepEqual(X.clash(s([1, 'feel', 'love', 'hot']), s([1, 'time', 'cold'])), ['hot', 'cold']); assert.equal(X.clash(s([1, 'feel', 'hot']), s([1, 'feel'], [2, 'place', 'cold'])), null, '说的不是同一样东西');
  assert.deepEqual(X.clash(s([1, 'feel'], [2, 'place', 'hot']), s([1, 'feel'], [3, 'place', 'cold'])), ['hot', 'cold']); assert.equal(X.clash(s([1, 'feel'], [2, 'sky', 'hot']), s([1, 'feel'], [2, 'place', 'cold'])), null);
  const play = rounds => { let m = M.create({ id: 'x', mode: 'pair', seed: 7 }); rounds.forEach((r, i) => { if (!r) m = ok(freeSend(m, 'author', { type: 'giveup' })); else { m = ok(freeSend(m, 'author', { type: 'publish', groups: r[0] })); m = ok(freeSend(m, 'guesser', { type: 'publish', groups: r[1] })); } if (i < 5) m = ok(M.next(m, i)); }); return m; };
  const same = [line('person', 'love'), line('person', 'love')], far = [line('person', 'love'), line('tool', 'red', 'big')], foe = [line('person', 'love', 'hot'), line('person', 'love', 'cold')];
  const words = M.pairPlan(7).map(q => q.target);
  let m = play([same, far, same, foe, null, same]); assert.deepEqual(X.farthest(m), { round: 3, target: words[3], points: 2, odd: [['cold'], ['hot']], clash: ['cold', 'hot'] }, '第 4 题由乙先配，甲的仍排在前面');
  m = play([same, far, same, null, far, same]); const x = X.farthest(m); assert.deepEqual([x.round, x.clash, x.odd], [1, null, [['tool', 'red', 'big'], ['person', 'love']]]);
  assert.equal(X.farthest(play([same, same, same, same, same, [line('person', 'love', 'red'), line('person', 'love', 'secret')]])), null, '对上两个又不相反，说不上不一样'); assert.equal(X.farthest(play([null, null, null, null, null, null])), null);
  // 进档案、读回来、坏的丢掉、同一个词只列最近一次
  const one = P.digest(m, '2026-12-31', '小林'); assert.deepEqual(one.apart, [[words[1], ['tool', 'red', 'big'], ['person', 'love']], [words[4], ['person', 'love'], ['tool', 'red', 'big']]]); assert.deepEqual(P.tidy(clone([one])), [one]);
  const bare = clone(one); delete bare.apart; assert.deepEqual(P.tidy([bare])[0].apart, [], '旧记录没有这一项');
  for (const bad of [3, [], ['x', [], []], ['x', ['nope'], ['red']], ['x', ['red'], ['constructor']], [1, ['red'], ['big']], ['x', ['red', 'red', 'red', 'red'], []]]) { assert.deepEqual(P.tidy([{ ...clone(one), apart: bad }])[0].apart, [], JSON.stringify(bad)); assert.deepEqual(P.tidy([{ ...clone(one), apart: [bad, one.apart[0]] }])[0].apart, [one.apart[0]], JSON.stringify(bad)); }
  const log = P.tidy([one, { ...one, id: '2', apart: ['冬天', ['hot', 'food'], ['cold']] }, { ...one, id: '3', apart: [words[1], ['red'], []] }]);
  assert.deepEqual(P.apart(log), [{ word: words[1], a: ['red'], b: [], clash: false, before: 0, later: null }, { word: '冬天', a: ['hot', 'food'], b: ['cold'], clash: true, before: 0, later: null }, { word: words[4], a: ['person', 'love'], b: ['tool', 'red', 'big'], clash: false, before: 0, later: null }]); assert.deepEqual(P.apart([{ mode: 'solo' }]), []);
});
test('误会练习：示范说法先用词库里典型的，要绕着说时改考相关事物', () => {
  const D = require('../js/drill.js'), rng = s => { const r = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; r(); r(); return r; }; let n = 0, loose = 0, attrs = 0, fit = 0;
  Object.values(BOOK).forEach(a => Object.values(BOOK).filter(b => b !== a && b.cls === a.cls).forEach(b => {
    const id = [...b.attrs, ...b.also].find(x => !a.attrs.includes(x) && !a.also.includes(x)); if (!id) return;
    const c = { target: a.name, wrong: b.name, id, cls: '', at: 'g' }, q = D.question(c, {}, rng(++n)); loose += a.loose.includes(q.right);
    if (q.kind === 'attr' && a.attrs.some(x => x !== id && D.weigh(c, x, {}).kind === 'right')) { attrs++; fit += a.attrs.includes(q.right); } // 有常用属性分得开，就不拿别的当示范
  }));
  assert.equal(fit, attrs); assert.ok(attrs > 1000); assert.ok(loose <= 3, `${loose} / ${n} 道的示范要绕着说`);
});
test('节日：每个节日都有一个别的节日没有的说法，照着说 AI 一次就中', () => {
  const g = GROUPS.find(x => x.id === 'festival'), only = { 春节: 'read', 中秋节: 'sad', 端午节: 'sharp', 万圣节: 'hollow', 圣诞节: 'store', 生日: 'vanish' };
  assert.deepEqual(Object.keys(only), g.words);
  g.words.forEach(w => { assert.ok(BOOK[w].sure.includes(only[w])); const x = A.guess({ seed: 1, words: g.words, guesses: [], snapshots: [[{ no: 1, cls: 'time', attrs: [only[w]] }]] }); assert.deepEqual(x.tied, [w]); });
});

// —— 第 25 轮：再配一次、传得最离谱的一条、节日先用独有的说法 ——
const lay25 = (...rows) => [0, 1, 2].map(i => Array.from({ length: 4 }, (_, k) => (rows[i] || [])[k] || null));
/* 默契挑战走完一局；moves 逐题写 [先配的, 后配的]，没写的题放弃 */
const twins = (m, moves) => { for (let i = 0; i < M.size(m); i++) { if (moves[i]) for (const g of moves[i]) m = ok(send25(m, { type: 'publish', groups: g })); else m = ok(send25(m, { type: 'giveup' })); if (!M.over(m)) m = ok(M.next(m, i)); } return m; };
const send25 = (m, a) => { const v = M.view(m, 'guesser'); return M.act(m, { id: v.id, seq: v.seq, seat: M.seat(m), ...a }); };
test('再配一次：挑出想得不一样的词，最多三个，最不一样的在前；只配这几个，每步可存取，没有口令', () => {
  const g = (...a) => lay25(a), far = [g('person', 'red'), g('tool', 'cold')], near = [g('person', 'love'), g('person', 'love')], foe = [g('feel', 'love', 'hot'), g('feel', 'love', 'cold')];
  const m = twins(M.create({ id: 'x', mode: 'pair', seed: 5 }), [far, foe, near, far, far]), list = X25.again(m), word = i => m.games[i].target;
  assert.deepEqual(list, [{ word: word(1), before: 2 }, { word: word(0), before: 0 }, { word: word(3), before: 0 }]);
  assert.deepEqual(X25.again(twins(M.create({ id: 'x', mode: 'pair', seed: 5 }), [near, near, near, near, near, near])), [], '都合拍就没有');
  let r = M.create({ id: 'y', mode: 'pair', seed: 5, redo: list }); assert.equal(M.size(r), 3); assert.equal(S.code(r), null);
  const check = () => assert.deepEqual(S.unpack(clone(S.pack(r))).match, r);
  [near, far].forEach((pair, i) => { assert.equal(M.view(r, 'author').target, list[i].word); pair.forEach(x => { check(); r = ok(send25(r, { type: 'publish', groups: x })); }); check(); r = ok(M.next(r, i)); });
  r = ok(send25(r, { type: 'giveup' })); check(); assert.ok(M.over(r));
  assert.deepEqual(X25.closer(r), [{ ...list[0], now: 2 }, { ...list[1], now: 0 }, { ...list[2], now: null }]); assert.deepEqual(X25.again(r).map(x => x.word), [list[1].word], '还不一样的能接着再配');
});
test('再配一次：词不对、重样、太多、上次的数不对、别的玩法，都开不了局也读不回', () => {
  const [a, b, c, d] = M.pairPlan(5).map(q => ({ word: q.target, before: 1 })), bad = [[{ word: '没有这个词', before: 1 }], [a, a], [a, b, c, d], [{ ...a, before: 4 }], [{ word: a.word }], [null], 'x'];
  const saved = clone(S.pack(M.create({ id: 'y', mode: 'pair', seed: 5, redo: [a] }))); assert.ok(S.unpack(saved));
  bad.forEach(redo => { assert.throws(() => M.create({ id: 'y', mode: 'pair', seed: 5, redo })); assert.equal(S.unpack({ ...saved, redo }), null); });
  assert.throws(() => M.create({ id: 'y', mode: 'duo', seed: 5, redo: [a] })); assert.equal('redo' in S.pack(M.create({ id: 'y', mode: 'pair', seed: 5 })), false, '平常的存档不变');
});
test('传得最离谱的一条：变得多的在前，其次看头尾共有的字；传回原词、一字没变的不算，标成意思一样后重算', () => {
  const play = lists => { let m = M.create({ id: 'x', mode: 'relay', seed: 3, players: 4 }); lists.forEach((w, i) => { m = ok(send25(m, { type: 'write', word: w[0], topic: '不限' })); w.slice(1).forEach(x => { m = ok(send25(m, { type: 'publish', groups: lay25(['tool', 'red']) })); m = ok(send25(m, { type: 'guess', word: x })); }); if (!M.over(m)) m = ok(M.next(m, i)); }); return m; };
  const m = play([['火锅', '火炉', '火炉'], ['雨伞', '太阳', '太阳'], ['月亮', '灯泡', '月亮'], ['苹果', '苹果', '苹果']]), x = X25.wildest(m);
  assert.deepEqual([x.round, x.target, x.last, x.n, x.at, x.from, x.to], [1, '雨伞', '太阳', 1, 0, '雨伞', '太阳']);
  assert.equal(X25.wildest(ok(M.mark(m, 1, 0))).round, 0);
  assert.equal(X25.wildest(play([['火锅', '火锅', '火炉'], ['雨伞', '太阳', '帽子'], ['月亮', '灯泡', '月亮'], ['苹果', '苹果', '苹果']])).round, 1, '变两次的在前');
  const late = X25.wildest(play([['火锅', '火锅', '火炉'], ['苹果', '苹果', '苹果'], ['月亮', '月亮', '月亮'], ['风', '风', '风']])); assert.deepEqual([late.at, late.from], [1, '火锅']);
  assert.equal(X25.wildest(play([['风', '风', '风'], ['苹果', '苹果', '苹果'], ['月亮', '灯泡', '月亮'], ['雨', '雨', '雨']])), null);
});
test('节日：补线索时先用独有的说法，重玩才换别的；其余的词没有这一项', () => {
  const g = GROUPS.find(x => x.id === 'festival'); assert.deepEqual(Object.values(BOOK).filter(w => w.sign.length).map(w => w.name).sort(), [...g.words].sort());
  const second = (seed, take) => { const groups = A.author(J.view(J.create(1, g.words, '春节', seed, M.LEVELS.normal, true), 'author'), 'normal', take).groups; let st = J.create(1, g.words, '春节', seed, M.LEVELS.normal, true); const act = (seat, a) => { st = ok(J.act(st, { id: 1, seq: st.seq, seat, ...a })); }; act('author', { type: 'publish', groups }); act('guesser', { type: 'guess', word: '生日' }); return A.author(J.view(st, 'author'), 'normal', take).groups[0].includes('read'); };
  const seeds = [...Array(40).keys()]; assert.ok(seeds.every(s => second(s, 0))); assert.ok(seeds.some(s => !second(s, 1)));
});

// —— 第 26 轮：从档案里再配一次 ——
test('档案里再配：记得当时对上几个，再配的结果只记到这个搭档最近的一条；靠近了的不再列进来', () => {
  const P = require('../js/profile.js'), g = (...a) => lay25(a), near = [g('person', 'love'), g('person', 'love')], foe = [g('feel', 'love', 'hot'), g('feel', 'love', 'cold')];
  const m = twins(M.create({ id: 'x', mode: 'pair', seed: 5 }), [near, foe, near, near, near, near]), word = m.games[1].target, one = P.digest(m, '2026-12-31', '小林'), row = log => P.apart(log)[0];
  assert.deepEqual(P.tidy(clone([one])), [one]); assert.deepEqual([row([one]).word, row([one]).before, row([one]).later], [word, 2, null]); assert.deepEqual(P.again(P.apart([one])), [{ word, before: 2 }]);
  // 谜底组和相关事物用了同一个物类，也按两个算
  const twice = [lay25(['person', 'hot'], ['person']), lay25(['person', 'cold'], ['person'])]; assert.equal(row([P.digest(twins(M.create({ id: 'x', mode: 'pair', seed: 5 }), [twice]), '2026-12-31')]).before, 2);
  const log = [{ ...one, id: '1' }, { ...one, id: '2' }, { ...one, id: '3', mate: '阿明' }], set = (n, mate = '小林', from = log) => P.settle(from, [{ word, before: 2, now: n }], mate);
  assert.deepEqual(set(3).map(x => x.apart[0][3]), [undefined, 3, undefined]); assert.equal(log[1].apart[0].length, 3, '不改原来的'); assert.deepEqual(P.tidy(clone(set(3))), set(3));
  assert.equal(set(null), log, '放弃的不记'); assert.equal(set(3, '别人'), log); const done = set(3); assert.equal(set(3, '小林', done), done, '重复打开总成绩不再改');
  assert.deepEqual(P.again(P.apart(P.withMate(done, '小林'))), []); assert.deepEqual(P.again(P.apart(P.withMate(set(1), '小林'))), [{ word, before: 1 }], '更远了的还能再配，按最近一次算'); assert.deepEqual(P.again(P.apart(P.withMate(set(2), '小林'))), [{ word, before: 2 }]);
  for (const later of [-1, 4, 1.5, '2', null]) { assert.deepEqual(P.tidy([{ ...one, apart: one.apart[0], later }])[0].apart, one.apart); assert.deepEqual(P.tidy([{ ...one, apart: [[...one.apart[0], later]] }])[0].apart, []); } assert.deepEqual(P.tidy([{ ...one, apart: null, later: 2 }])[0].apart, []);
  assert.deepEqual(P.again([{ word: '词表里没有的词', before: 0, later: null }]), []); const many = M.pairPlan(5).map(q => ({ word: q.target, before: 0, later: null })); assert.equal(P.again(many).length, M.REDO); assert.ok(M.create({ id: 'y', mode: 'pair', seed: 1, redo: P.again(many) }));
});

// —— 第 27 轮：一局多留几个想得不一样的词、自由出题怎么改线索 ——
test('档案一局最多留三个想得不一样的词，和总成绩页能再配的一样；旧格式读进来换成新的，再配的结果不丢', () => {
  const P = require('../js/profile.js'), g = (...a) => lay25(a), far = [g('person', 'love'), g('tool', 'red')], foe = [g('feel', 'love', 'hot'), g('feel', 'love', 'cold')];
  const m = twins(M.create({ id: 'x', mode: 'pair', seed: 5 }), [far, foe, far, far, foe, far]), one = P.digest(m, '2026-12-31', '小林'), again = X25.again(m);
  assert.equal(one.apart.length, M.REDO); assert.deepEqual(one.apart.map(x => x[0]), again.map(x => x.word)); assert.deepEqual(P.tidy(clone([one])), [one]);
  assert.deepEqual(P.apart([one]).map(x => [x.word, x.before]), again.map(x => [x.word, x.before])); assert.deepEqual(P.again(P.apart([one])), again);
  const log = P.settle([one], again.map((x, i) => ({ ...x, now: i ? null : 3 })), '小林'); assert.deepEqual(log[0].apart.map(x => x[3]), [3, undefined, undefined]); assert.deepEqual(P.again(P.apart(log)), again.slice(1)); assert.deepEqual(P.tidy(clone(log)), log);
  const [w, a, b] = one.apart[0]; assert.deepEqual(P.tidy([{ ...one, apart: [w, a, b], later: 2 }])[0], { ...one, apart: [[w, a, b, 2]] }); assert.deepEqual(P.tidy([{ ...one, apart: [w, a, b] }])[0].apart, [[w, a, b]]);
  assert.equal(P.tidy([{ ...one, apart: [...one.apart, one.apart[0]] }])[0].apart.length, M.REDO);
});
test('怎么改线索：长的说法优先，按缺什么提，不写出谜底，最多三条、至少一条', () => {
  const N = require('../js/nudge.js'), { ORDER, ICONS: ICONS27 } = require('../js/icons.js'), I = require('../js/ideas.js'), s = (...g) => g.map(([no, cls, ...attrs]) => ({ no, cls, attrs })), v = (target, wrong, snap, more) => ({ target, guesses: [{ word: wrong, ok: false }], snapshots: [snap], cap: 8, ...more }), kinds = x => N.tips(x).map(t => t.kind);
  assert.ok(N.near('电影票').includes('watch') && !N.near('电影票').includes('electric')); assert.ok(N.near('充电宝').includes('electric')); assert.deepEqual(N.near('守株待兔'), []);
  assert.deepEqual(kinds(v('火锅', '烤肉', s([1, 'food', 'red']))), ['idea', 'sub']); assert.match(N.tips(v('火锅', '烤肉', s([1, 'food', 'red'])))[0].text, /「火热」/);
  assert.match(N.tips(v('火锅', '冰淇淋球', s([1, 'food', 'cold'])))[0].text, /「冰淇淋球」多半是第 1 组的「寒冷」/);
  assert.equal(N.tips(v('熊猫', '斑马', s([1, 'animal', 'bw'])))[0].kind, 'part', '两个词都收录了，按词库说');
  assert.deepEqual(kinds(v('守株待兔', '龟兔', s([1, 'person'], [2, 'plant']))).slice(0, 3), ['main', 'bare', 'rel']); assert.equal(kinds(v('守株待兔', '龟兔', s([1, 'person', 'quiet'], [2, 'plant', 'big']), { cap: 4 }))[0], 'full');
  assert.deepEqual(kinds({ ...v('守株待兔', '龟兔', [...s([1, 'person', 'quiet']), { no: 2, cls: 'plant', attrs: ['big'], rel: 'at' }]) }), ['turn']); assert.deepEqual(N.tips({ target: '火锅', guesses: [], snapshots: [], cap: 8 }), []);
  assert.ok(!N.tips(v('火锅', 'b', s([1, 'food']), { party: ['b', 'c'] })).some(t => t.text.includes('「b」')), '抢答记的是人'); assert.ok(N.tips(v('火锅', J.NOBODY, s([1, 'food']), { party: ['b'] })).length);
  const all = I.TOPICS.flatMap(t => t.words); all.forEach((t, i) => { const list = N.tips(v(t, all[(i + 7) % all.length], s([1, 'tool', 'red'], [2, 'place']))); assert.ok(list.length > 0 && list.length <= 3, t); assert.ok(list.every(x => !x.text.includes(`「${t}」`) || ORDER.some(id => ICONS27[id].name === t)), t); });
});

// —— 第 28 轮：提示能照着做、谜题卡片做好之前也能看 ——
test('一次放好几样算一步：放不下、重复、第 1 组写关系都整个不放，撤销一次全拿掉', () => {
  const E = require('../js/editor.js'), st = E.place(E.create(5), 'animal').state, r = E.fill(st, 1, { cls: 'plant', attrs: ['green'], rel: 'need' });
  assert.deepEqual(r.state.groups[1], ['plant', 'green', null, null, 'need']); assert.deepEqual(r.state.active, { g: 1, s: 2 }); assert.deepEqual(E.undo(r.state).state.groups, st.groups);
  for (const [s, g, x] of [[r.state, 2, { cls: 'food', attrs: ['hot'] }], [r.state, 1, { attrs: ['green'] }], [r.state, 1, { cls: 'food' }], [r.state, 1, { rel: 'at' }], [st, 0, { rel: 'at' }], [st, 1, {}], [st, 3, { cls: 'food' }], [st, 1, { cls: 'hot' }], [st, 1, { attrs: ['toString'] }], [st, 0, { attrs: ['red', 'hot', 'big', 'fast'] }]]) { const bad = E.fill(s, g, x); assert.ok(bad.error); assert.equal(bad.state, s); }
});
test('提示附的做法都能照做，不超过上限；一路照做下去总会做完；谜题卡片还空着也有提示', () => {
  const N = require('../js/nudge.js'), E = require('../js/editor.js'), I = require('../js/ideas.js'), { BOOK } = require('../js/words.js'), J = require('../js/judge.js'), s = (...g) => g.map(([no, cls, ...attrs]) => ({ no, cls, attrs }));
  const all = [...I.TOPICS.flatMap(t => t.words), ...Object.keys(BOOK), '守株待兔'], follow = (st, a) => (a.op === 'fill' ? E.fill(st, a.g, a) : a.op === 'drop' ? E.remove(st, a.g, a.s) : a.op === 'at' ? E.select(st, a.g, a.s) : { state: st });
  const kinds = new Set();
  all.forEach((target, i) => [[], s([1, 'tool', 'red'], [2, 'place']), s([1, 'food', 'red', 'hot', 'round'])].forEach((snap, k) => [3, 5, 8].forEach(cap => {
    const v = k ? { target, guesses: [{ word: all[(i + 7) % all.length], ok: false }], snapshots: [snap], cap } : { target, card: true, guesses: [], snapshots: [], cap };
    let st = k ? E.from([0, 1, 2].map(g => { const c = snap[g], r = [null, null, null, null]; if (c) [c.cls, ...c.attrs].forEach((id, x) => { r[x] = id; }); return r; }), cap) : E.create(cap);
    if (E.count(st) > cap) return;
    for (let n = 0; ; n++) {
      assert.ok(n < 20, `${target} 做不完`); const list = N.tips(v, st.groups); assert.ok(list.length > 0 && list.length <= 3);
      for (const a of list.flatMap(x => x.acts)) { const r = follow(st, a); assert.ok(!r.error, `${target} ${JSON.stringify(a)} ${r.error}`); assert.ok(E.count(r.state) <= cap); if (a.op === 'at') assert.equal(st.groups[a.g][a.s], null); if (a.op === 'rel') assert.ok(st.groups[a.g][0] && !st.groups[a.g][4]); kinds.add(a.op); }
      const a = list.flatMap(x => x.acts).find(x => x.op === 'fill' || x.op === 'drop'); if (!a) break; st = follow(st, a).state; if (st.groups[0][0]) assert.deepEqual(E.validate(st.groups).filter(x => !/缺物类/.test(x)), []);
    }
  })));
  assert.deepEqual([...kinds].sort(), ['at', 'drop', 'fill', 'rel']);
  const card = { target: '守株待兔', card: true, guesses: [], snapshots: [], cap: 8 }; assert.deepEqual(N.tips(card, E.create().groups).map(x => [x.kind, x.acts]), [['start', [{ op: 'at', g: 0, s: 0 }]]]); assert.deepEqual(N.tips({ ...card, card: false }, E.create().groups), [], '别的玩法第一版不提示');
  assert.deepEqual(N.tips({ ...card, target: '熊猫' }, E.create().groups)[0].acts, [{ op: 'fill', g: 0, cls: 'animal' }]);
  const cold = { target: '火锅', guesses: [{ word: '冰淇淋球', ok: false }], snapshots: [s([1, 'food', 'cold'])], cap: 8 }; assert.deepEqual(N.tips(cold)[0].acts, [{ op: 'drop', g: 0, s: 1 }]); assert.ok(!N.tips(cold, [['food', null, null, null], [null, null, null, null], [null, null, null, null]]).some(x => x.kind === 'from'), '草稿里已经拿掉的不再怪它');
});
test('猜错的复盘：整版更像谜底就说看漏了哪个图标，一样像才说两边都通；常用特点只看物类', () => {
  const N = require('../js/nudge.js'), A = require('../js/ai.js'), { BOOK, GROUPS } = require('../js/words.js'), { ICONS: IC } = require('../js/icons.js'), m = (word, target, words, groups) => ({ mode: 'duo', taught: {}, players: 2, names: [], games: [{ target, words, free: false, guesses: [{ word, ok: false }], versions: [groups] }] }), none = [null, null, null, null];
  const words = GROUPS.find(g => g.words.includes('帆船')) ? GROUPS.find(g => g.words.includes('帆船')).words : null; assert.ok(words, '题库里有帆船');
  let clear = 0, both = 0; GROUPS.forEach(g => g.words.forEach(t => BOOK[t].attrs.forEach(id => g.words.filter(w => w !== t).forEach(w => { const groups = [[BOOK[t].cls, id, null, null], none, none], x = M.mistakes(m(w, t, g.words, groups))[0], s = require('../js/editor.js').snapshot(groups), d = A.score(t, s).total - A.score(w, s).total; if (x.why) return assert.equal(x.clear, null); assert.equal(!!x.clear, d > 0, `${t} ${w} ${id}`); if (x.clear) clear++; else both++; })))); assert.ok(clear > 100 && both > 100);
  Object.keys(IC).filter(id => IC[id].kind === 'class').forEach(c => { const f = N.fit(c); assert.ok(f.length >= 5, c); assert.ok(f.every(id => IC[id].kind === 'attr')); assert.equal(new Set(f).size, f.length); });
});
