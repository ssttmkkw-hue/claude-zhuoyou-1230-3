/* 我的词：玩家自己写的词包，给自由出题、看图抢答、接力翻译和谜题卡片抽用。只存在本机，机器不认识这些词，也不参与算分。
   一包 = { name, words }。名字在出题时当作范围告诉猜的人，写进局面时记作「我的·名字」，见 ideas.js 的 own。纯函数，界面在 ui-packs.js。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const J = T.judge || require('./judge.js');
  const M = T.match || require('./match.js');
  const { seal, open } = T.link || require('./link.js');
  const KEEP = 4, MAX = 60; // 最多几包，每包最多几个词

  /* 从一段文字里拆出词。有换行、逗号、顿号或分号就按它们拆，词里的空格保留；都没有才按空格拆。
     重复的只留一个。long 是太长没收的，over 是超过上限没收的个数 */
  function parse(text) {
    const raw = String(text || ''), hard = /[\n\r,，、;；]/, words = [], long = [], seen = new Set();
    let over = 0;
    raw.split(hard.test(raw) ? /[\n\r,，、;；]+/ : /\s+/).forEach(part => {
      const w = part.normalize('NFKC').replace(/\s+/g, ' ').trim(), key = J.letters(w);
      if (!key || seen.has(key)) return;
      seen.add(key);
      if (J.wordError(w)) long.push(w); else if (words.length >= MAX) over++; else words.push(w);
    });
    return { words, long, over };
  }

  /* 存档里读出来的逐包核对，坏的丢掉，重名的只留第一包 */
  function tidy(list) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach(p => {
      const name = M.tidyName(p && p.name), words = parse(p && Array.isArray(p.words) ? p.words.filter(w => typeof w === 'string').join('\n') + '\n' : '').words;
      if (name && words.length && out.length < KEEP && !out.some(x => x.name === name)) out.push({ name, words });
    });
    return out;
  }

  /* 存一包。at 是正在改的那一包，新建时为 -1。返回 { list } 或 { error } */
  function put(list, at, name, text) {
    const n = M.tidyName(name), { words } = parse(text);
    if (!n) return { error: '先给这包词起个名字' };
    if (list.some((p, i) => i !== at && p.name === n)) return { error: `已经有一包叫「${n}」了` };
    if (!words.length) return { error: '至少写一个词' };
    if (at < 0 && list.length >= KEEP) return { error: `最多存 ${KEEP} 包` };
    const pack = { name: n, words };
    return { list: at < 0 ? [...list, pack] : list.map((p, i) => (i === at ? pack : p)) };
  }

  const listing = words => words.join('\n') + (words.length === 1 ? '\n' : ''); // 放进输入框的写法。只有一个词时多一个换行，词里的空格才不会被当成分隔
  const same = (a, b) => a.name === b.name && a.words.join('\n') === b.words.join('\n');
  /* 发给朋友的链接。读的时候逐项核对，和重新整理一遍的结果不一样就不认 */
  const encode = ({ name, words }) => seal(['pack', name, words]);
  function decode(text) {
    const data = open(text, 8000);
    if (!Array.isArray(data) || data[0] !== 'pack' || !Array.isArray(data[2])) return null;
    const pack = { name: data[1], words: data[2] }, [clean] = tidy([pack]);
    return clean && same(clean, pack) ? clean : null;
  }

  const api = { KEEP, MAX, parse, tidy, put, listing, same, encode, decode };
  root.TY = Object.assign(root.TY || {}, { packs: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
