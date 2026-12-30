/* 谜题的界面：把线索做成图片和链接，攒成一组，猜朋友发来的。编码、拼图和规则在 riddle.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { ideas: I, riddle: R } = T, PROGRESS = 'tubiao-fanyishe:asked';
  T.ui = Object.assign(T.ui || {}, { riddle: app => {
  const { $, esc, make, say, button, names, clueRow, sheet, openSheet, chime, record, keep, store, query, canHover, paint, hintOf, drawHome, dropCode, shareText, holdTaps } = app;
  const page = () => location.origin + location.pathname, online = /^https?:$/.test(location.protocol);

  // —— 发出去 ——
  const pick = v => ({ target: v.target, topic: v.topic || I.ANY, words: v.words, snapshot: v.snapshots[v.snapshots.length - 1] });
  /* 结算页上的入口。每日挑战和每周主题人人同题，发出去会漏题，不给 */
  function buttons(v) {
    if (app.shared || !v.target || !v.snapshots.length) return [];
    const add = button('攒成一组', () => {
      const r = R.gather(record.bundle, pick(v));
      if (r.codes) { record.bundle = r.codes; keep(); }
      bundle(r.error ? `${r.error}。` : `「${v.target}」放进来了。`);
    });
    add.className = 'ask-add';
    const one = button(v.card ? '发给朋友' : '发给朋友猜', () => send([pick(v)]), v.card);
    one.classList.add('ask-btn');
    const box = make('div', { className: 'pair asks' });
    box.append(one, add);
    return [box];
  }
  function ledger(v) {
    const box = make('section');
    box.append(...v.snapshots.flat().map(c => clueRow(c)));
    return [make('p', {}, `谜底是 <strong>${esc(v.target)}</strong>`), say(`朋友打开链接就能猜，最多 ${R.TRIES} 次。朋友会知道：${hintOf(v)}。`), ...buttons(v), box];
  }
  /* 攒着的一组：列出谜底，能拿掉、能调次序，够两道就能一起发 */
  function bundle(note) {
    let list = record.bundle.map(R.decode);
    const box = make('div', { id: 'bundle-box' }), line = say(`${note || ''}${!list.length ? '还没有谜题。打完一题，或做好一张谜题卡片，点「攒成一组」就会放到这里。' : list.length < 2 ? `攒够两道就能连成一组发出去，最多 ${R.MAX} 道。` : `朋友会从第 1 道猜到第 ${list.length} 道，最后看总成绩。`}`);
    line.setAttribute('role', 'status');
    const rows = () => list.map((q, i) => {
      const el = make('div', { className: 'brow' }, `<b>${i + 1}</b><p><strong>${esc(q.target)}</strong><small>${q.snapshot.map(names).join('；')}</small></p>`);
      const off = button('✕', () => { record.bundle = record.bundle.filter((_, k) => k !== i); keep(); drawHome(); bundle(`「${q.target}」拿掉了。`); });
      off.setAttribute('aria-label', `拿掉「${q.target}」`);
      const up = button('↑', () => { // 就地重画，能连着点
        record.bundle = R.raise(record.bundle, i);
        keep();
        list = record.bundle.map(R.decode);
        box.replaceChildren(line, ...rows());
        line.textContent = `「${q.target}」现在是第 ${i} 道。`;
        (box.querySelectorAll('.brow')[i - 1].querySelector('.up') || $('sheet-title')).focus({ preventScroll: true });
      });
      up.className = 'up';
      up.setAttribute('aria-label', `「${q.target}」往前挪一道`);
      el.append(...(i ? [up] : []), off);
      return el;
    });
    box.append(line, ...rows());
    openSheet('攒着的谜题', [box], [['关闭', null, list.length < 2], ...(list.length ? [['清空', () => openSheet('清空这一组？', [say(`${list.length} 道谜题都会拿掉，不能恢复。已经发出去的链接不受影响。`)], [['取消', () => bundle(), true], ['清空', () => { record.bundle = []; keep(); drawHome(); }]])]] : []),
      ...(list.length > 1 ? [['发这一组', () => send(list), true]] : [])]);
  }
  /* 一道或一组，做成图片、二维码和一段带链接的文字 */
  function send(list) {
    const [q] = list, n = list.length, link = `${page()}?ask=${R.encodeSet(list)}`, text = q.snapshot.map(names).join('；');
    const pic = R.picture(q, { link: online ? link : '', count: n });
    shareText([n > 1 ? `我用图标出了 ${n} 道谜题，先看第 1 道：` : '我用图标出了一道谜题：', text, R.hint(q) + (q.words.length ? q.words.join('、') : '')], n > 1 ? `点开来猜全部 ${n} 道：` : '点开来猜，最多三次：', link,
      `图片和文字不会说破谜底。谜底打乱后藏在链接里，猜完才显示。${online && !pic.code ? '内容太多，图上放不下二维码，请把文字也发过去。' : ''}`);
    $('sheet-title').textContent = n > 1 ? `把 ${n} 道谜题发给朋友` : '发给朋友猜';
    const img = make('img', { className: 'card-pic', alt: `谜题图片${pic.code ? '，带二维码' : ''}：${text}` }), note = $('sheet-content').querySelector('[role=status]');
    $('sheet-content').prepend(img);
    const save = button('存图片');
    save.id = 'save-pic';
    save.setAttribute('aria-disabled', 'true');
    $('sheet-actions').lastElementChild.before(save);
    paint(pic).then(c => {
      img.src = c.toDataURL('image/png');
      c.toBlob(blob => {
        const file = new File([blob], '图标谜题.png', { type: 'image/png' });
        save.setAttribute('aria-disabled', 'false');
        save.onclick = async () => {
          if (!canHover && navigator.canShare && navigator.canShare({ files: [file] })) { // 手机上走系统分享，能存相册也能直接发
            try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
          }
          make('a', { href: img.src, download: file.name }).click();
          note.textContent = '图片已交给浏览器下载。没有反应的话，长按上面的图片保存。';
        };
      });
    }).catch(() => { img.remove(); save.remove(); note.textContent = '这个浏览器画不出图片，发文字和链接就行。'; });
  }

  // —— 收到的：关掉弹层还能接着猜。一道的刷新后从头猜；一组的记下猜到哪里，免得白猜 ——
  const code = query.get('ask'), list = R.decodeSet(code), many = !!list && list.length > 1;
  let live = !!list; // 还没猜完
  let r = list && ((many && R.unpack(store(s => JSON.parse(s.getItem(PROGRESS))), code, list)) || R.run(list)); // 猜到哪一步了
  const waiting = () => (!live ? '' : !many ? '猜朋友的谜题' : r.at || r.plays[0].guesses.length ? `接着猜朋友的谜题（第 ${Math.min(r.at + 1, list.length)}/${list.length} 道）` : `猜朋友的 ${list.length} 道谜题`);
  function solve() {
    const box = make('div', { id: 'riddle-box' }), line = make('p', { id: 'riddle-say' });
    line.setAttribute('role', 'status');
    const update = (next, focus) => {
      const moved = next.at !== r.at;
      r = next;
      const done = many ? r.at >= list.length : !!r.plays[0].end;
      if (many) store(s => (done ? s.removeItem(PROGRESS) : s.setItem(PROGRESS, JSON.stringify(R.pack(r, code)))));
      if (done && live) { live = false; dropCode(); }
      drawHome();
      draw();
      if (moved) { holdTaps(); $('sheet-content').scrollTop = 0; }
      if (focus || moved) (moved || r.plays[r.at].end ? $('sheet-title') : $('riddle-pen') || $('sheet-title')).focus();
    };
    const set = (s, focus) => update(R.play(r, s), focus);
    const guess = (word, e) => {
      const got = R.guess(r.plays[r.at], word);
      if (got.error) { line.textContent = got.error; return; }
      set(got.state, !e.detail);
      chime(got.state.end === 'hit' ? 'win' : got.state.end ? 'lose' : 'wrong');
    };
    const reply = text => button('回复朋友', () => shareText([text], '换我出一道？在这里做：', page(), '不含谜底，发到群里也不会漏题。'));
    const mine = () => button('我也出题', () => { sheet.close(); $('card').onclick(); }, true);
    const close = () => button('关闭', () => sheet.close());
    function drawTotal() {
      const sum = R.total(r), full = R.TRIES * list.length;
      $('sheet-title').textContent = `猜完了：${sum} / ${full} 分`;
      line.textContent = `${list.length} 道里猜中 ${r.plays.filter(s => s.end === 'hit').length} 道。第 1、2、3 次猜中得 3、2、1 分。`;
      box.replaceChildren(line, ...r.plays.map((s, i) => make('div', { className: 'brow' }, `<b>${i + 1}</b><p><strong>${esc(s.q.target)}</strong><small>${s.end === 'hit' ? `第 ${s.at} 次猜中` : s.guesses.length ? `猜的是${esc(s.guesses.join('、'))}` : '直接看了谜底'}</small></p><span>${R.points(s)} 分</span>`)));
      $('sheet-actions').replaceChildren(close(), reply(`你的 ${list.length} 道图标谜题，我得了 ${sum}/${full} 分（${r.plays.map(R.points).join(' ')}）。`), mine());
    }
    function draw() {
      if (many && r.at >= list.length) return drawTotal();
      const s = r.plays[r.at], { q } = s, last = s.guesses[s.guesses.length - 1], open = !!s.end, nth = many ? `第 ${r.at + 1}/${list.length} 道` : '';
      $('sheet-title').textContent = !open ? (many ? `朋友的谜题 · ${nth}` : '朋友出了一道图标谜题') : s.end === 'hit' ? `猜中了，是「${q.target}」` : `谜底是「${q.target}」`;
      line.textContent = !open ? (last ? `不是「${last}」${q.words.length ? '' : '，至少写法不一样'}。还能猜 ${R.left(s)} 次。` : R.hint(q) + `最多猜 ${R.TRIES} 次。`)
        : (nth && nth + '。') + (s.end === 'hit' ? `第 ${s.at} 次猜中${many ? `，得 ${R.points(s)} 分` : ''}。` : s.guesses.length ? `你猜的是${s.guesses.map(w => `「${w}」`).join('')}。` : '这次没有猜。');
      const keys = make('div', { className: 'rkeys' });
      if (!open && q.words.length) keys.append(...q.words.map(w => {
        const out = s.guesses.includes(w), b = button(w, e => (out ? undefined : guess(w, e)));
        b.dataset.word = w;
        b.setAttribute('aria-disabled', out);
        if (out) b.setAttribute('aria-label', w + '，已排除');
        return b;
      }));
      if (open && s.end !== 'hit' && !q.words.length) keys.append(...s.guesses.map((w, i) => button(`「${w}」意思一样，算猜中`, () => set(R.claim(s, i), true))));
      const parts = [line, ...q.snapshot.map(c => clueRow(c)), ...(open ? [] : [make('p', { className: 'fine', textContent: q.snapshot.length > 1 ? '第 1 组说谜底本身，其余说和它相关的事物。' : '图标说的是谜底本身。' })]), keys];
      if (!open && !q.words.length) {
        const pen = make('input', { type: 'text', id: 'riddle-pen', placeholder: '写下你的答案', autocomplete: 'off', spellcheck: false });
        pen.setAttribute('aria-label', '你的答案');
        pen.setAttribute('enterkeyhint', 'done');
        pen.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); guess(pen.value, {}); } });
        parts.push(pen);
      }
      box.replaceChildren(...parts);
      const said = s.end === 'hit' ? `你的图标谜题，我第 ${s.at} 次就猜中了！` : s.guesses.length ? `你的图标谜题难住我了，我猜的是${s.guesses.map(w => `「${w}」`).join('')}。` : '你的图标谜题难住我了，直接看了谜底。';
      $('sheet-actions').replaceChildren(...(!open ? [button('看谜底', () => set(R.reveal(s), true)), ...(q.words.length ? [] : [button('就猜这个', e => guess($('riddle-pen').value, e), true)])]
        : many ? [button('先停一停', () => sheet.close()), button(r.at + 1 < list.length ? '下一道' : '看总成绩', () => update(R.next(r)), true)] : [close(), reply(said), mine()]));
    }
    openSheet('', [box], []);
    if (list.some(q => !q.words.length)) sheet.classList.add('high'); // 靠上放，软键盘不挡输入框
    draw();
  }

  return { buttons, ledger, bundle, waiting, solve };
  } });
})(globalThis);
