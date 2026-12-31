/* 自由出题和看图抢答：没人猜中时，给出题者几条怎么改线索的提示。纯函数。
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

  /* v 是出题者的副本。返回最多三条 { kind, text }，具体的在前；至少有一条 */
  function tips(v) {
    const snap = v.snapshots[v.snapshots.length - 1];
    if (!snap || !v.target) return [];
    const last = v.guesses[v.guesses.length - 1], wrong = last && last.word !== J.NOBODY && !v.party ? last.word : null; // 抢答时记的是人，不是猜的词
    const used = snap.flatMap(c => [c.cls, ...c.attrs]), count = used.length + snap.filter(c => c.rel).length, room = v.cap - count;
    const mine = near(v.target), other = wrong ? near(wrong) : [], main = snap[0], subs = snap.slice(1), out = [], add = (kind, text) => out.push({ kind, text });
    const attrsOf = ids => ids.filter(id => ICONS[id].kind === 'attr');

    if (wrong) {
      /* 第 1 组的物类说的是谜底是什么，出题者自己清楚，不怪它 */
      const from = snap.filter(c => c.rel !== 'not').flatMap(c => [...(c.no > 1 ? [c.cls] : []), ...c.attrs].filter(id => other.includes(id) && !mine.includes(id)).map(id => [c.no, id]))[0];
      const { attr, cls } = inBook(wrong) && inBook(v.target) && wrong !== v.target ? A.part(v.target, wrong) : {}, not = attrsOf(other).find(id => !mine.includes(id) && !used.includes(id));
      if (from) add('from', `「${wrong}」多半是第 ${from[0]} 组的「${ICONS[from[1]].name}」引出来的，把它换掉试试。`);
      if (attr && !main.attrs.includes(attr)) add('part', `谜底有「${ICONS[attr].name}」这一点，「${wrong}」没有，用它最分得开。`);
      else if (cls && !subs.some(c => c.cls === cls)) add('part', `谜底和「${ICONS[cls].name}」有关，「${wrong}」没有，加一组相关事物。`);
      else if (not && snap.length < E.GROUPS && room >= 3) add('not', `「${wrong}」会让人想到「${ICONS[not].name}」。谜底要是没有这一点，就在空着的一组放物类加「${ICONS[not].name}」，关系选「不是」。`);
    }
    const idea = mine.filter(id => !used.includes(id) && !other.includes(id) && (ICONS[id].kind === 'attr' || id !== main.cls)).slice(0, 2);
    if (idea.length) add('idea', `${quote(idea)}和谜底沾边，这一版还没用上。`);
    if (room <= 0) add('full', '图标放满了，先点掉最不要紧的一个，再放新的。');
    else {
      const bare = subs.find(c => !c.attrs.length), loose = subs.find(c => !c.rel);
      if (!main.attrs.length) add('main', '第 1 组只有物类，加一个最显眼的特点，例如颜色、形状或动静。');
      if (!subs.length && room > 1) add('sub', '还没用相关事物。想想在哪里见到它、谁会用它、它和什么一起出现，放进第 2 组。');
      if (bare) add('bare', `第 ${bare.no} 组只有「${ICONS[bare.cls].name}」，加个特点，说清是哪一种。`);
      if (loose) add('rel', `第 ${loose.no} 组没写关系，对方不知道它和谜底怎么连。点「＋关系」选一个。`);
    }
    if (!out.length) add('turn', '换个角度：别只说样子，说说它拿来做什么、什么时候会遇到。');
    return out.slice(0, MOST);
  }

  const api = { near, tips };
  root.TY = Object.assign(root.TY || {}, { nudge: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
