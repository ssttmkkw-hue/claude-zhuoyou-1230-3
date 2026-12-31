/* 一局的口令和存档：口令写进链接，定下同一套题；存档只记真实发生的动作，读取时重放核对。纯函数，不碰页面和存储。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { GROUPS } = T.words || require('./words.js');
  const { ICONS } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const J = T.judge || require('./judge.js');
  const A = T.ai || require('./ai.js');
  const I = T.ideas || require('./ideas.js');
  const M = T.match || require('./match.js');
  const VERSION = 1, OLD_BANK = 8, OLD_DEAL = 12; // 第 5 轮及以前的存档没记题组数，第 12 轮及以前没记词表版本

  // —— 同题口令：难度（进阶写成 close；旧的 hard 仍是原来的候选词）、题组数、种子，选了题包再加一段，定下同一套六题，不含谜底 ——
  /* 默契挑战不分难度，口令是 pair-词表指纹-种子；最少图标是 few-题组数-种子。自己写谜底的模式、再配一次的几个词没有口令。m 也可以是 decode 读出来的 */
  const code = m => (M.ownWord(m) || (m.redo || []).length ? null : m.mode === 'pair' ? `pair-${I.PRINTS[m.deal]}-${m.seed}` : m.mode === 'few' ? `few-${m.bank}-${m.seed}` : `${m.close ? 'close' : m.level}-${m.bank}-${m.seed}${m.deck === 'all' ? '' : '-' + m.deck}`);
  function decode(text) {
    const p = /^pair-(\d{1,7})-(\d{1,10})$/.exec(text || '');
    if (p) {
      const deal = I.DEALS.find(n => I.PRINTS[n] === +p[1]);
      return deal && +p[2] === +p[2] >>> 0 ? { mode: 'pair', level: 'normal', seed: +p[2], deal } : null;
    }
    const f = /^few-(\d{1,3})-(\d{1,10})$/.exec(text || '');
    if (f) return +f[1] >= M.SIZE && +f[1] <= GROUPS.length && +f[2] === +f[2] >>> 0 ? { mode: 'few', level: 'normal', bank: +f[1], seed: +f[2] } : null;
    const x = /^([a-z]+)-(\d{1,3})-(\d{1,10})(?:-([a-z]+))?$/.exec(text || '');
    const close = !!x && x[1] === 'close';
    if (close) x[1] = 'hard';
    if (!x || !M.isLevel(x[1]) || +x[2] < M.SIZE || +x[2] > GROUPS.length || +x[3] !== +x[3] >>> 0 || x[4] === 'all' || !M.isDeck(x[4] || 'all', 'solo', +x[2])) return null;
    return { level: x[1], bank: +x[2], seed: +x[3], deck: x[4] || 'all', ...(close ? { close } : {}) };
  }

  // —— 存取：只存真实发生的动作，读取时由裁判重放，对不上就作废 ——
  const pack = (m, draft) => ({
    v: VERSION, id: m.id, mode: m.mode, level: m.level, seed: m.seed, take: m.take, bank: m.bank, deck: m.deck, close: m.close, deal: m.deal, taught: m.taught, limit: m.limit, players: m.players, names: m.names, ...(m.redo.length ? { redo: m.redo } : {}), draft: draft || null,
    games: m.games.map(g => ({ target: g.target, versions: g.versions, guesses: g.guesses.map(x => x.word), gaveUp: g.gaveUp, ...(g.late ? { late: true } : {}), ...(g.free ? { topic: g.topic, verdicts: g.guesses.map(x => x.ok) } : {}), ...(g.relay ? { topic: g.topic, ...((g.same || []).length ? { same: g.same } : {}) } : {}) }))
  });

  function replay(m, r, saved) {
    let g = M.open(m, r);
    const step = (seat, a) => {
      const x = J.act(g, Object.assign({ id: g.id, seq: g.seq, seat }, a));
      if (x.error) throw new Error(x.error);
      g = x.state;
    };
    if ((g.free || g.relay) && saved.target !== null) step('author', { type: 'write', word: saved.target, topic: saved.topic });
    if (g.target !== saved.target) throw new Error('题库已变');
    if (saved.guesses.length > saved.versions.length) throw new Error('记录不全');
    saved.versions.forEach((groups, i) => {
      step(g.phase === 'echo' ? 'guesser' : 'author', { type: 'publish', groups });
      if (i < saved.guesses.length) step('guesser', { type: 'guess', word: saved.guesses[i] });
      if (g.phase === 'judge' && saved.verdicts[i] !== null) step('author', { type: 'judge', ok: saved.verdicts[i] });
    });
    if (saved.gaveUp) step(saved.gaveUp, { type: 'giveup', late: saved.late === true });
    if (saved.same) saved.same.forEach(i => { const x = J.mark(g, i); if (x.error) throw new Error(x.error); g = x.state; });
    return g;
  }
  /* 草稿可以未完成，但每格必须合法 */
  function legalDraft(d, cap, rel) {
    return Array.isArray(d) && d.length === E.GROUPS && d.every(r => Array.isArray(r) && (r.length === E.SLOTS || (rel && r.length === E.SLOTS + 1 && E.isRel(r[E.SLOTS]))) &&
      r.slice(0, E.SLOTS).every((id, s) => id === null || (Object.prototype.hasOwnProperty.call(ICONS, id) && ICONS[id].kind === E.slotKind(s))) &&
      new Set(r.filter(Boolean)).size === r.filter(Boolean).length) && d.flat().filter(Boolean).length <= cap;
  }
  /* 返回 { match, draft }；内容损坏或与现有题库不符时返回 null */
  function unpack(data) {
    try {
      const { v, id, mode, seed, games, draft, take = 0, level = 'normal', bank = OLD_BANK, deck = 'all', close = false, deal = mode === 'pair' ? OLD_DEAL : 0, limit = 0, players = 0, redo = [] } = data; // 没有难度的旧存档按标准读
      if (v !== VERSION || typeof id !== 'string' || seed !== seed >>> 0) return null;
      if (!M.legal({ mode, level, take, bank, deck, close, deal, limit, players, redo }) || (M.noLevel(mode) && level !== 'normal')) return null;
      const m = { id, mode, level, seed, take, bank, deck, close, deal, taught: A.tidy(data.taught), limit, players, names: M.callNames(Array.isArray(data.names) ? data.names : [], players), redo: redo.map(({ word, before }) => ({ word, before })) };
      if (!games.length || games.length > M.size(m)) return null;
      const list = games.map((g, r) => replay(m, r, g));
      if (list.slice(0, -1).some(g => g.phase !== 'done')) return null;
      const match = M.drive({ ...m, games: list });
      return { match, draft: M.actor(match) && ['edit', 'echo'].includes(M.current(match).phase) && legalDraft(draft, M.view(match, 'author').cap, M.hasRel(m)) ? draft : null };
    } catch (e) { return null; }
  }

  const api = { code, decode, pack, unpack };
  root.TY = Object.assign(root.TY || {}, { saves: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
