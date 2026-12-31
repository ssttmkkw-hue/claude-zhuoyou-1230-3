/* 自由出题和看图抢答没人猜中时、谜题卡片做好之前，给出题者几条怎么改线索的提示，能照做的附上做法。纯函数，做法由界面去做。
   谜底是现写的，词库里多半没有，所以只看三样：字面（词里带着「冰」就和「寒冷」沾边）、碰巧收录的词义、这一版线索缺了什么。
   提示里不写出谜底，只说「谜底」，免得遮住谜底时又露出来；谜底碰巧就是某个图标的名字时除外。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS, ORDER, TAGS } = T.icons || require('./icons.js');
  const { BOOK } = T.words || require('./words.js');
  const E = T.editor || require('./editor.js');
  const J = T.judge || require('./judge.js');
  const A = T.ai || require('./ai.js');
  const MOST = 3;
  const inBook = word => Object.prototype.hasOwnProperty.call(BOOK, word);

  /* 和一个词沾边的图标。词库收录的按词义；没收录的看词里带着哪个近义说法，长的说法优先：有「电影」就不算「电」 */
  function near(word) {
    if (inBook(word)) { const w = BOOK[word]; return [w.cls, ...w.attrs, ...w.also]; }
    const text = J.letters(word), hits = ORDER.flatMap(id => [ICONS[id].name, ...TAGS[id].split(' ')].map((t, i) => ({ id, t, i })).filter(x => text.includes(x.t)));
    return [...new Set(hits.filter(x => !hits.some(y => y.t !== x.t && y.t.includes(x.t))).sort((a, b) => b.t.length - a.t.length || a.i - b.i).map(x => x.id))]; // 近义说法里排得越前越贴切
  }
  const quote = ids => ids.map(id => `「${ICONS[id].name}」`).join('');

  /* v 是出题者的副本，groups 是正在改的草稿，不给就看最近发布的一版。返回最多三条 { kind, text, acts }，具体的在前；至少有一条。
     acts 是点一下就能照做的办法，可以没有：
       { op: 'fill', g, cls, attrs, rel } 往第 g 组放；{ op: 'drop', g, s } 拿掉一个；{ op: 'at', g, s } 选中空格，自己挑；{ op: 'rel', g } 去选关系
     谜题卡片只有一版，做好之前就能看；别的玩法要等发布过一版没猜中 */
  function tips(v, groups) {
    const snap = v.snapshots[v.snapshots.length - 1];
    if (!v.target || (!snap && !v.card)) return [];
    const blank = () => Array(E.SLOTS).fill(null), rows = groups || [1, 2, 3].map(no => { const c = (snap || []).find(x => x.no === no), r = blank(); if (c) { r[0] = c.cls; c.attrs.forEach((id, i) => { r[i + 1] = id; }); if (c.rel) r[E.SLOTS] = c.rel; } return r; });
    const st = E.from(rows, v.cap), cells = rows.map((r, i) => ({ no: i + 1, cls: r[0], attrs: r.slice(1, E.SLOTS).filter(Boolean), rel: r[E.SLOTS] || null }));
    const last = v.guesses[v.guesses.length - 1], wrong = last && last.word !== J.NOBODY && !v.party ? last.word : null; // 抢答时记的是人，不是猜的词
    const used = cells.flatMap(c => [c.cls, ...c.attrs]).filter(Boolean), room = v.cap - E.count(st);
    const mine = near(v.target), other = wrong ? near(wrong) : [], main = cells[0], subs = cells.slice(1).filter(c => c.cls), free = rows.findIndex((r, i) => i && !r.some(Boolean)), out = [];
    const add = (kind, text, ...acts) => out.push({ kind, text, acts: acts.filter(a => a && (a.op !== 'fill' || (a.g >= 0 && !E.fill(st, a.g, a).error))) });
    const attrsOf = ids => ids.filter(id => ICONS[id].kind === 'attr'), hole = c => rows[c.no - 1].findIndex((x, i) => i > 0 && i < E.SLOTS && !x);
    const at = (g, s) => (g >= 0 && s >= 0 && room > 0 ? { op: 'at', g, s } : null);
    /* 相关事物整组放进空着的一组；放不下特点就只放物类 */
    const group = l => { const full = { op: 'fill', g: free, cls: l.cls, attrs: l.attrs.slice(0, 1) }; return room > 1 ? full : { ...full, attrs: [] }; };
    const links = inBook(v.target) ? BOOK[v.target].links : [];

    if (!main.cls) add('start', '第 1 组还没有物类，先选谜底是哪一类。', inBook(v.target) ? { op: 'fill', g: 0, cls: BOOK[v.target].cls } : at(0, 0));
    if (wrong) {
      /* 第 1 组的物类说的是谜底是什么，出题者自己清楚，不怪它；谜底收录过的相关事物本来就对，也不怪 */
      const own = (c, id) => c.no > 1 && links.some(l => l.cls === c.cls && [l.cls, ...l.attrs, ...l.also].includes(id));
      const from = cells.filter(c => c.rel !== 'not').flatMap(c => [...(c.no > 1 && c.cls ? [c.cls] : []), ...c.attrs].filter(id => other.includes(id) && !mine.includes(id) && !own(c, id)).map(id => [c.no, id]))[0];
      const { attr, cls } = inBook(wrong) && inBook(v.target) && wrong !== v.target ? A.part(v.target, wrong) : {}, not = attrsOf(other).find(id => !mine.includes(id) && !used.includes(id));
      if (from) add('from', `「${wrong}」多半是第 ${from[0]} 组的「${ICONS[from[1]].name}」引出来的，把它换掉试试。`, { op: 'drop', g: from[0] - 1, s: rows[from[0] - 1].indexOf(from[1]) });
      if (attr && !main.attrs.includes(attr)) add('part', `谜底有「${ICONS[attr].name}」这一点，「${wrong}」没有，用它最分得开。`, { op: 'fill', g: 0, attrs: [attr] });
      else if (cls && !subs.some(c => c.cls === cls)) add('part', `谜底和「${ICONS[cls].name}」有关，「${wrong}」没有，加一组相关事物。`, group(links.find(l => l.cls === cls) || { cls, attrs: [] }));
      else if (not && free > 0 && room >= 3) add('not', `「${wrong}」会让人想到「${ICONS[not].name}」。谜底要是没有这一点，就在空着的一组放物类加「${ICONS[not].name}」，关系选「不是」。`, main.cls && { op: 'fill', g: free, cls: main.cls, attrs: [not], rel: 'not' });
    }
    const idea = mine.filter(id => !used.includes(id) && !other.includes(id) && (ICONS[id].kind === 'attr' || (id !== main.cls && !(inBook(v.target) && id === BOOK[v.target].cls)))).slice(0, 2);
    if (idea.length) add('idea', `${quote(idea)}和谜底沾边，${snap ? '这一版' : ''}还没用上。`, ...idea.map(id => (ICONS[id].kind === 'attr' ? { op: 'fill', g: 0, attrs: [id] } : { op: 'fill', g: main.cls ? free : 0, cls: id })));
    if (room <= 0) add('full', '图标放满了，先点掉最不要紧的一个，再放新的。');
    else {
      const bare = subs.find(c => !c.attrs.length), loose = subs.find(c => !c.rel);
      if (main.cls && !main.attrs.length) add('main', '第 1 组只有物类，加一个最显眼的特点，例如颜色、形状或动静。', at(0, 1));
      if (main.cls && !subs.length && room > 1) add('sub', '还没用相关事物。想想在哪里见到它、谁会用它、它和什么一起出现，放进第 2 组。', links.length && free > 0 ? group(links[0]) : at(1, 0));
      if (bare) add('bare', `第 ${bare.no} 组只有「${ICONS[bare.cls].name}」，加个特点，说清是哪一种。`, at(bare.no - 1, hole(bare)));
      if (loose) add('rel', `第 ${loose.no} 组没写关系，对方不知道它和谜底怎么连。点「＋关系」选一个。`, { op: 'rel', g: loose.no - 1 });
    }
    if (!out.length) add('turn', '换个角度：别只说样子，说说它拿来做什么、什么时候会遇到。');
    return out.slice(0, MOST);
  }

  /* 说这一类东西时常用的特点，按题库里用到的次数排，常用的在前。只看物类，不看谜底 */
  const FIT = {};
  function fit(cls) {
    if (FIT[cls]) return FIT[cls];
    const n = {}, add = (ids, k) => ids.forEach(id => { n[id] = (n[id] || 0) + k; });
    Object.values(BOOK).forEach(w => [w, ...w.links].filter(x => x.cls === cls).forEach(x => { add(x.attrs, 2); add(x.also, 1); }));
    return (FIT[cls] = ORDER.filter(id => n[id]).sort((a, b) => n[b] - n[a]));
  }

  const api = { near, tips, fit };
  root.TY = Object.assign(root.TY || {}, { nudge: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
