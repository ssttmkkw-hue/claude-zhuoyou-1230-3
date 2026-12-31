/* 裁判：唯一持有谜底的完整局面，纯状态函数。
   界面和机器只能拿 view(局面, 席位)；动作须带局号与动作序号，过期或重复的动作不生效。
   阶段：edit（出题者编辑）→ guess（猜者猜）→ 猜错回 edit，或 done。
   自由出题没有候选词：先 write（出题者写谜底）；猜的字面不同时进 judge，由出题者判对错。
   聚会模式也是自由出题，但猜的人口头抢答：出题者点最先喊对的人，没人猜中就补线索。
   默契挑战两人都知道词：edit（先配图的人）→ echo（后配图的人）→ done，按相同图标计分。
   最少图标（few）：猜的一方没把握时可以不猜，猜测记录里的 word 记作 NOBODY，照样用掉一次机会。
   谜题卡片（card）：一个人写谜底、配图标，发布即完成，做成链接发给朋友猜，见 riddle.js。
   接力翻译：write（起头的人写词）→ edit（配图）→ tell（只看图标写词）→ edit → tell … → done。每一棒只看得到上一棒交来的东西。 */
(function (root) {
  'use strict';
  const E = root.TY && root.TY.editor ? root.TY.editor : require('./editor.js');
  const I = root.TY && root.TY.ideas ? root.TY.ideas : require('./ideas.js');
  const POINTS = [3, 2, 1], MAX_GUESSES = POINTS.length;
  const ACTOR = { write: 'author', edit: 'author', guess: 'guesser', judge: 'author', echo: 'guesser', tell: 'guesser' };

  const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const copy = o => JSON.parse(JSON.stringify(o));
  const fail = (state, error) => ({ state, error });

  /* seed 是公开的抽签种子，与谜底无关。caps 是三版线索各自的图标上限 */
  const FREE = POINTS.map(() => E.MAX_ICONS);
  function create(id, words, target, seed = 0, caps = FREE, rel = false, few = false) {
    if (words.length !== 6 || new Set(words).size !== 6 || !words.includes(target)) throw new Error('题目数据有误');
    return freeze({ id, seed: seed >>> 0, caps: [...caps], seq: 0, phase: 'edit', words: [...words], target, versions: [], guesses: [], gaveUp: null, ...(rel ? { rel } : {}), ...(few ? { few } : {}) });
  }

  // —— 自由出题 ——
  const MAX_WORD = 10;
  const compose = (id, seed = 0, caps = FREE) =>
    freeze({ id, free: true, rel: true, topic: I.ANY, seed: seed >>> 0, caps: [...caps], seq: 0, phase: 'write', words: [], target: null, versions: [], guesses: [], gaveUp: null });
  /* 聚会模式：guessers 是除出题者外的各人代号。猜测记录里的 word 是猜中者的代号，NOBODY 表示没人猜中 */
  const NOBODY = 'none';
  const party = (id, guessers, seed = 0, caps = FREE) => freeze({ ...compose(id, seed, caps), party: [...guessers] });
  const card = (id, seed = 0) => freeze({ ...compose(id, seed, [E.MAX_ICONS]), card: true });
  const tidyWord = x => (typeof x === 'string' ? x.normalize('NFKC').replace(/\s+/g, ' ').trim() : '');
  /* 比对时不管空格、标点和大小写 */
  const letters = x => tidyWord(x).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const wordError = x => (!letters(x) ? '先写一个词' : [...tidyWord(x)].length > MAX_WORD ? `最多 ${MAX_WORD} 个字` : '');

  // —— 默契挑战：同一个词，两人各配一次图 ——
  const TWIN_CAP = 3;
  const twin = (id, target, topic, seed = 0) =>
    freeze({ id, pair: true, topic, seed: seed >>> 0, caps: [TWIN_CAP, TWIN_CAP], seq: 0, phase: 'edit', words: [], target, versions: [], guesses: [], gaveUp: null });
  /* 两份快照里相同的图标，每个记作「组号:图标」。第 1 组对第 1 组；相关事物不分先后，物类相同才接着比属性 */
  function overlap(a, b) {
    const main = s => s.find(c => c.no === 1), subs = s => s.filter(c => c.no > 1), none = { a: [], b: [] };
    const both = (x, y) => { const ids = [...(x.cls === y.cls ? [x.cls] : []), ...x.attrs.filter(id => y.attrs.includes(id))]; return { a: ids.map(id => `${x.no}:${id}`), b: ids.map(id => `${y.no}:${id}`) }; };
    const join = (p, q) => ({ a: [...p.a, ...q.a], b: [...p.b, ...q.b] });
    const pair = (xs, ys) => {
      if (!xs.length) return none;
      let best = pair(xs.slice(1), ys);
      ys.forEach((y, i) => {
        if (y.cls !== xs[0].cls) return;
        const now = join(both(xs[0], y), pair(xs.slice(1), ys.filter((_, j) => j !== i)));
        if (now.a.length > best.a.length) best = now;
      });
      return best;
    };
    return join(both(main(a), main(b)), pair(subs(a), subs(b)));
  }

  // —— 接力翻译：配图和看图写词轮流来。order 是各棒的座位，总是双数棒，最后一棒写词 ——
  const RELAY_CAP = 5;
  const relay = (id, order, seed = 0) =>
    freeze({ id, relay: [...order], rel: true, topic: I.ANY, seed: seed >>> 0, caps: [RELAY_CAP], seq: 0, phase: 'write', words: [], target: null, versions: [], guesses: [], gaveUp: null });
  const stepOf = st => st.versions.length + st.guesses.length; // 现在是第几棒，从 0 起
  /* 这一棒手里的词：起头的是原词，其余是上一棒写的 */
  const heldWord = st => (st.guesses.length ? st.guesses[st.guesses.length - 1].word : st.target);
  const chain = st => [st.target, ...st.guesses.map(g => g.word)]; // 一路传下来的词
  /* 给每个词编意思的号：字面相同的同号，大家认定「意思一样」的相邻两词（same 记后一个的下标）也同号 */
  function senses(st) {
    const words = chain(st).map(x => letters(x || '')), ids = words.map(w => words.indexOf(w));
    (st.same || []).forEach(i => { const [a, b] = [ids[i], ids[i + 1]]; ids.forEach((x, k) => { if (x === b) ids[k] = a; }); });
    return ids;
  }
  /* 哪几次写词变了样：下标对应 guesses，和它前面那个词比，意思不同就算 */
  const drift = st => { const ids = senses(st); return st.guesses.map((g, i) => i).filter(i => ids[i] !== ids[i + 1]); };
  /* 揭晓后，大家认定第 i 次写的词和前一个词意思一样，再点一次取消。字面本来就相同的不用标 */
  function mark(st, i) {
    if (!st.relay || st.phase !== 'done') return fail(st, '揭晓后才能标');
    const words = chain(st), on = st.same || [];
    if (!Number.isInteger(i) || i < 0 || i >= st.guesses.length || letters(words[i]) === letters(words[i + 1])) return fail(st, '这一棒不用标');
    const { same, ...rest } = st, list = on.includes(i) ? on.filter(x => x !== i) : [...on, i].sort((x, y) => x - y);
    return { state: freeze(list.length ? { ...rest, same: list } : rest) }; // 已经揭晓，不算一步，动作序号不变
  }

  /* 分数只由猜测记录推出，不单独累加，因此不会重复结算 */
  function settle(guesses, gaveUp) {
    const hit = guesses.findIndex(x => x.ok);
    if (hit >= 0) return { points: POINTS[hit], reason: 'hit', attempt: hit + 1 };
    if (guesses.some(x => x.ok === null)) return null; // 还等出题者判定
    if (gaveUp) return { points: 0, reason: 'giveup', by: gaveUp };
    if (guesses.length >= MAX_GUESSES) return { points: 0, reason: 'miss' };
    return null;
  }

  /* 任何一种题的结算，还没结束时为 null */
  function result(st) {
    const r = outcome(st);
    return r && st.late ? { ...r, late: true } : r; // 限时出题没来得及
  }
  function outcome(st) {
    if (st.card) return st.gaveUp ? { points: 0, reason: 'giveup', by: st.gaveUp } : st.phase === 'done' ? { points: 0, reason: 'card' } : null;
    if (st.relay) { // 不比分，原样传到的记 1，用来数一局里传到了几条
      if (st.gaveUp) return { points: 0, reason: 'giveup', by: st.gaveUp, drift: drift(st) };
      if (st.phase !== 'done') return null;
      const ids = senses(st);
      return { points: +(ids[0] === ids[ids.length - 1]), reason: 'relay', drift: drift(st) };
    }
    if (!st.pair) return settle(st.guesses, st.gaveUp);
    if (st.gaveUp) return { points: 0, reason: 'giveup', by: st.gaveUp };
    if (st.versions.length < 2) return null;
    const same = overlap(...st.versions.map(E.snapshot));
    return { points: same.a.length, reason: 'pair', same };
  }

  /* 局面标了 rel 才能写关系（默契挑战没有）：每组可多带一格 */
  const wellFormed = (g, rel) => Array.isArray(g) && g.length === E.GROUPS && g.every(r => Array.isArray(r) && (r.length === E.SLOTS || (rel && r.length === E.SLOTS + 1)));
  const wide = groups => groups.flat().filter(Boolean).length;
  /* 此刻不能发布的原因；空数组表示可以 */
  function publishErrors(groups, lastGroups, cap = E.MAX_ICONS, rel = false) {
    if (!wellFormed(groups, rel)) return ['线索格式有误'];
    const errors = E.validate(groups);
    if (wide(groups) > cap && cap < E.MAX_ICONS) errors.push(`这一版最多 ${cap} 个图标，现在有 ${wide(groups)} 个`);
    if (!errors.length && lastGroups && !E.changed(lastGroups, groups)) errors.push('线索和上一版相同。至少改动一组的内容，只换顺序不算');
    return errors;
  }

  /* 限时到了还没发布：去掉缺物类的相关事物后若能发布，就用这一版；不能则返回 null */
  function salvage(groups, lastGroups, cap, rel) {
    const kept = groups.map((g, i) => (i && !g[0] ? Array(E.SLOTS).fill(null) : g));
    return publishErrors(kept, lastGroups, cap, rel).length ? null : kept;
  }

  function act(st, a) {
    if (a.id !== st.id || a.seq !== st.seq) return fail(st, '这一步已经处理过了');
    if (st.phase === 'done') return fail(st, '本题已经结算');
    if (a.seat !== ACTOR[st.phase]) return fail(st, st.phase === 'guess' ? '线索已发布，猜完前不能改' : st.phase === 'judge' ? '等出题者判定' : '还没轮到猜者');
    const next = Object.assign({}, st, { seq: st.seq + 1 });

    if (a.type === 'giveup' && st.phase !== 'judge') {
      Object.assign(next, { phase: 'done', gaveUp: a.seat }, a.late === true && st.phase !== 'guess' ? { late: true } : {});
    } else if (a.type === 'write' && (st.free || st.relay) && !st.versions.length) {
      const error = wordError(a.word) || (I.isTopic(a.topic) ? '' : '没有这个范围');
      if (error) return fail(st, error);
      Object.assign(next, { phase: 'edit', target: tidyWord(a.word), topic: a.topic });
    } else if (a.type === 'publish' && st.relay && st.phase === 'edit') {
      const errors = publishErrors(a.groups, null, RELAY_CAP, true);
      if (errors.length) return fail(st, errors[0]);
      Object.assign(next, { phase: 'tell', versions: [...st.versions, copy(a.groups)] });
    } else if (a.type === 'guess' && st.phase === 'tell') {
      const error = wordError(a.word);
      if (error) return fail(st, error);
      next.guesses = [...st.guesses, { word: tidyWord(a.word) }];
      next.phase = stepOf(next) < st.relay.length ? 'edit' : 'done';
    } else if (a.type === 'judge' && st.phase === 'judge' && typeof a.ok === 'boolean') {
      next.guesses = st.guesses.map(x => (x.ok === null ? { word: x.word, ok: a.ok } : x));
      next.phase = settle(next.guesses, null) ? 'done' : 'edit';
    } else if (a.type === 'guess' && st.phase === 'guess' && st.party) {
      if (a.word !== NOBODY && !st.party.includes(a.word)) return fail(st, '没有这个人');
      next.guesses = [...st.guesses, { word: a.word, ok: a.word !== NOBODY }];
      next.phase = settle(next.guesses, null) ? 'done' : 'edit';
    } else if (a.type === 'guess' && st.phase === 'guess' && st.free) {
      const error = wordError(a.word), word = tidyWord(a.word);
      if (error) return fail(st, error);
      if (st.guesses.some(x => letters(x.word) === letters(word))) return fail(st, `「${word}」猜过了，换一个`);
      const ok = letters(word) === letters(st.target) || null; // 字面不同不等于猜错，交给出题者
      Object.assign(next, { guesses: [...st.guesses, { word, ok }], phase: ok ? 'done' : 'judge' });
    } else if (a.type === 'publish' && st.pair) {
      const errors = publishErrors(a.groups, null, TWIN_CAP); // 和对方一模一样正是目标，不拦
      if (errors.length) return fail(st, errors[0]);
      Object.assign(next, { phase: st.phase === 'edit' ? 'echo' : 'done', versions: [...st.versions, copy(a.groups)] });
    } else if (a.type === 'publish' && st.phase === 'edit') {
      const last = st.versions[st.versions.length - 1];
      const errors = publishErrors(a.groups, last, st.caps[st.versions.length], !!st.rel);
      if (errors.length) return fail(st, errors[0]);
      Object.assign(next, { phase: st.card ? 'done' : 'guess', versions: [...st.versions, copy(a.groups)] });
    } else if (a.type === 'guess' && st.phase === 'guess') {
      const skip = !!st.few && a.word === NOBODY; // 没把握，不猜
      if (!skip && !st.words.includes(a.word)) return fail(st, '候选词里没有这个词');
      if (!skip && st.guesses.some(x => x.word === a.word)) return fail(st, `「${a.word}」已排除，换一个`);
      next.guesses = [...st.guesses, { word: a.word, ok: a.word === st.target }];
      next.phase = settle(next.guesses, null) ? 'done' : 'edit';
    } else return fail(st, '现在不能这样做');
    return { state: freeze(next) };
  }

  /* 按席位生成副本。谜底只给出题者，结算后公开。 */
  function view(st, seat) {
    const done = st.phase === 'done';
    const v = {
      id: st.id, seed: st.seed, seq: st.seq, phase: st.phase, words: st.words, guesses: st.guesses,
      snapshots: st.versions.map(E.snapshot),
      left: MAX_GUESSES - st.guesses.length,
      cap: st.caps[Math.min(st.versions.length, st.caps.length - 1)],
      worth: POINTS[st.guesses.length] || 0
    };
    if (st.free) Object.assign(v, { free: true, topic: st.topic, length: [...letters(st.target || '')].length }); // 范围和字数是公开提示
    if (st.card) v.card = true;
    if (st.party) v.party = st.party;
    if (st.rel) v.rel = true; // 这一局能写关系
    if (st.few) v.few = true;
    if (st.pair) { // 词是公开的；先配好的图标要等两人都配完才公布
      Object.assign(v, { pair: true, topic: st.topic, target: st.target });
      if (!done) v.snapshots = [];
    }
    if (st.relay) { // 只给这一棒手里的东西：配图的人拿到词，写词的人拿到图标；从哪来、变没变，揭晓才知道
      Object.assign(v, { relay: st.relay, step: stepOf(st) });
      if (done) v.same = st.same || [];
      if (!done) Object.assign(v, { guesses: [], snapshots: st.phase === 'tell' && seat === 'guesser' ? v.snapshots.slice(-1) : [] });
    }
    if (seat === 'author' || done) v.target = st.relay && !done ? heldWord(st) : st.target;
    if (seat === 'author') v.lastGroups = (!st.pair && !st.relay && st.versions[st.versions.length - 1]) || null;
    if (done) v.result = result(st);
    return copy(v);
  }

  const api = { POINTS, TWIN_CAP, MAX_GUESSES, MAX_WORD, NOBODY, create, compose, card, party, relay, salvage, mark, wordError, letters, twin, overlap, act, view, settle, result, publishErrors };
  root.TY = Object.assign(root.TY || {}, { judge: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
