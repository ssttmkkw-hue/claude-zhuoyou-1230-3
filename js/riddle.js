/* 图标谜题：把一版线索做成链接和图片，发给朋友猜。没有服务器，整道题都写在链接里。
   一题 = { target, topic, words, snapshot }。words 是六个候选词，空数组表示要自己写答案；topic 是写答案时的范围提示。
   也能把几道连成一组。纯函数，编码在 link.js，界面在 ui-riddle.js。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS, RELS, svg } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const I = T.ideas || require('./ideas.js');
  const J = T.judge || require('./judge.js');
  const { seal, open } = T.link || require('./link.js');
  const QR = T.qr || require('./qr.js');
  const TRIES = 3, MAX = 5, LIMIT = 1500; // MAX：一组最多几道。LIMIT：每道在链接里最多多少字符，更长的不认

  // —— 链接 ——
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const row = ({ target, topic, words, snapshot }) => [target, topic, words, snapshot.map(c => [c.no, c.rel || 0, c.cls, ...c.attrs])];
  /* 链接谁都能改，所以逐项核对，不合规则就返回 null */
  function unrow([target, topic, words, rows]) {
    if (typeof target !== 'string' || J.wordError(target) || !I.isTopic(topic) || !Array.isArray(words) || !Array.isArray(rows)) return null;
    if (words.length && (words.length !== 6 || new Set(words).size !== 6 || !words.includes(target) || words.some(w => typeof w !== 'string' || J.wordError(w)))) return null;
    const groups = Array.from({ length: E.GROUPS }, () => Array(E.SLOTS).fill(null)), seen = new Set();
    for (const [no, rel, cls, ...attrs] of rows) {
      if (![1, 2, 3].includes(no) || seen.has(no) || attrs.length >= E.SLOTS || [cls, ...attrs].some(id => !own(ICONS, id)) || (rel !== 0 && !E.isRel(rel))) return null;
      seen.add(no);
      groups[no - 1] = [cls, ...attrs, null, null, null].slice(0, E.SLOTS).concat(rel || []);
    }
    return E.validate(groups).length ? null : { target, topic, words, snapshot: E.snapshot(groups) };
  }
  const attempt = fn => { try { return fn(); } catch (e) { return null; } }; // 该是数组的地方不是数组，也算读不出来
  const encode = q => seal([1, ...row(q)]);
  const decode = text => attempt(() => { const [v, ...rest] = open(text, LIMIT); return v === 1 ? unrow(rest) : null; });
  /* 一组几道：开头的数字是 2，后面每道一项。只有一道时仍用上面的写法 */
  const encodeSet = list => (list.length === 1 ? encode(list[0]) : seal([2, ...list.map(row)]));
  const unique = list => new Set(list.map(q => J.letters(q.target))).size === list.length;
  const decodeSet = text => attempt(() => {
    const one = decode(text);
    if (one) return [one];
    const [v, ...rows] = open(text, LIMIT * MAX), list = rows.map(unrow);
    return v === 2 && list.length > 1 && list.length <= MAX && list.every(Boolean) && unique(list) ? list : null;
  });

  // —— 攒成一组：存的是每道的链接编码 ——
  function tidy(codes) {
    const out = [];
    (Array.isArray(codes) ? codes : []).forEach(code => { const q = decode(code); if (q && out.length < MAX && unique([...out.map(decode), q])) out.push(code); });
    return out;
  }
  function gather(codes, q) {
    const list = codes.map(decode), code = encode(q);
    if (codes.includes(code)) return { error: '这一道已经在里面了' };
    if (!unique([...list, q])) return { error: `里面已经有一道「${q.target}」了` };
    return codes.length >= MAX ? { error: `一组最多 ${MAX} 道，先拿掉一道` } : { codes: [...codes, code] };
  }

  /* 把第 i 道往前挪一位 */
  const raise = (codes, i) => (i > 0 && i < codes.length ? codes.map((c, k) => (k === i - 1 ? codes[i] : k === i ? codes[i - 1] : c)) : codes);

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

  // —— 一组连着猜：一道一道来，每道第 1、2、3 次猜中得 3、2、1 分 ——
  const run = list => ({ at: 0, plays: list.map(create) }); // at 等于道数时就是看总成绩
  const points = s => (s.end === 'hit' ? TRIES + 1 - s.at : 0);
  const total = r => r.plays.reduce((n, s) => n + points(s), 0);
  const play = (r, s) => ({ ...r, plays: r.plays.map((x, i) => (i === r.at ? s : x)) });
  const next = r => (r.at < r.plays.length && r.plays[r.at].end ? { ...r, at: r.at + 1 } : r);
  /* 存猜过的词，读回来时照着重猜一遍，对不上就从头开始 */
  const pack = (r, code) => ({ code, at: r.at, plays: r.plays.map(s => [s.guesses, s.end === 'open' || (!!s.claimed && s.guesses.length < TRIES), s.claimed ? s.at - 1 : -1]) });
  const unpack = (data, code, list) => attempt(() => {
    if (data.code !== code || data.plays.length !== list.length || !Number.isInteger(data.at) || data.at < 0 || data.at > list.length) return null;
    const plays = list.map((q, i) => {
      const [guesses, opened, claimed] = data.plays[i];
      let s = create(q);
      for (const w of guesses) { const r = guess(s, w); if (r.error) throw new Error(r.error); s = r.state; }
      if (opened === true) s = reveal(s);
      return claimed >= 0 ? claim(s, claimed) : s;
    });
    return plays.every((s, i) => (i < data.at ? s.end : i === data.at || !s.guesses.length && !s.end)) ? { at: data.at, plays } : null;
  });

  // —— 图片：先拼成一张 SVG，再由界面转成 PNG。只有线索和提示，没有谜底 ——
  const W = 720, PAD = 36, xml = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const TINT = { class: '#e4eef0', color: '#fbeee2', shape: '#eceaf6', sense: '#fdf2cf', move: '#e5f1e1', scene: '#f9e6ea' };
  const hint = ({ topic, target, words }) => (words.length ? '六个词里，说的是哪一个？' : `${topic === I.ANY ? '范围不限' : I.label(topic)}，${[...letters(target)].length} 个字。猜猜是什么？`);
  /* link 是猜题的网址，给了就在下面画二维码，装不下则略过。count 是这一组共几道，图上只画第 1 道 */
  function picture(q, { link = '', count = 1 } = {}) {
    const out = [], label = 64, gap = 12, cell = Math.floor((W - 2 * PAD - label - 4 * gap) / 5), text = (x, y, size, t, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${xml(t)}</text>`;
    let y = 136;
    out.push(text(PAD, y + 24, 28, (count > 1 ? '第 1 道：' : '') + hint(q), 'font-weight="600"'));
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
    const code = link ? QR.encode(link) : null;
    if (code) {
      const px = Math.max(4, Math.floor(300 / QR.side(code, 1))), size = QR.side(code, px), x = PAD + size + 24, mid = y + 56 + size / 2;
      out.push(QR.shape(code, PAD, y + 56, px), ...['扫码就能猜', ...(count > 1 ? [`一共 ${count} 道`] : [])].map((t, i) => text(x, mid - 36 + i * 38, 26, t, 'font-weight="600"')), ...['微信里长按', '图片也能扫'].map((t, i) => text(x, mid + 46 + i * 30, 20, t, 'fill="#5a6a72"')));
      y += size + 24;
    }
    const H = y + 56;
    return { code: !!code, width: W, height: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif" fill="#1d2b33"><rect width="${W}" height="${H}" fill="#f4f1e8"/><rect width="${W}" height="104" fill="#1f4e5f"/>${text(PAD, 68, 42, count > 1 ? `图标谜题 · ${count} 道` : '图标谜题', 'fill="#fff" font-weight="700"')}${text(W - PAD, 66, 24, '图标翻译社', 'fill="#fff" text-anchor="end"')}${out.join('')}</svg>` };
  }

  const api = { TRIES, MAX, encode, decode, encodeSet, decodeSet, tidy, gather, raise, run, points, total, play, next, pack, unpack, create, guess, reveal, claim, left, hint, picture };
  root.TY = Object.assign(root.TY || {}, { riddle: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
