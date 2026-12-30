/* 我的词的界面：列出、改写、发给朋友、收下朋友发来的。规则和链接编码在 packs.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { judge: J, packs: K, qr: QR } = T;
  T.ui = Object.assign(T.ui || {}, { packs: app => {
  const { $, esc, make, say, button, sheet, openSheet, toast, record, keep, query, paint, drawHome, dropCode, shareText } = app;
  const online = /^https?:$/.test(location.protocol);

  function store(list) {
    record.packs = list;
    if (!keep()) toast('存不下，关掉网页后就会丢失');
    drawHome();
  }
  function list() {
    const box = make('div', { className: 'decks' });
    box.append(...record.packs.map((p, i) => {
      const b = make('button', { type: 'button', onclick: () => edit(i) }, `<strong>${esc(p.name)}</strong><small>${p.words.length} 个词：${esc(p.words.slice(0, 4).join('、'))}${p.words.length > 4 ? '……' : ''}</small>`);
      b.dataset.pack = i;
      return b;
    }));
    openSheet('我的词', [say('把你们都熟的词写成一包，例如同事的名字、一起看过的剧。写谜底时选中它，就从里面抽。两人的自由出题、聚会玩法和谜题卡片都能用。'), box, make('p', { className: 'fine', textContent: `只保存在当前浏览器里。${record.packs.length ? '点一包可以改，也可以发给朋友。' : ''}词包的名字会告诉猜的人。` })],
      [['关闭', null, !!record.packs.length], ...(record.packs.length < K.KEEP ? [['新写一包', () => edit(-1), !record.packs.length]] : [])]);
  }
  function edit(at) {
    const old = record.packs[at] || { name: '', words: [] };
    const name = nameBox(old.name), pen = make('textarea', { id: 'pack-words', value: K.listing(old.words), placeholder: '一行一个词，也可以用逗号或顿号隔开', spellcheck: false }), note = make('p', { className: 'fine' });
    pen.setAttribute('aria-label', '这一包里的词');
    note.setAttribute('role', 'status');
    const count = () => { const { words, long, over } = K.parse(pen.value); note.textContent = `收下 ${words.length} 个词` + (long.length ? `，${long.length} 个超过 ${J.MAX_WORD} 个字没收：${long[0].slice(0, 8)}……` : '') + (over ? `，每包最多 ${K.MAX} 个，多出 ${over} 个` : '') + '。'; };
    const save = then => () => {
      const r = K.put(record.packs, at, name.value, pen.value);
      if (r.error) { note.textContent = r.error; return; }
      store(r.list);
      then();
    };
    pen.oninput = count;
    count();
    const give = at < 0 ? [] : [button('保存并发给朋友', save(() => send(record.packs[at])))];
    give.forEach(b => { b.id = 'pack-send'; });
    openSheet(at < 0 ? '新写一包' : '改这一包', [name, pen, note, ...give], [['返回', list], ...(at < 0 ? [] : [['删除', () => openSheet(`删掉「${old.name}」？`, [say('这一包的词都会删掉，不能恢复。')], [['取消', () => edit(at), true], ['删掉', () => { store(record.packs.filter((_, i) => i !== at)); list(); }]])]])]);
    const ok = button('保存', save(list), true);
    ok.id = 'pack-save';
    $('sheet-actions').append(ok);
    sheet.classList.add('high');
  }
  function nameBox(value) {
    const el = make('input', { type: 'text', id: 'pack-name', value, placeholder: '名字，最多四个字', maxLength: 12, autocomplete: 'off', spellcheck: false });
    el.setAttribute('aria-label', '词包的名字');
    return el;
  }

  /* 发给朋友：整包词都写在链接里。人在旁边就直接扫码 */
  function send(p) {
    const link = `${location.origin + location.pathname}?pack=${K.encode(p)}`, code = online ? QR.encode(link) : null;
    shareText([`图标翻译社的词包「${p.name}」，${p.words.length} 个词。`], '点开就能收下，出题时从里面抽：', link, `这一包的词都在链接里，收到的人都能看见。${code ? '朋友在旁边的话，直接扫上面的码。' : online ? '词太多，放不进二维码，发链接就行。' : ''}`);
    if (!code) return;
    const img = make('img', { className: 'card-pic qr-pic', alt: `词包「${p.name}」的二维码` });
    $('sheet-content').prepend(img);
    paint(QR.picture(code, 8)).then(c => { img.src = c.toDataURL('image/png'); }).catch(() => img.remove());
  }

  // —— 朋友发来的一包：先看清有什么，再决定收不收 ——
  let gift = K.decode(query.get('pack'));
  const settle = () => { gift = null; dropCode(); drawHome(); };
  function receive() {
    const { words } = gift, have = record.packs.some(p => K.same(p, gift));
    const body = [make('p', { className: 'gift-words', textContent: words.join('、') })];
    if (have) {
      openSheet(`朋友的词包「${gift.name}」`, [say(`${words.length} 个词，你已经收过了。`), ...body], [['好', null, true]]);
      return settle();
    }
    const name = nameBox(gift.name), note = say(''), swaps = make('div', { className: 'decks swaps' });
    note.setAttribute('role', 'status');
    const take = at => {
      const r = K.put(record.packs, at, name.value, K.listing(words));
      if (r.error) { draw(r.error + '。'); return; }
      store(r.list);
      settle();
      list();
      toast('收下了，写谜底时就能选');
    };
    const full = () => record.packs.length >= K.KEEP;
    /* 存满了，或名字撞了，才列出能换掉的 */
    function draw(error = '') {
      const now = name.value.trim(), swap = record.packs.map((p, i) => [p, i]).filter(([p]) => full() || p.name === now);
      note.textContent = error || (full() ? `你已经存满 ${K.KEEP} 包，要收下得换掉一包。` : swap.length ? '你也有一包叫这个名字。改个名字，或者换掉原来那包。' : '名字可以改。写谜底时选中它，就从里面抽词。');
      swaps.replaceChildren(...swap.map(([p, i]) => { const b = make('button', { type: 'button', onclick: () => take(i) }, `<strong>换掉「${esc(p.name)}」</strong><small>会删掉 ${p.words.length} 个词</small>`); b.dataset.swap = i; return b; }));
    }
    name.oninput = () => draw();
    draw();
    openSheet('朋友发来一包词', [say(`${words.length} 个词：`), ...body, name, note, swaps], [['不要', settle], ['先放着', null]]);
    if (!full()) { const ok = button('收下', () => take(-1), true); ok.id = 'pack-take'; $('sheet-actions').append(ok); }
    sheet.classList.add('high');
  }

  return { list, receive, waiting: () => !!gift };
  } });
})(globalThis);
