// 运行：node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { GROUPS, SAMPLES } = require('../js/words.js');
const E = require('../js/editor.js');
const J = require('../js/judge.js');

const n = null, none = [n, n, n, n], W = GROUPS[0].words;
const V = [
  [['animal', 'bw', n, n], none, none],
  [['animal', 'bw', n, n], ['plant', n, n, n], none],
  [['animal', 'bw', n, n], ['plant', 'slim', n, n], none]
];
const fresh = () => J.create(1, W, '熊猫');
const send = (st, seat, type, extra) => J.act(st, { id: st.id, seq: st.seq, seat, type, ...extra });
const ok = r => { assert.equal(r.error, undefined); return r.state; };
const bad = (r, st, re) => { assert.match(r.error, re); assert.equal(r.state, st); };
const pub = (st, groups) => ok(send(st, 'author', 'publish', { groups }));
const guess = (st, word) => ok(send(st, 'guesser', 'guess', { word }));
const play = words => words.reduce((st, w, i) => guess(pub(st, V[i]), w), fresh());

test('计分来源：第 1、2、3 次猜中得 3、2、1 分，三错得 0 分', () => {
  const wrong = ['斑马', '企鹅', '蜗牛'];
  [3, 2, 1].forEach((points, i) => {
    const v = J.view(play([...wrong.slice(0, i), '熊猫']), 'guesser');
    assert.equal(v.phase, 'done');
    assert.deepEqual(v.result, { points, reason: 'hit', attempt: i + 1 });
    assert.equal(v.guesses.length, i + 1);
    assert.deepEqual(J.settle(v.guesses, null), v.result, '可由猜测记录复算');
  });
  assert.deepEqual(J.view(play(wrong), 'guesser').result, { points: 0, reason: 'miss' });
});

test('放弃得 0 分，编辑和猜测两个阶段都可以', () => {
  const a = pub(fresh(), V[0]);
  assert.deepEqual(J.view(ok(send(a, 'guesser', 'giveup')), 'guesser').result, { points: 0, reason: 'giveup', by: 'guesser' });
  assert.deepEqual(J.view(ok(send(guess(a, '斑马'), 'author', 'giveup')), 'guesser').result, { points: 0, reason: 'giveup', by: 'author' });
  bad(send(a, 'author', 'giveup'), a, /不能改/);
});

test('发布后锁定；轮次外的席位、重复词、未知词、未知动作都无效', () => {
  let st = fresh();
  bad(send(st, 'guesser', 'guess', { word: '熊猫' }), st, /没轮到/);
  bad(send(st, 'author', 'guess', { word: '熊猫' }), st, /不能这样做/);
  st = pub(st, V[0]);
  bad(send(st, 'author', 'publish', { groups: V[1] }), st, /不能改/);
  bad(send(st, 'guesser', 'publish', { groups: V[1] }), st, /不能这样做/);
  bad(send(st, 'guesser', 'guess', { word: '老虎' }), st, /没有这个词/);
  st = pub(guess(st, '斑马'), V[1]);
  bad(send(st, 'guesser', 'guess', { word: '斑马' }), st, /已排除/);
  assert.equal(J.view(st, 'guesser').left, 2, '无效猜测不扣次数');
});

test('过期动作、别局动作和结算后的动作只算一次', () => {
  const a = pub(fresh(), V[0]);
  const click = { id: 1, seq: a.seq, seat: 'guesser', type: 'guess', word: '熊猫' };
  const done = ok(J.act(a, click));
  bad(J.act(done, click), done, /处理过/);
  bad(send(done, 'guesser', 'guess', { word: '斑马' }), done, /已经结算/);
  bad(send(done, 'author', 'giveup'), done, /已经结算/);
  bad(J.act(a, { ...click, id: 2 }), a, /处理过/);
  assert.equal(J.view(done, 'guesser').result.points, 3);
});

test('再发布必须有实质改动', () => {
  const base = [['animal', 'bw', 'soft', n], ['plant', 'slim', n, n], ['place', 'cold', n, n]];
  const st = guess(pub(fresh(), base), '斑马');
  const same = [
    base,
    [['animal', 'soft', n, 'bw'], base[1], base[2]],
    [base[0], base[2], base[1]]
  ];
  same.forEach(groups => bad(send(st, 'author', 'publish', { groups }), st, /只换顺序不算/));
  const diff = [
    [['animal', 'bw', n, n], base[1], base[2]],
    [base[0], base[1], none],
    [base[0], ['plant', 'cold', n, n], ['place', 'slim', n, n]], // 属性换了归属
    [base[1], base[0], base[2]] // 主组换了
  ];
  diff.forEach(groups => assert.equal(pub(st, groups).versions.length, 2));
  bad(send(st, 'author', 'publish', { groups: [none, base[1], none] }), st, /主组/);
  bad(send(st, 'author', 'publish', { groups: 'x' }), st, /格式/);
  bad(send(st, 'author', 'publish', {}), st, /格式/);
});

test('快照不受之后的编辑影响，局面不可改写', () => {
  const draft = V[0].map(r => [...r]);
  const st = pub(fresh(), draft);
  draft[0][1] = 'red';
  assert.deepEqual(J.view(st, 'guesser').snapshots, [[{ no: 1, cls: 'animal', attrs: ['bw'] }]]);
  assert.ok(Object.isFrozen(st.versions[0][0]));
  const again = E.from(J.view(st, 'author').lastGroups);
  assert.equal(E.undo(again).error, '没有可撤销的操作');
});

test('猜者副本不含谜底：换掉谜底后逐字相同', () => {
  const run = t => guess(pub(J.create(1, W, t), V[0]), '斑马');
  const a = run('熊猫'), b = run('企鹅');
  assert.deepEqual(J.view(a, 'guesser'), J.view(b, 'guesser'));
  assert.equal('target' in J.view(a, 'guesser'), false);
  assert.equal('lastGroups' in J.view(a, 'guesser'), false);
  assert.equal(J.view(a, 'author').target, '熊猫');
});

test('预审题：三版都合法，每版只多一个属性或一整组，能走完三猜', () => {
  const guessable = SAMPLES.filter(s => s.clues);
  assert.ok(guessable.length >= 4);
  guessable.forEach(({ group, word, clues }) => {
    const { words } = GROUPS[group], target = words[word], wrong = words.filter(w => w !== target);
    assert.equal(clues.length, 3);
    let st = J.create(9, words, target);
    clues.forEach((c, i) => {
      st = pub(st, c);
      if (i) {
        const old = clues[i - 1], added = [];
        c.forEach((row, g) => row.forEach((id, s) => {
          if (old[g][s]) assert.equal(id, old[g][s], '只增不减'); else if (id) added.push([g, s]);
        }));
        assert.ok(added.length === 1 || (new Set(added.map(x => x[0])).size === 1 && added[0][1] === 0), target);
      }
      st = guess(st, i < 2 ? wrong[i] : target);
    });
    assert.equal(J.view(st, 'guesser').result.points, 1);
  });
});
