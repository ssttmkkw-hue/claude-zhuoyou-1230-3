/* 一局六题：选题、轮换、累计、存取，纯状态函数。
   整局 = { id, mode, level, seed, take, bank, deck, close, deal, taught, limit, players, names, games }，games 是逐题的裁判局面，最后一个是当前题。
   bank 是开局时的题组数，taught 是开局时玩家教过 AI 的联想，两者整局不变。
   limit 是每版线索的出题限时（秒），0 为不限，计时由界面做。players 是聚会抢答和接力翻译的人数，其余模式为 0。
   deck 是题包或每周主题，all 为不限，只有一人局和两人局能选。names 是这两种玩法各座位的名字，其余模式为空。
   close 为真时候选词换成更像的（进阶难度，第 15 轮起）；旧存档和旧口令没有这一项，仍用原来的六个词。
   deal 是默契挑战用的词表版本（每种范围取前几个词），其余模式为 0。
   take 是原题重玩的次数，AI 出题据此换一条线索路径；第一次玩为 0，所以同一条口令人人遇到同样的线索。
   选题由种子、题组数和题包决定，三者相同即同一套题。单人局里机器只拿 J.view 副本。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { GROUPS, DECKS, DECK_BANK, THEMES } = T.words || require('./words.js');
  const { ICONS } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const J = T.judge || require('./judge.js');
  const A = T.ai || require('./ai.js');
  const I = T.ideas || require('./ideas.js');
  /* 难度：标准每版都能放八个；熟练和进阶逐版放宽，首版不能一口气说完。AI 出题也守同样的上限 */
  const LEVELS = { normal: [8, 8, 8], mid: [4, 6, 8], hard: [3, 5, 8], mini: [3, 3, 3] };
  const isLevel = x => Object.prototype.hasOwnProperty.call(LEVELS, x);
  const SIZE = 6, PASS = 12, MAX = SIZE * J.POINTS[0], VERSION = 1;
  /* 极简只玩四题。过关线都是满分的三分之二 */
  const sizeOf = level => (level === 'mini' ? 4 : SIZE), maxOf = level => sizeOf(level) * J.POINTS[0], passOf = level => maxOf(level) * 2 / 3;
  /* solo 一人一 AI；duo 两人猜候选词；free 两人自由出题，不经过 AI 和题库；pair 默契挑战，两人给同一个词配图，不分难度 */
  /* party 聚会模式：三到六人轮流写谜底，其余人口头抢答，各人单独计分 */
  /* relay 接力翻译：三到六人，看词配图、看图写词轮流传下去，揭晓时看词怎么变。不分难度，不比分 */
  /* few 最少图标：一人出题，AI 猜，每版只有两个图标。AI 有把握才猜，并列时不抽签 */
  /* card 谜题卡片：一人写一个谜底、配一版图标，做成链接发给朋友。只有一题，不比分，不限时 */
  const MODES = ['solo', 'duo', 'free', 'pair', 'party', 'relay', 'few', 'card'];
  const isCrowd = mode => mode === 'party' || mode === 'relay'; // 三人以上，按座位记名字
  const noLevel = mode => ['pair', 'relay', 'few', 'card'].includes(mode);
  const FEW = [2, 2, 2]; // 最少图标的上限，三版都一样
  const LIMITS = [0, 60, 30], PLAYERS = [3, 4, 5, 6], SEATS = ['a', 'b', 'c', 'd', 'e', 'f'];
  const ownWord = m => m.mode === 'free' || m.mode === 'card' || isCrowd(m.mode); // 谜底由玩家自己写
  const hasRel = m => m.mode !== 'pair' && m.mode !== 'few'; // 这两种只有两三个图标，不写关系
  /* 一局几题。聚会模式三人每人出两题，四人以上每人一题 */
  const size = m => (m.mode === 'card' ? 1 : m.mode === 'relay' ? m.players : m.mode === 'party' ? (m.players === 3 ? 6 : m.players) : sizeOf(m.level)); // 接力每人起头一条
  /* 第 r 条接力的各棒座位，每条换一个人起头。写词要收尾，所以总是双数棒：人数是单数时，最后一棒回到起头的人 */
  const relayOrder = (n, r) => Array.from({ length: n + n % 2 }, (_, i) => SEATS[(r + i) % n]);
  const legalPlayers = (mode, n) => (isCrowd(mode) ? PLAYERS.includes(n) : n === 0);

  /* 题包：只有从题库选词的模式能选，且题库要新到有题包 */
  const deckOf = id => DECKS.find(d => d.id === id) || THEMES.find(t => t.id === id);
  const isDeck = (x, mode, bank) => x === 'all' || (!!deckOf(x) && (mode === 'solo' || mode === 'duo') && bank >= (deckOf(x).bank || DECK_BANK));
  /* 聚会的名字：最多四个字，没填的用座位称呼，重名的补上座位称呼 */
  const CALL = ['甲', '乙', '丙', '丁', '戊', '己'], MAX_NAME = 4;
  const tidyName = x => (typeof x === 'string' ? [...x.normalize('NFKC').replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME).join('').trim() : '');
  function callNames(list, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      let name = tidyName(list[i]) || CALL[i];
      while (out.includes(name)) name += CALL[i];
      out.push(name);
    }
    return out;
  }

  const canClose = (mode, level) => level === 'hard' && (mode === 'solo' || mode === 'duo');
  const OLD_BANK = 8; // 第 5 轮及以前的存档没记题组数

  /* 六题取自六个不同题组 */
  function plan(seed, bank = GROUPS.length, deck = 'all', close = false) {
    const only = deck === 'all' ? null : deckOf(deck).groups;
    const pool = GROUPS.slice(0, bank).map((_, i) => i).filter(i => !only || only.includes(GROUPS[i].id));
    return Array.from({ length: SIZE }, (_, i) => {
      const [g] = pool.splice(A.draw(seed, 100 + i, pool.length), 1);
      const target = GROUPS[g].words[A.draw(seed, 200 + i, 6)];
      return { words: close ? A.rack(target, GROUPS.slice(0, bank).flatMap(x => x.words), seed + i) : GROUPS[g].words, target };
    });
  }
  /* 最少图标的六题：六个不同题组，谜底都是两个图标说得清的；抽到说不清的，换同组的下一个词 */
  const clear = {};
  const isClear = (w, words) => (w in clear ? clear[w] : (clear[w] = A.duets(w, words).length > 0));
  function fewPlan(seed, bank = GROUPS.length) {
    return plan(seed, bank).map(({ words, target }) => {
      let i = words.indexOf(target);
      while (!isClear(words[i], words)) i = (i + 1) % words.length;
      return { words, target: words[i] };
    });
  }
  /* 默契挑战的六个词取自灵感词，六种范围各一个 */
  function pairPlan(seed, deal = I.DEAL) {
    const pool = [...I.TOPICS];
    return Array.from({ length: SIZE }, (_, i) => {
      const [t] = pool.splice(A.draw(seed, 300 + i, pool.length), 1);
      return { topic: t.name, target: t.words[A.draw(seed, 400 + i, deal)] };
    });
  }
  const open = (m, round) => {
    const { id, seed, level, bank, mode, deck, deal, close } = m;
    if (mode === 'party') return J.party(`${id}/${round + 1}`, SEATS.slice(0, m.players).filter(x => x !== roles(m, round).author), seed + round, LEVELS[level]);
    if (mode === 'relay') return J.relay(`${id}/${round + 1}`, relayOrder(m.players, round), seed + round);
    if (mode === 'card') return J.card(`${id}/${round + 1}`, seed + round);
    if (mode === 'free') return J.compose(`${id}/${round + 1}`, seed + round, LEVELS[level]);
    if (mode === 'pair') { const q = pairPlan(seed, deal)[round]; return J.twin(`${id}/${round + 1}`, q.target, q.topic, seed + round); }
    if (mode === 'few') { const q = fewPlan(seed, bank)[round]; return J.create(`${id}/${round + 1}`, q.words, q.target, seed + round, FEW, false, true); }
    const q = plan(seed, bank, deck, close)[round];
    return J.create(`${id}/${round + 1}`, q.words, q.target, seed + round, LEVELS[level], true);
  };
  const OLD_DEAL = 12; // 第 12 轮及以前的存档没记词表版本
  const legalDeal = (mode, n) => (mode === 'pair' ? I.DEALS.includes(n) : n === 0);
  const isTake = n => Number.isInteger(n) && n >= 0 && n < 1000;
  function create({ id, mode, seed, take = 0, level = 'normal', bank = GROUPS.length, deck = 'all', close = canClose(mode, level), deal = mode === 'pair' ? I.DEAL : 0, taught = {}, limit = 0, players = 0, names = [] }) {
    if (!MODES.includes(mode) || !isLevel(level) || !LIMITS.includes(limit) || !legalPlayers(mode, players) || !isDeck(deck, mode, bank) || !legalDeal(mode, deal) || !isTake(take) || (close && !canClose(mode, level))) throw new Error('没有这种模式');
    if (noLevel(mode)) level = 'normal';
    if (mode === 'card') limit = 0;
    if (mode === 'few') taught = {}; // 和朋友比分，AI 要一样，不带教过的联想
    const m = { id, mode, level, seed: seed >>> 0, take, bank, deck, close: !!close, deal, taught: A.tidy(taught), limit, players, names: callNames(names, players) };
    return drive({ ...m, games: [open(m, 0)] });
  }

  const round = m => m.games.length - 1;
  const current = m => m.games[round(m)];
  /* 奇数题（下标偶数）由甲出题，偶数题对调；单人局的乙是 AI */
  function roles(m, r = round(m)) {
    if (m.mode === 'party') return { author: SEATS[r % m.players], guesser: 'all' };
    if (m.mode === 'relay') { // 按当前这一棒算：谁拿着手机，下一棒是谁
      const list = relayOrder(m.players, r), g = m.games[r], at = Math.min(g ? g.versions.length + g.guesses.length : 0, list.length - 1), next = list[Math.min(at + 1, list.length - 1)];
      return at % 2 ? { author: next, guesser: list[at] } : { author: list[at], guesser: next };
    }
    if (m.mode === 'few') return { author: 'a', guesser: 'ai' };
    if (m.mode === 'card') return { author: 'a', guesser: 'friend' };
    const second = m.mode === 'solo' ? 'ai' : 'b';
    return r % 2 ? { author: second, guesser: 'a' } : { author: 'a', guesser: second };
  }
  const SEAT = { write: 'author', edit: 'author', guess: 'guesser', judge: 'author', echo: 'guesser', tell: 'guesser' };
  const seat = m => SEAT[current(m).phase] || null;
  /* 此刻该谁行动；结算后为 null */
  const actor = m => (current(m).phase === 'done' ? null : roles(m)[SEAT[current(m).phase]]);
  const view = (m, seat, r = round(m)) => J.view(m.games[r], seat);
  const over = m => m.games.length === size(m) && current(m).phase === 'done';

  /* 接力揭晓后，把第 r 条第 i 次写的词标成「意思一样」，或取消 */
  function mark(m, r, i) {
    if (!m.games[r]) return { state: m, error: '没有这一条' };
    const x = J.mark(m.games[r], i);
    return x.error ? { state: m, error: x.error } : { state: Object.assign({}, m, { games: m.games.map((g, k) => (k === r ? x.state : g)) }) };
  }
  /* AI 猜一次。最少图标里并列时不猜 */
  function reply(m, v) {
    const { word, tied } = A.guess(v, m.taught);
    return { type: 'guess', word: m.mode === 'few' && tied.length > 1 ? J.NOBODY : word };
  }
  function act(m, action) {
    const r = J.act(current(m), action);
    if (r.error) return { state: m, error: r.error };
    return { state: drive(Object.assign({}, m, { games: [...m.games.slice(0, -1), r.state] })) };
  }
  /* 轮到 AI 就替它走完，直到需要真人或本题结算 */
  function drive(m) {
    while (actor(m) === 'ai') {
      const g = current(m), seat = SEAT[g.phase], v = J.view(g, seat);
      const move = seat === 'author' ? { type: 'publish', groups: A.author(v, m.level, m.take).groups } : reply(m, v);
      const r = J.act(g, Object.assign({ id: g.id, seq: g.seq, seat }, move));
      if (r.error) throw new Error(r.error);
      m = Object.assign({}, m, { games: [...m.games.slice(0, -1), r.state] });
    }
    return m;
  }
  /* from 是点按时的题号，连点或过期时不会跳题 */
  function next(m, from) {
    if (from !== round(m) || current(m).phase !== 'done' || over(m)) return { state: m, error: '现在不能进入下一题' };
    return { state: drive(Object.assign({}, m, { games: [...m.games, open(m, m.games.length)] })) };
  }

  /* 总分每次从各题记录推出，不另存 */
  const results = m => m.games.map(J.result);
  const total = m => results(m).reduce((t, r) => t + (r ? r.points : 0), 0);

  /* 聚会模式各人得分：猜中的人和出题的人各得这一题的分 */
  function scores(m) {
    const sum = Object.fromEntries(SEATS.slice(0, m.players).map(k => [k, 0]));
    results(m).forEach((x, r) => { if (x && x.points) [roles(m, r).author, m.games[r].guesses.find(g => g.ok).word].forEach(k => { sum[k] += x.points; }); });
    return sum;
  }

  /* 本局回顾：双方出题各得几分；真人出的题里，猜中时用图标最少的一版（同数取更早猜中的）。
     rivals 是当时按词库同样说得通的其他候选数；一个词都没排除的线索只是蒙中，不参评。没有合格的题时 best 为 null */
  function recap(m) {
    const list = results(m), points = {};
    let best = null;
    if (m.mode === 'relay' || m.mode === 'few') return { points, best }; // 最少图标人人都是两个，不比
    if (m.mode === 'pair') { // 最合拍的一题，同分取先出现的；一个都没对上时为 null
      list.forEach((x, r) => { if (x && x.points > (best ? best.points : 0)) best = { round: r, target: m.games[r].target, points: x.points, icons: x.same.a.map(k => k.split(':')[1]) }; });
      return { points, best };
    }
    m.games.forEach((g, r) => {
      const { author, guesser } = roles(m, r), x = list[r];
      points[author] = (points[author] || 0) + (x ? x.points : 0);
      if (author === 'ai' || !x || x.reason !== 'hit') return;
      const groups = g.versions[x.attempt - 1], snapshot = E.snapshot(groups), taught = guesser === 'ai' ? m.taught : {};
      const icons = groups.flat().filter(Boolean).length;
      if (g.free) { // 自由出题没有候选词可比
        if (!best || icons < best.icons || (icons === best.icons && x.attempt < best.attempt)) best = { round: r, target: g.target, icons, attempt: x.attempt, snapshot, rivals: 0 };
        return;
      }
      if (guesser !== 'ai' && snapshot.some(c => c.rel)) { // 真人对关系的理解比词库宽，不比较其他候选
        if (!best || icons < best.icons || (icons === best.icons && x.attempt < best.attempt)) best = { round: r, target: g.target, icons, attempt: x.attempt, snapshot, rivals: 0 };
        return;
      }
      const mine = A.score(g.target, snapshot, taught).total;
      if (best && (icons > best.icons || (icons === best.icons && x.attempt >= best.attempt))) return;
      const rest = g.words.filter(w => w !== g.target && !g.guesses.slice(0, x.attempt - 1).some(k => k.word === w));
      const rivals = rest.filter(w => A.score(w, snapshot, taught).total >= mine).length;
      if (rivals < rest.length) best = { round: r, target: g.target, icons, attempt: x.attempt, snapshot, rivals };
    });
    return { points, best };
  }

  /* 每一次猜错：第几题、谜底、猜成什么、多半是哪个图标惹的。why 查不出或没有词库可查时为 null */
  function mistakes(m) {
    const oops = [];
    m.games.forEach((g, r) => {
      if (m.mode === 'pair' || m.mode === 'relay' || g.target === null) return;
      const taught = roles(m, r).guesser === 'ai' ? m.taught : {}, known = !g.free;
      g.guesses.forEach((x, i) => {
        if (x.ok || x.word === J.NOBODY || m.mode === 'party') return;
        const why = known ? A.trip(g.target, x.word, E.snapshot(g.versions[i]), taught) : null;
        oops.push({ round: r, target: g.target, word: x.word, why, clue: why && E.snapshot(g.versions[i]).find(c => c.no === why.no), size: why ? why.wrong - why.target : 0 });
      });
    });
    return oops;
  }
  /* 一局的亮点：猜中几题、几题一次就中、最有趣的误会。误会先挑能指出是哪个图标惹的，差得越多越靠前；没猜错过时为 null */
  function story(m) {
    const list = results(m), oops = mistakes(m);
    const hits = list.filter(x => x && x.reason === 'hit');
    return { size: list.length, hits: hits.length, first: hits.filter(x => x.attempt === 1).length, oops: oops.reduce((a, b) => (!a || b.size > a.size ? b : a), null) };
  }

  // —— 同题口令：难度（进阶写成 close；旧的 hard 仍是原来的候选词）、题组数、种子，选了题包再加一段，定下同一套六题，不含谜底 ——
  /* 默契挑战不分难度，口令是 pair-词表指纹-种子；最少图标是 few-题组数-种子。自己写谜底的模式没有口令 */
  const code = m => (ownWord(m) ? null : m.mode === 'pair' ? `pair-${I.PRINTS[m.deal]}-${m.seed}` : m.mode === 'few' ? `few-${m.bank}-${m.seed}` : `${m.close ? 'close' : m.level}-${m.bank}-${m.seed}${m.deck === 'all' ? '' : '-' + m.deck}`);
  function decode(text) {
    const p = /^pair-(\d{1,7})-(\d{1,10})$/.exec(text || '');
    if (p) {
      const deal = I.DEALS.find(n => I.PRINTS[n] === +p[1]);
      return deal && +p[2] === +p[2] >>> 0 ? { mode: 'pair', level: 'normal', seed: +p[2], deal } : null;
    }
    const f = /^few-(\d{1,3})-(\d{1,10})$/.exec(text || '');
    if (f) return +f[1] >= SIZE && +f[1] <= GROUPS.length && +f[2] === +f[2] >>> 0 ? { mode: 'few', level: 'normal', bank: +f[1], seed: +f[2] } : null;
    const x = /^([a-z]+)-(\d{1,3})-(\d{1,10})(?:-([a-z]+))?$/.exec(text || '');
    const close = !!x && x[1] === 'close';
    if (close) x[1] = 'hard';
    if (!x || !isLevel(x[1]) || +x[2] < SIZE || +x[2] > GROUPS.length || +x[3] !== +x[3] >>> 0 || x[4] === 'all' || !isDeck(x[4] || 'all', 'solo', +x[2])) return null;
    return { level: x[1], bank: +x[2], seed: +x[3], deck: x[4] || 'all', ...(close ? { close } : {}) };
  }

  // —— 存取：只存真实发生的动作，读取时由裁判重放，对不上就作废 ——
  const pack = (m, draft) => ({
    v: VERSION, id: m.id, mode: m.mode, level: m.level, seed: m.seed, take: m.take, bank: m.bank, deck: m.deck, close: m.close, deal: m.deal, taught: m.taught, limit: m.limit, players: m.players, names: m.names, draft: draft || null,
    games: m.games.map(g => ({ target: g.target, versions: g.versions, guesses: g.guesses.map(x => x.word), gaveUp: g.gaveUp, ...(g.late ? { late: true } : {}), ...(g.free ? { topic: g.topic, verdicts: g.guesses.map(x => x.ok) } : {}), ...(g.relay ? { topic: g.topic, ...((g.same || []).length ? { same: g.same } : {}) } : {}) }))
  });

  function replay(m, r, saved) {
    let g = open(m, r);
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
      const { v, id, mode, seed, games, draft, take = 0, level = 'normal', bank = OLD_BANK, deck = 'all', close = false, deal = mode === 'pair' ? OLD_DEAL : 0, limit = 0, players = 0 } = data; // 没有难度的旧存档按标准读
      if (v !== VERSION || typeof id !== 'string' || !MODES.includes(mode) || !isLevel(level) || seed !== seed >>> 0) return null;
      if (!LIMITS.includes(limit) || !legalPlayers(mode, players) || !isTake(take)) return null;
      if (noLevel(mode) && level !== 'normal') return null;
      if (typeof close !== 'boolean' || (close && !canClose(mode, level))) return null;
      if (!Number.isInteger(bank) || bank < SIZE || bank > GROUPS.length || !isDeck(deck, mode, bank) || !legalDeal(mode, deal)) return null;
      const m = { id, mode, level, seed, take, bank, deck, close, deal, taught: A.tidy(data.taught), limit, players, names: callNames(Array.isArray(data.names) ? data.names : [], players) };
      if (!games.length || games.length > size(m)) return null;
      const list = games.map((g, r) => replay(m, r, g));
      if (list.slice(0, -1).some(g => g.phase !== 'done')) return null;
      const match = drive({ ...m, games: list });
      return { match, draft: actor(match) && ['edit', 'echo'].includes(current(match).phase) && legalDraft(draft, view(match, 'author').cap, hasRel(m)) ? draft : null };
    } catch (e) { return null; }
  }

  /* 选新种子：从若干候选里挑和近期谜底重复最少的一套，越近的重复越要避开。recent 旧在前 */
  function fresh(recent, random, tries = 60, mode = 'solo', deck = 'all') {
    const words = mode === 'pair' ? s => pairPlan(s) : mode === 'few' ? s => fewPlan(s) : s => plan(s, undefined, deck);
    let best = null;
    for (let i = 0; i < tries && !(best && !best.cost); i++) {
      const seed = Math.floor(random() * 1e9), cost = words(seed).reduce((t, q) => t + recent.lastIndexOf(q.target) + 1, 0);
      if (!best || cost < best.cost) best = { seed, cost };
    }
    return best.seed;
  }

  // —— 每日挑战：同一天、同一版题库下人人同题，固定为一人局的熟练难度 ——
  /* 每天用哪一版题库：[从哪天起, 题组数]，按日期从早到晚排。加了题组后在末尾添一行，日期至少写到发布的第二天，当天的题就不会变 */
  const DAILY_BANKS = [['2026-12-30', 18], ['2027-01-01', 21], ['2027-01-02', 24], ['2027-01-03', 28]];
  const dailyBank = (day, table = DAILY_BANKS) => (table.filter(([from]) => from <= day).pop() || table[0])[1];
  const DAILY = 'mid', isDay = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x);
  const dayOf = d => [String(d.getFullYear()).padStart(4, '0'), ...[d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0'))].join('-'); // 按玩家手机上的日期
  const dailySeed = day => A.draw(+day.replace(/-/g, ''), 500, 1e9);
  /* 连续完成了几天，今天还没玩时从昨天往前数。log 是 { 日期: 得分，null 为没玩完 } */
  function streak(log, today) {
    const [y, m, d] = today.split('-').map(Number), done = i => Number.isInteger(log[dayOf(new Date(y, m - 1, d - i))]);
    let n = 0;
    for (let i = done(0) ? 0 : 1; done(i); i++) n++;
    return n;
  }

  // —— 每周主题：一周一个主题，从周一到周日人人同题，一人局的熟练难度。一周用周一的日期来记 ——
  /* 从哪个周一起、前几个主题轮着来。加了主题就在末尾添一行，日期写还没到的周一，已经开始的那几周就不会变 */
  const WEEKS = [['2026-12-28', 8]];
  const utc = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }; // 按日期数天，不受夏令时影响
  const weekOf = d => dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7));
  const weekday = day => (utc(day) + 3) % 7; // 周一为 0
  const isWeek = x => isDay(x) && weekday(x) === 0;
  /* 逢节的几周：周一 → [节日, 指定的主题]。没写主题的照常轮，只是说明里提一句。被换掉的主题这一轮就跳过，后面的次序不变。
     和 WEEKS 一样，只能改还没开始的周。前后两周的主题不要重样，撞上了就把邻近那周也指定成别的，节日留空 */
  const FEASTS = {
    '2026-12-28': ['元旦'], '2027-02-01': ['春节', 'festive'], '2027-04-26': ['劳动节'], '2027-05-31': ['儿童节', 'childhood'],
    '2027-06-07': ['端午', 'festive'], '2027-06-14': ['', 'oldtimes'], '2027-09-13': ['中秋', 'festive'], '2027-09-27': ['国庆', 'trip'], '2028-01-24': ['春节']
  };
  function weekly(week, table = WEEKS, feasts = FEASTS) {
    const [from, n] = table.filter(([x]) => x <= week).pop() || table[0], i = (utc(week) - utc(from)) / 7;
    const [feast = '', id] = feasts[week] || [], theme = THEMES.find(t => t.id === id) || THEMES[((i % n) + n) % n];
    return { theme, feast, deck: theme.id, bank: theme.bank, level: DAILY, seed: A.draw(+week.replace(/-/g, ''), 501, 1e9) };
  }
  const shift = (day, n) => new Date((utc(day) + n) * 864e5).toISOString().slice(0, 10); // 往后数 n 天
  /* 最近几周，不含这一周，近的在前；玩法上线以前的不算 */
  const pastWeeks = (week, n) => Array.from({ length: n }, (_, i) => shift(week, -7 * (i + 1))).filter(x => x >= WEEKS[0][0]);

  const api = { WEEKS, FEASTS, weekOf, isWeek, weekly, shift, weekday, pastWeeks, deckOf, callNames, tidyName, MAX_NAME, DAILY, isDay, dayOf, dailySeed, dailyBank, DAILY_BANKS, streak, LEVELS, LIMITS, PLAYERS, SEATS, isLevel, ownWord, hasRel, isCrowd, relayOrder, size, scores, recap, mistakes, story, code, decode, fresh, SIZE, PASS, MAX, sizeOf, passOf, maxOf, plan, pairPlan, fewPlan, mark, seat, create, act, next, round, roles, actor, view, over, results, total, pack, unpack };
  root.TY = Object.assign(root.TY || {}, { match: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
