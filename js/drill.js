/* 误会练习：把档案里惹过误会的图标变成小题。上次用这个图标说谜底，被猜成了另一个词；从四个里挑一个分得开的。
   纯函数，对错按 AI 的计分算，界面在 ui-drill.js。
   done 是练会的记录，每条写作「谜底/猜成/图标/物类/局号」，局号是惹出这个误会的那局；以后又犯，局号不同，就重新算没练会。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS } = T.icons || require('./icons.js');
  const { BOOK } = T.words || require('./words.js');
  const A = T.ai || require('./ai.js');
  const SIZE = 5, CHOICES = 4, CLEAR = 2; // CLEAR：谜底要多得这么多分才算分得开，只多 1 分的两边都沾边，不拿来考
  const keyOf = c => [c.target, c.wrong, c.id, c.cls].join('/');
  const shuffle = (list, random) => list.map(x => [random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

  /* 档案里的误会，最近的在前，同样的只留最近一次；skip 判断哪些不用练，例如已经教过 AI 的 */
  function collect(log, skip = () => false) {
    const all = [...log].reverse().flatMap(x => (x.traps || []).map(([target, wrong, id, cls]) => ({ target, wrong, id, cls, at: x.id })));
    return all.filter((c, i) => !skip(c) && all.findIndex(y => keyOf(y) === keyOf(c)) === i);
  }
  const mark = c => `${keyOf(c)}/${c.at}`, isDone = (done, c) => done.includes(mark(c));
  /* 读存档：只留档案里还有的，免得越攒越多 */
  function tidy(done, log) {
    const all = new Set(log.flatMap(x => (x.traps || []).map(t => [...t, x.id].join('/'))));
    return Array.isArray(done) ? [...new Set(done)].filter(k => all.has(k)) : [];
  }

  /* 只加这一个图标时，两个词各多得几分。属性加在谜底那组，物类另起一组 */
  function weigh(c, id, taught) {
    const main = attrs => ({ no: 1, cls: BOOK[c.target].cls, attrs }), clue = ICONS[id].kind === 'attr' ? [main([id])] : [main([]), { no: 2, cls: id, attrs: [] }];
    const [mine, other] = [c.target, c.wrong].map(w => A.score(w, clue, taught).total - A.score(w, [main([])], taught).total);
    return { id, mine, other, kind: mine - other >= CLEAR ? 'right' : mine > other ? 'close' : mine < other ? 'worse' : mine > 0 ? 'both' : 'none' };
  }
  /* 说法有多顺：常用属性和相关事物 0，词库原有的 1，后来补认、多半要绕一下的 2 */
  const plain = (w, id) => (w.attrs.includes(id) || ICONS[id].kind === 'class' ? 0 : w.loose.includes(id) ? 2 : 1);
  /* 一道题：四个图标同属物类或同属属性，只有一个分得开。正确的那个挑最顺口的，属性要绕着说时改考相关事物。干扰项先用两个词都说得通的和更像另一个词的，凑不够再用都对不上的。出不成题返回 null */
  function question(c, taught, random) {
    const w = BOOK[c.target], make = kind => {
      const good = kind === 'attr' ? [...w.attrs, ...w.also] : w.links.map(l => l.cls);
      const all = shuffle(Object.keys(ICONS).filter(id => ICONS[id].kind === kind && id !== c.id && id !== c.cls), random).map(id => weigh(c, id, taught));
      const right = all.filter(x => x.kind === 'right' && good.includes(x.id)).sort((a, b) => plain(w, a.id) - plain(w, b.id))[0], tempting = all.filter(x => x.kind === 'both' || x.kind === 'worse');
      const wrong = [...tempting.slice(0, CHOICES - 1), ...all.filter(x => x.kind === 'none')].slice(0, CHOICES - 1);
      return right && wrong.length === CHOICES - 1 ? { ...c, kind, right: right.id, loose: plain(w, right.id) > 1, options: shuffle([right, ...wrong], random) } : null;
    };
    const kinds = shuffle(['attr', 'class'], random);
    const made = kinds.map(make).filter(Boolean);
    return made.find(q => !q.loose) || made[0] || null;
  }
  /* 没练会的先出，一轮最多五题 */
  function create(cases, done, taught, random) {
    const order = [...cases.filter(c => !isDone(done, c)), ...cases.filter(c => isDone(done, c))], list = [];
    for (const c of order) { const q = list.length < SIZE && question(c, taught, random); if (q) list.push(q); }
    return { list, at: 0, picks: [] };
  }
  const over = s => s.at >= s.list.length;
  const now = s => s.list[s.at] || null;
  const picked = s => (s.picks.length > s.at ? s.picks[s.at] : null);
  /* 每题只算第一次点的 */
  const pick = (s, id) => (over(s) || picked(s) || !now(s).options.some(x => x.id === id) ? s : { ...s, picks: [...s.picks, id] });
  const next = s => (picked(s) ? { ...s, at: s.at + 1 } : s);
  /* 答对记为练会，答错就撤掉，返回新记录 */
  function note(done, q, id) {
    const rest = done.filter(k => k !== mark(q));
    return id === q.right ? [...rest, mark(q)] : rest;
  }
  const missed = s => s.list.filter((q, i) => s.picks[i] && s.picks[i] !== q.right);

  const api = { SIZE, collect, isDone, tidy, weigh, question, create, over, now, picked, pick, next, note, missed };
  root.TY = Object.assign(root.TY || {}, { drill: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
