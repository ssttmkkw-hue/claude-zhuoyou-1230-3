/* 图标谜题：把一版线索做成链接和图片，发给朋友猜。没有服务器，整道题都写在链接里。
   一题 = { target, topic, words, snapshot }。words 是六个候选词，空数组表示要自己写答案；topic 是写答案时的范围提示。
   链接里的谜底打乱过，免得一眼看到，但防不住有心拆开的人。纯函数，界面在 app.js。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS, RELS, svg } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const I = T.ideas || require('./ideas.js');
  const J = T.judge || require('./judge.js');
  const TRIES = 3, LIMIT = 1500; // 链接里那一段最长多少字符，更长的不认

  // —— 链接：两字节校验，其后是打乱的 JSON，再转成网址里安全的字符 ——
  const hash = bytes => bytes.reduce((h, b) => (h * 31 + b) % 65521, 7);
  const mask = (bytes, key) => { let k = key; return bytes.map(b => { k = (k * 75 + 74) % 65537; return b ^ (k & 255); }); };
  function encode({ target, topic, words, snapshot }) {
    const body = [...new TextEncoder().encode(JSON.stringify([1, target, topic, words, snapshot.map(c => [c.no, c.rel || 0, c.cls, ...c.attrs])]))], h = hash(body);
    return btoa(String.fromCharCode(h >> 8, h & 255, ...mask(body, h))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /* 读不出来或内容不合规则时返回 null。链接谁都能改，所以逐项核对 */
  function decode(text) {
    try {
      if (typeof text !== 'string' || text.length > LIMIT || !/^[\w-]+$/.test(text)) return null;
      const [a, b, ...rest] = [...atob(text.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0)), h = a * 256 + b, body = mask(rest, h);
      if (hash(body) !== h) return null;
      const [v, target, topic, words, rows] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(body)));
      if (v !== 1 || typeof target !== 'string' || J.wordError(target) || !I.isTopic(topic) || !Array.isArray(words) || !Array.isArray(rows)) return null;
      if (words.length && (words.length !== 6 || new Set(words).size !== 6 || !words.includes(target) || words.some(w => typeof w !== 'string' || J.wordError(w)))) return null;
      const groups = Array.from({ length: E.GROUPS }, () => Array(E.SLOTS).fill(null)), seen = new Set();
      for (const [no, rel, cls, ...attrs] of rows) {
        if (![1, 2, 3].includes(no) || seen.has(no) || attrs.length >= E.SLOTS || [cls, ...attrs].some(id => typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(ICONS, id)) || (rel !== 0 && !E.isRel(rel))) return null;
        seen.add(no);
        groups[no - 1] = [cls, ...attrs, null, null, null].slice(0, E.SLOTS).concat(rel || []);
      }
      if (E.validate(groups).length) return null;
      return { target, topic, words, snapshot: E.snapshot(groups) };
    } catch (e) { return null; }
  }

  // —— 猜：最多三次。写答案的题没有出题者在场，字面不同先算没中，看过谜底后由猜的人自己认定 ——
  const create = q => ({ q, guesses: [], end: null }); // end 是 null、'hit'、'miss'、'open'（直接看谜底）
  const letters = J.letters, fail = (state, error) => ({ state, error });
  function guess(st, text) {
    const { q, guesses } = st, word = String(text || '').normalize('NFKC').replace(/\s+/g, ' ').trim(), error = q.words.length ? '' : J.wordError(word);
    if (st.end) return fail(st, '已经揭晓了');
    if (error) return fail(st, error);
    if (q.words.length && !q.words.includes(word)) return fail(st, '候选词里没有这个词');
    if (guesses.some(w => letters(w) === letters(word))) return fail(st, `「${word}」猜过了，换一个`);
    const list = [...guesses, word], hit = letters(word) === letters(q.target);
    return { state: { ...st, guesses: list, end: hit ? 'hit' : list.length >= TRIES ? 'miss' : null, at: hit ? list.length : 0 } };
  }
  const reveal = st => (st.end ? st : { ...st, end: 'open', at: 0 });
  /* 看过谜底后，认定第 i 次写的其实是同一个意思 */
  const claim = (st, i) => (['miss', 'open'].includes(st.end) && !st.q.words.length && st.guesses[i] ? { ...st, end: 'hit', at: i + 1, claimed: true } : st);
  const left = st => TRIES - st.guesses.length;

  // —— 图片：先拼成一张 SVG，再由界面转成 PNG。只有线索和提示，没有谜底 ——
  const W = 720, PAD = 36, xml = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const TINT = { class: '#e4eef0', color: '#fbeee2', shape: '#eceaf6', sense: '#fdf2cf', move: '#e5f1e1', scene: '#f9e6ea' };
  const hint = ({ topic, target, words }) => (words.length ? '六个词里，说的是哪一个？' : `${topic === I.ANY ? '范围不限' : I.label(topic)}，${[...letters(target)].length} 个字。猜猜是什么？`);
  function picture(q) {
    const out = [], label = 64, gap = 12, cell = Math.floor((W - 2 * PAD - label - 4 * gap) / 5), text = (x, y, size, t, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${xml(t)}</text>`;
    let y = 136;
    out.push(text(PAD, y + 24, 28, hint(q), 'font-weight="600"'));
    y += 56;
    q.snapshot.forEach(c => {
      out.push(text(PAD, y + 62, 34, c.no, 'fill="#1f4e5f" font-weight="700"'), text(PAD, y + 92, 20, c.no > 1 ? '相关' : '谜底', 'fill="#5a6a72"'));
      [...(c.rel ? [c.rel] : []), c.cls, ...c.attrs].forEach((id, i) => {
        const x = PAD + label + i * (cell + gap), rel = !ICONS[id], size = cell - 44;
        out.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell + 16}" rx="${rel ? 40 : 16}" fill="${rel ? '#fffdf7' : TINT[ICONS[id].cat]}" stroke="${rel ? '#b8430f' : '#cfc9b8'}" stroke-width="2.5"/>`,
          `<g color="${rel ? '#b8430f' : '#1d2b33'}">${svg(id).replace('<svg ', `<svg x="${x + 22}" y="${y + 10}" width="${size}" height="${size}" `)}</g>`,
          text(x + cell / 2, y + cell, 22, (ICONS[id] || RELS[id]).name, 'text-anchor="middle"'));
      });
      y += cell + 36;
    });
    if (q.words.length) {
      const w = (W - 2 * PAD - 2 * gap) / 3;
      q.words.forEach((t, i) => {
        const x = PAD + (i % 3) * (w + gap), top = y + Math.floor(i / 3) * 76;
        out.push(`<rect x="${x}" y="${top}" width="${w}" height="64" rx="14" fill="#fffdf7" stroke="#cfc9b8" stroke-width="2.5"/>`, text(x + w / 2, top + 42, 28, t, 'text-anchor="middle"'));
      });
      y += 164;
    }
    out.push(text(PAD, y + 22, 20, q.snapshot.length > 1 ? '第 1 排说谜底本身，下面说和它相关的事物。' : '图标说的是谜底本身。', 'fill="#5a6a72"'));
    const H = y + 56;
    return { width: W, height: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif" fill="#1d2b33"><rect width="${W}" height="${H}" fill="#f4f1e8"/><rect width="${W}" height="104" fill="#1f4e5f"/>${text(PAD, 68, 42, '图标谜题', 'fill="#fff" font-weight="700"')}${text(W - PAD, 66, 24, '图标翻译社', 'fill="#fff" text-anchor="end"')}${out.join('')}</svg>` };
  }

  const api = { TRIES, encode, decode, create, guess, reveal, claim, left, hint, picture };
  root.TY = Object.assign(root.TY || {}, { riddle: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
