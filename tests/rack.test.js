// 进阶的相像候选词，逐题遍历。运行：node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { GROUPS, BOOK } = require('../js/words.js');
const E = require('../js/editor.js');
const J = require('../js/judge.js');
const A = require('../js/ai.js');
const M = require('../js/match.js');

const n = null, none = [n, n, n, n];
const act = (st, seat, type, extra) => { const r = J.act(st, { id: st.id, seq: st.seq, seat, type, ...extra }); assert.equal(r.error, undefined); return r.state; };
const pub = (st, groups) => act(st, 'author', 'publish', { groups });
const guess = (st, word) => act(st, 'guesser', 'guess', { word });

test('相像候选词：六词不重复、同物类、比原题组更像；任意抽法和错猜顺序，AI 三版守上限、终版唯一领先，每两词都分得开', () => {
  const pool = GROUPS.flatMap(g => g.words), caps = M.LEVELS.hard, seen = new Set(), bad = [], like = { old: [], now: [] };
  let games = 0;
  GROUPS.forEach(g => g.words.forEach(t => {
    const mean = ws => ws.filter(w => w !== t).reduce((s, w) => s + A.alike(t, w), 0) / 5;
    for (let seed = 0; seed < 40; seed++) {
      const words = A.rack(t, pool, seed), key = t + ':' + [...words].sort().join();
      assert.equal(new Set(words).size, 6); assert.ok(words.includes(t)); words.forEach(w => assert.equal(BOOK[w].cls, BOOK[t].cls));
      if (seen.has(key)) continue; // 次序不影响算分
      seen.add(key); like.old.push(mean(g.words)); like.now.push(mean(words));
      const others = words.filter(w => w !== t);
      others.forEach(r => [[t, r], [r, t]].forEach(([x, y]) => {
        const w = BOOK[x], lead = gs => { const s = E.snapshot(gs); return A.score(x, s).total - A.score(y, s).total; };
        const ways = [...w.attrs, ...w.also].filter(a => lead([[w.cls, a, n, n], none, none]) >= 2).length + w.links.filter(l => [...l.attrs, ...l.also].some(b => lead([[w.cls, n, n, n], [l.cls, b, n, n], none]) >= 2)).length;
        if (ways < 2) bad.push(`${x}≠${y}`); // 一个属性或一组相关事物算一种说法
      }));
      const made = new Map();
      others.forEach(p => others.filter(q => q !== p).forEach(q => {
        let st = J.create(1, words, t, seed, caps, true);
        [p, q, t].forEach((w, i) => {
          const key = [p, q].slice(0, i).join(), groups = made.get(key) || A.author(J.view(st, 'author'), 'hard').groups; made.set(key, groups); // 同一排候选、同样的错猜，AI 出的必然一样，不重算
          assert.ok(groups.flat().filter(Boolean).length <= caps[i], `${t} 第 ${i + 1} 版超出上限`);
          if (i === 2 && A.gap(t, groups, words.filter(x => x !== p && x !== q)) <= 0) bad.push(`${t} ${words} 错猜 ${p}、${q}`);
          st = guess(pub(st, groups), w);
        });
        games++;
      }));
    }
  }));
  assert.deepEqual([...new Set(bad)], []);
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length; assert.ok(avg(like.now) > avg(like.old) + 0.05, `${avg(like.old)} ${avg(like.now)}`);
  console.log(`候选相像度 ${avg(like.old).toFixed(2)} → ${avg(like.now).toFixed(2)}，${seen.size} 种候选，${games} 局`);
});
