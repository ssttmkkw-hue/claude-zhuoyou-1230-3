/* 裁判：唯一持有谜底的完整局面，纯状态函数。
   界面和机器只能拿 view(局面, 席位)；动作须带局号与动作序号，过期或重复的动作不生效。
   阶段：edit（出题者编辑）→ guess（猜者猜）→ 猜错回 edit，或 done。 */
(function (root) {
  'use strict';
  const E = root.TY && root.TY.editor ? root.TY.editor : require('./editor.js');
  const POINTS = [3, 2, 1], MAX_GUESSES = POINTS.length;
  const ACTOR = { edit: 'author', guess: 'guesser' };

  const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const copy = o => JSON.parse(JSON.stringify(o));
  const fail = (state, error) => ({ state, error });

  /* seed 是公开的抽签种子，与谜底无关。caps 是三版线索各自的图标上限 */
  const FREE = POINTS.map(() => E.MAX_ICONS);
  function create(id, words, target, seed = 0, caps = FREE) {
    if (words.length !== 6 || new Set(words).size !== 6 || !words.includes(target)) throw new Error('题目数据有误');
    return freeze({ id, seed: seed >>> 0, caps: [...caps], seq: 0, phase: 'edit', words: [...words], target, versions: [], guesses: [], gaveUp: null });
  }

  /* 分数只由猜测记录推出，不单独累加，因此不会重复结算 */
  function settle(guesses, gaveUp) {
    const hit = guesses.findIndex(x => x.ok);
    if (hit >= 0) return { points: POINTS[hit], reason: 'hit', attempt: hit + 1 };
    if (gaveUp) return { points: 0, reason: 'giveup', by: gaveUp };
    if (guesses.length >= MAX_GUESSES) return { points: 0, reason: 'miss' };
    return null;
  }

  const wellFormed = g => Array.isArray(g) && g.length === E.GROUPS && g.every(r => Array.isArray(r) && r.length === E.SLOTS);
  const wide = groups => groups.flat().filter(Boolean).length;
  /* 此刻不能发布的原因；空数组表示可以 */
  function publishErrors(groups, lastGroups, cap = E.MAX_ICONS) {
    if (!wellFormed(groups)) return ['线索格式有误'];
    const errors = E.validate(groups);
    if (wide(groups) > cap && cap < E.MAX_ICONS) errors.push(`这一版最多 ${cap} 个图标，现在有 ${wide(groups)} 个`);
    if (!errors.length && lastGroups && !E.changed(lastGroups, groups)) errors.push('线索和上一版相同。至少改动一组的内容，只换顺序不算');
    return errors;
  }

  function act(st, a) {
    if (a.id !== st.id || a.seq !== st.seq) return fail(st, '这一步已经处理过了');
    if (st.phase === 'done') return fail(st, '本题已经结算');
    if (a.seat !== ACTOR[st.phase]) return fail(st, st.phase === 'guess' ? '线索已发布，猜完前不能改' : '还没轮到猜者');
    const next = Object.assign({}, st, { seq: st.seq + 1 });

    if (a.type === 'giveup') {
      Object.assign(next, { phase: 'done', gaveUp: a.seat });
    } else if (a.type === 'publish' && st.phase === 'edit') {
      const last = st.versions[st.versions.length - 1];
      const errors = publishErrors(a.groups, last, st.caps[st.versions.length]);
      if (errors.length) return fail(st, errors[0]);
      Object.assign(next, { phase: 'guess', versions: [...st.versions, copy(a.groups)] });
    } else if (a.type === 'guess' && st.phase === 'guess') {
      if (!st.words.includes(a.word)) return fail(st, '候选词里没有这个词');
      if (st.guesses.some(x => x.word === a.word)) return fail(st, `「${a.word}」已排除，换一个`);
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
    if (seat === 'author' || done) v.target = st.target;
    if (seat === 'author') v.lastGroups = st.versions[st.versions.length - 1] || null;
    if (done) v.result = settle(st.guesses, st.gaveUp);
    return copy(v);
  }

  const api = { POINTS, MAX_GUESSES, create, act, view, settle, publishErrors };
  root.TY = Object.assign(root.TY || {}, { judge: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
