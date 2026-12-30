/* 一局六题：选题、轮换、累计、存取，纯状态函数。
   整局 = { id, mode, seed, games }，games 是逐题的裁判局面，最后一个是当前题。
   选题只由种子决定，同种子即同一套题。单人局里机器只拿 J.view 副本。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { GROUPS } = T.words || require('./words.js');
  const { ICONS } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const J = T.judge || require('./judge.js');
  const A = T.ai || require('./ai.js');
  const SIZE = 6, PASS = 12, MAX = SIZE * J.POINTS[0], VERSION = 1;

  /* 六题取自六个不同题组 */
  function plan(seed) {
    const pool = GROUPS.map((_, i) => i);
    return Array.from({ length: SIZE }, (_, i) => {
      const [g] = pool.splice(A.draw(seed, 100 + i, pool.length), 1);
      return { words: GROUPS[g].words, target: GROUPS[g].words[A.draw(seed, 200 + i, 6)] };
    });
  }
  const open = (id, seed, round) => {
    const q = plan(seed)[round];
    return J.create(`${id}/${round + 1}`, q.words, q.target, seed + round);
  };
  function create({ id, mode, seed }) {
    if (mode !== 'solo' && mode !== 'duo') throw new Error('没有这种模式');
    return drive({ id, mode, seed: seed >>> 0, games: [open(id, seed >>> 0, 0)] });
  }

  const round = m => m.games.length - 1;
  const current = m => m.games[round(m)];
  /* 奇数题（下标偶数）由甲出题，偶数题对调；单人局的乙是 AI */
  function roles(m, r = round(m)) {
    const second = m.mode === 'solo' ? 'ai' : 'b';
    return r % 2 ? { author: second, guesser: 'a' } : { author: 'a', guesser: second };
  }
  const SEAT = { edit: 'author', guess: 'guesser' };
  /* 此刻该谁行动；结算后为 null */
  const actor = m => (current(m).phase === 'done' ? null : roles(m)[SEAT[current(m).phase]]);
  const view = (m, seat, r = round(m)) => J.view(m.games[r], seat);
  const over = m => m.games.length === SIZE && current(m).phase === 'done';

  function act(m, action) {
    const r = J.act(current(m), action);
    if (r.error) return { state: m, error: r.error };
    return { state: drive(Object.assign({}, m, { games: [...m.games.slice(0, -1), r.state] })) };
  }
  /* 轮到 AI 就替它走完，直到需要真人或本题结算 */
  function drive(m) {
    while (actor(m) === 'ai') {
      const g = current(m), seat = SEAT[g.phase], v = J.view(g, seat);
      const move = seat === 'author' ? { type: 'publish', groups: A.author(v).groups } : { type: 'guess', word: A.guess(v).word };
      const r = J.act(g, Object.assign({ id: g.id, seq: g.seq, seat }, move));
      if (r.error) throw new Error(r.error);
      m = Object.assign({}, m, { games: [...m.games.slice(0, -1), r.state] });
    }
    return m;
  }
  /* from 是点按时的题号，连点或过期时不会跳题 */
  function next(m, from) {
    if (from !== round(m) || current(m).phase !== 'done' || over(m)) return { state: m, error: '现在不能进入下一题' };
    return { state: drive(Object.assign({}, m, { games: [...m.games, open(m.id, m.seed, m.games.length)] })) };
  }

  /* 总分每次从各题记录推出，不另存 */
  const results = m => m.games.map(g => J.settle(g.guesses, g.gaveUp));
  const total = m => results(m).reduce((t, r) => t + (r ? r.points : 0), 0);

  // —— 存取：只存真实发生的动作，读取时由裁判重放，对不上就作废 ——
  const pack = (m, draft) => ({
    v: VERSION, id: m.id, mode: m.mode, seed: m.seed, draft: draft || null,
    games: m.games.map(g => ({ target: g.target, versions: g.versions, guesses: g.guesses.map(x => x.word), gaveUp: g.gaveUp }))
  });

  function replay(id, seed, r, saved) {
    let g = open(id, seed, r);
    const step = (seat, a) => {
      const x = J.act(g, Object.assign({ id: g.id, seq: g.seq, seat }, a));
      if (x.error) throw new Error(x.error);
      g = x.state;
    };
    if (g.target !== saved.target) throw new Error('题库已变');
    if (saved.guesses.length > saved.versions.length) throw new Error('记录不全');
    saved.versions.forEach((groups, i) => {
      step('author', { type: 'publish', groups });
      if (i < saved.guesses.length) step('guesser', { type: 'guess', word: saved.guesses[i] });
    });
    if (saved.gaveUp) step(saved.gaveUp, { type: 'giveup' });
    return g;
  }
  /* 草稿可以未完成，但每格必须合法 */
  function legalDraft(d) {
    return Array.isArray(d) && d.length === E.GROUPS && d.every(r => Array.isArray(r) && r.length === E.SLOTS &&
      r.every((id, s) => id === null || (Object.prototype.hasOwnProperty.call(ICONS, id) && ICONS[id].kind === E.slotKind(s))) &&
      new Set(r.filter(Boolean)).size === r.filter(Boolean).length) && d.flat().filter(Boolean).length <= E.MAX_ICONS;
  }
  /* 返回 { match, draft }；内容损坏或与现有题库不符时返回 null */
  function unpack(data) {
    try {
      const { v, id, mode, seed, games, draft } = data;
      if (v !== VERSION || typeof id !== 'string' || !['solo', 'duo'].includes(mode) || seed !== seed >>> 0) return null;
      if (!games.length || games.length > SIZE) return null;
      const list = games.map((g, r) => replay(id, seed, r, g));
      if (list.slice(0, -1).some(g => g.phase !== 'done')) return null;
      const match = drive({ id, mode, seed, games: list });
      return { match, draft: actor(match) && current(match).phase === 'edit' && legalDraft(draft) ? draft : null };
    } catch (e) { return null; }
  }

  const api = { SIZE, PASS, MAX, plan, create, act, next, round, roles, actor, view, over, results, total, pack, unpack };
  root.TY = Object.assign(root.TY || {}, { match: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
