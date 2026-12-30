// 运行：node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { ICONS, CATS } = require('../js/icons.js');
const { GROUPS } = require('../js/words.js');
const E = require('../js/editor.js');

const ok = r => { assert.equal(r.error, undefined); return r.state; };
const put = (st, g, s, id) => ok(E.place(ok(E.select(st, g, s)), id));
const bad = (r, st, re) => { assert.match(r.error, re); assert.equal(r.state, st); };

test('放置后自动前进，点已放图标原位移除', () => {
  let st = ok(E.place(E.create(), 'animal'));
  assert.deepEqual(st.active, { g: 0, s: 1 });
  st = ok(E.place(st, 'bw'));
  st = ok(E.place(st, 'soft'));
  st = ok(E.remove(st, 0, 1));
  assert.deepEqual(st.groups[0], ['animal', null, 'soft', null]);
  assert.deepEqual(st.active, { g: 0, s: 1 });
  bad(E.remove(st, 0, 1), st, /空/);
});

test('非法放置不改变状态', () => {
  let st = E.create();
  bad(E.place(st, 'bw'), st, /物类/);
  bad(E.place(st, 'toString'), st, /没有这个图标/);
  bad(E.select(st, 3, 0), st, /没有这个格子/);
  st = ok(E.place(st, 'animal'));
  bad(E.place(st, 'plant'), st, /属性/);
  st = ok(E.place(st, 'bw'));
  bad(E.place(st, 'bw'), st, /已有/);
  st = put(st, 1, 1, 'bw'); // 不同组可用同一属性
  st = put(st, 0, 2, 'soft'); st = put(st, 0, 3, 'big');
  assert.equal(st.active, null);
  bad(E.place(st, 'red'), st, /先点/);
  st = ok(E.select(st, 0, 0));
  bad(E.place(st, 'food'), st, /已有图标/);
});

test('总数上限为八', () => {
  let st = E.create();
  [[0, 0, 'animal'], [0, 1, 'bw'], [0, 2, 'soft'], [0, 3, 'big'], [1, 0, 'plant'], [1, 1, 'slim'], [1, 2, 'green'], [1, 3, 'hard']]
    .forEach(a => { st = put(st, ...a); });
  assert.equal(E.count(st), 8);
  st = ok(E.select(st, 2, 0));
  bad(E.place(st, 'place'), st, /最多/);
  assert.deepEqual(E.validate(st.groups), []);
});

test('撤销逐步回到空白，重做还原，新操作清掉重做', () => {
  const seen = [E.create()];
  let st = seen[0];
  st = ok(E.place(st, 'animal')); seen.push(st);
  st = ok(E.place(st, 'bw')); seen.push(st);
  st = ok(E.remove(st, 0, 1)); seen.push(st);
  st = ok(E.clear(st)); seen.push(st);
  for (let i = seen.length - 2; i >= 0; i--) { st = ok(E.undo(st)); assert.deepEqual(st.groups, seen[i].groups); }
  bad(E.undo(st), st, /没有可撤销/);
  for (let i = 1; i < seen.length; i++) { st = ok(E.redo(st)); assert.deepEqual(st.groups, seen[i].groups); }
  bad(E.redo(st), st, /没有可重做/);
  st = ok(E.place(ok(E.undo(st)), 'red'));
  assert.equal(st.future.length, 0);
  // 只选格子不产生历史
  assert.equal(ok(E.select(st, 2, 0)).past.length, st.past.length);
});

test('检查：缺主类、孤立副属性、重复、超量', () => {
  const n = null;
  assert.match(E.validate(E.create().groups)[0], /谜底本身/);
  assert.match(E.validate([['animal', n, n, n], [n, 'slim', n, n], [n, n, n, n]]).join(), /第 2 组.*缺物类/);
  assert.match(E.validate([['animal', 'bw', 'bw', n], [n, n, n, n], [n, n, n, n]]).join(), /重复/);
  assert.match(E.validate([['bw', n, n, n], [n, n, n, n], [n, n, n, n]]).join(), /放错/);
  assert.match(E.validate(Array(3).fill(['animal', 'bw', 'soft', n])).join(), /超过 8/);
  assert.deepEqual(E.validate([['animal', n, n, n], [n, n, n, n], ['plant', n, n, n]]), []);
});

test('快照只含图标编号，跳过空组', () => {
  const n = null;
  assert.deepEqual(E.snapshot([['animal', n, 'bw', n], [n, n, n, n], ['plant', 'slim', n, n]]),
    [{ no: 1, cls: 'animal', attrs: ['bw'] }, { no: 3, cls: 'plant', attrs: ['slim'] }]);
});

test('内容：图标字段完整且画面不重复，词义不含题库词', () => {
  const list = Object.values(ICONS), words = GROUPS.flatMap(g => g.words);
  assert.equal(new Set(list.map(i => i.art)).size, list.length);
  assert.equal(new Set(list.map(i => i.name)).size, list.length);
  list.forEach(i => {
    assert.ok(CATS.some(c => c.id === i.cat) && i.mean.length >= 2, i.id);
    words.forEach(w => assert.ok(!(i.name + i.mean.join()).includes(w), `${i.id} 泄露 ${w}`));
  });
  GROUPS.forEach(g => assert.equal(new Set(g.words).size, 6));
});

test('下一步提示：随线索进展变化', () => {
  const n = null, none = [n, n, n, n], say = (g, max) => E.advice({ groups: g, max: max || 8 });
  assert.match(say([none, none, none]), /第 1 组选一个物类/);
  assert.match(say([['animal', n, n, n], none, none]), /什么样/);
  assert.match(say([['animal', 'bw', n, n], [n, 'slim', n, n], none]), /第 2 组.*补一个物类/);
  assert.match(say([['animal', 'bw', n, n], none, none]), /可以发布了.*第 2 组/);
  assert.match(say([['animal', 'bw', n, n], ['plant', n, n, n], none]), /也加个属性/);
  assert.match(say([['animal', 'bw', 'red', n], none, none], 3), /放满/);
  assert.equal(say([['animal', 'bw', n, n], ['plant', 'slim', n, n], none]), '可以发布了');
});

test('两版差异：分清新增和去掉；副组只对调不算改动', () => {
  const E = require('../js/editor.js'), n = null, none = [n, n, n, n], d = (a, b) => E.diff(E.snapshot(a), E.snapshot(b));
  const A = [['animal', 'bw', n, n], ['plant', 'slim', n, n, 'need'], ['place', 'cold', n, n]];
  assert.deepEqual(d(A, A), { added: [], removed: [] });
  assert.deepEqual(d(A, [A[0], A[2], A[1]]), { added: [], removed: [] });
  assert.deepEqual(d(A, [['animal', 'slow', n, n], ['plant', 'slim', n, n, 'at'], none]), { added: [{ no: 1, id: 'slow' }, { no: 2, id: 'at' }], removed: [{ no: 1, id: 'bw' }, { no: 2, id: 'need' }, { no: 3, id: 'place' }, { no: 3, id: 'cold' }] });
  assert.deepEqual(d(A, [A[0], ['place', 'cold', 'big', n], A[1]]), { added: [{ no: 2, id: 'big' }], removed: [] });
});
