/* 界面层：把编辑器状态画到页面，处理触控。 */
(function () {
  'use strict';
  const { icons: { CATS, ICONS, RELS, ORDER, TAGS, svg }, words: { BOOK, GROUPS, DECKS }, ideas: I, editor: E, judge: J, ai: A, match: M, lesson: L, profile: P, quiz: Q, packs: K, riddle: R } = globalThis.TY;
  const $ = id => document.getElementById(id);
  const LONG_PRESS = 450, MOVE_LIMIT = 10, SWITCH_GUARD = 350;

  // 首局种子：网址加 ?seed=数字 可重现；其余随机。?six=口令 是朋友发来的同一套六题
  const query = new URLSearchParams(location.search), asked = query.get('seed');
  let invite = M.decode(query.get('six'));
  let riddle = R.decode(query.get('ask')); // 朋友发来的一道谜题，揭晓后清掉
  let solving = null; // 猜到哪一步了，关掉弹层再打开时接着猜
  let nextSeed = /^\d{1,9}$/.test(asked || '') ? +asked : null;
  const deckFor = mode => (mode === 'solo' || mode === 'duo' ? record.deck : 'all'); // 题包只管从题库选词的模式
  const PAIRS = 8 * M.SIZE, usedFor = mode => (mode === 'pair' ? record.pairs : record.recent);
  const newSeed = mode => { const s = nextSeed === null ? M.fresh(usedFor(mode), Math.random, 60, mode, deckFor(mode)) : nextSeed; nextSeed = null; return s; };

  let match = null; // 含谜底，只交给 M 的函数；界面一律经 M.view 取数
  let screen = 'home', choice = null;
  let st = E.create(), tab = 'class', infoMode = false, veiled = false;
  let guardUntil = 0; // 类别自动切换后短暂忽略图标点击，防止双击误放
  let screenGuard = 0; // 换屏或弹层刚出现时忽略按钮点击，防止双击穿透到新按钮

  const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`); // 玩家自己写的词拼进 HTML 前先转义
  const make = (tag, props, html) => {
    const el = Object.assign(document.createElement(tag), props);
    if (html !== undefined) el.innerHTML = html;
    return el;
  };

  const say = t => make('p', { textContent: t });

  // —— 提示与弹层 ——
  let toastTimer;
  function toast(msg) {
    $('toast').textContent = msg;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2200);
  }
  // 收起时清掉文字，免得读屏软件浏览到过时的提示
  function hideToast() { clearTimeout(toastTimer); $('toast').classList.remove('on'); $('toast').textContent = ''; }
  const speak = msg => { $('speech').textContent = msg; }; // 只念给读屏软件听，画面上已经看得到
  const names = c => [...(c.rel ? [RELS[c.rel].name] : []), ...[c.cls, ...c.attrs].map(id => ICONS[id].name)].join('，');

  const sheet = $('sheet');
  function openSheet(title, content, actions) {
    sheet.classList.remove('high');
    $('sheet-title').textContent = title;
    $('sheet-content').replaceChildren(...content);
    $('sheet-actions').replaceChildren(...actions.map(([label, fn, primary]) =>
      make('button', { type: 'button', textContent: label, className: primary ? 'primary' : '', onclick: () => { sheet.close(); if (fn) fn(); } })));
    if (!sheet.open) sheet.showModal();
    screenGuard = performance.now() + SWITCH_GUARD;
    $('sheet-title').focus();
  }
  // 关闭后清空内容，避免上一位的线索留在页面里
  sheet.addEventListener('close', () => { if (!sheet.open) ['sheet-title', 'sheet-content', 'sheet-actions'].forEach(id => $(id).replaceChildren()); });
  let downOnBackdrop = false;
  sheet.addEventListener('pointerdown', e => { downOnBackdrop = e.target === sheet; });
  sheet.addEventListener('click', e => { if (e.target === sheet && downOnBackdrop) sheet.close(); });

  function showMeaning(id, fromPalette) {
    setInfo(false);
    const icon = ICONS[id];
    const actions = [['关闭', null, true]];
    if (fromPalette && !E.whyNot(st, id)) actions.unshift([`放入第 ${E.resolve(st, id).g + 1} 组`, () => putIcon(id)]);
    openSheet(icon.name, [
      make('div', { className: 'zoom' }, svg(id)),
      make('p', { textContent: icon.kind === 'class' ? '物类图标，说明这一组讲的是什么。' : '属性图标，形容同组的物类。' }),
      make('ul', {}, icon.mean.map(m => `<li>${m}</li>`).join('')),
      ...(fromPalette && mixed(id) ? [make('p', { className: 'mixed', textContent: `认图标时，它被看成过「${mixed(id)}」。对方也可能看错。` })] : [])
    ], actions);
  }

  /* 这台手机上认图标时，最近一次把它看成了谁 */
  const mixed = id => { const as = Q.mixed(record.seen, id); return as && Q.ALL[as].name; };

  function setInfo(on) {
    infoMode = on;
    $('info').setAttribute('aria-pressed', on);
    $('app').classList.toggle('info', on);
  }

  // —— 编辑 ——
  function act(result, done) {
    if (result.error) return toast(result.error);
    st = result.state;
    followSlot();
    render();
    speak(done ? `${done}，共 ${E.count(st)} 个图标` : '');
    save();
  }
  function putIcon(id) {
    const at = E.resolve(st, id);
    act(E.place(st, id), at.error ? '' : `${ICONS[id].name}放入第 ${at.g + 1} 组`);
  }
  function followSlot() {
    if (!st.active) return;
    const wantClass = E.slotKind(st.active.s) === 'class';
    if (wantClass === (tab === 'class')) return;
    tab = wantClass ? 'class' : 'color';
    guardUntil = performance.now() + SWITCH_GUARD;
    drawGrid();
  }

  function tapSlot(g, s) {
    const id = st.groups[g][s];
    if (infoMode) return id ? showMeaning(id, false) : toast('空格没有词义，点一个图标');
    if (id) act(E.remove(st, g, s), `已从第 ${g + 1} 组移除${ICONS[id].name}`);
    else act(E.select(st, g, s));
  }
  function tapIcon(id) {
    if (performance.now() < guardUntil) return;
    if (infoMode) return showMeaning(id, true);
    putIcon(id);
  }

  // —— 关系：谜底和相关事物怎么连，默契挑战没有 ——
  const relRow = r => `<span class="rel-line">${svg(r.id)}<span><strong>${r.name}</strong>${r.mean}<small>例：${r.eg}</small></span></span>`;
  function pickRel(g) {
    const now = st.groups[g][E.SLOTS] || null, put = id => { sheet.close(); act(E.relate(st, g, id), id ? `第 ${g + 1} 组写上关系：${RELS[id].name}` : `已去掉第 ${g + 1} 组的关系`); };
    const box = make('div', { className: 'rels' });
    box.append(...Object.values(RELS).map(r => {
      const b = make('button', { type: 'button', onclick: () => put(r.id) }, relRow(r));
      b.dataset.rel = r.id;
      b.setAttribute('aria-pressed', r.id === now);
      return b;
    }));
    openSheet(`谜底和第 ${g + 1} 组是什么关系？`, [make('p', { textContent: '可以不写，写了算一个图标。' + (solo() ? 'AI 也认：说对加 1 分，不对不扣。' : '') }), box], [['关闭', null, true], ...(now ? [['去掉关系', () => put(null)]] : [])]);
  }
  const showRel = id => openSheet(`关系：${RELS[id].name}`, [make('div', { className: 'zoom' }, svg(id)), make('p', { textContent: `${RELS[id].mean}。例如 ${RELS[id].eg}。` })], [['关闭', null, true]]);

  /* 电脑上鼠标停在图标上就显示词义；手机用长按 */
  const canHover = matchMedia('(hover: hover)').matches, tip = (el, id) => { if (canHover) el.title = id ? ICONS[id].mean.join('；') : ''; };

  // —— 拖动已放的图标换格子：点按仍是移除，移动超过门槛才算拖 ——
  let drag = null; // { from: {g,s}, x, y, ghost }
  const cellAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY), b = el && el.closest('.slot'); return b && { b, g: +b.dataset.g, s: +b.dataset.s }; };
  const clearOver = () => cells.flat().forEach(b => b.classList.remove('over'));
  function endDrag() {
    if (drag && drag.ghost) { drag.ghost.remove(); clearOver(); }
    drag = null;
  }
  document.addEventListener('pointermove', e => {
    if (!drag || !e.isPrimary) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= MOVE_LIMIT) return;
      drag.ghost = make('div', { className: 'ghost' }, svg(st.groups[drag.from.g][drag.from.s]));
      document.body.append(drag.ghost);
    }
    drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    clearOver();
    const to = cellAt(e);
    if (to && !E.move(st, drag.from, to).error) to.b.classList.add('over');
  }, true);
  document.addEventListener('pointerup', e => {
    if (!drag || !drag.ghost) return endDrag();
    const { from } = drag, to = cellAt(e), id = st.groups[from.g][from.s];
    endDrag();
    swallow = true; // 松手时浏览器补发的点击不算移除
    if (to && (to.g !== from.g || to.s !== from.s)) act(E.move(st, from, to), `${ICONS[id].name}移到第 ${to.g + 1} 组`);
  }, true);
  document.addEventListener('pointercancel', endDrag, true);
  // 拖动时不让浏览器当成滑动，否则松手后的下一次点按会被它吞掉
  document.addEventListener('touchmove', e => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });

  // —— 长按看词义：移动、取消或抬手都会中止，触发后吞掉随后的点击 ——
  let press = null, swallow = false;
  const endPress = () => { if (press) clearTimeout(press.timer); press = null; };
  document.addEventListener('pointerdown', e => {
    endPress();
    swallow = false;
    const el = e.target.closest && e.target.closest('[data-icon]');
    if (!el || !e.isPrimary || e.button) return;
    if (el.matches('.slot.full') && !infoMode) drag = { from: { g: +el.dataset.g, s: +el.dataset.s }, x: e.clientX, y: e.clientY, ghost: null };
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
      press = null; swallow = true; endDrag();
      showMeaning(el.dataset.icon, $('grid').contains(el));
    }, LONG_PRESS) };
  }, true);
  document.addEventListener('pointermove', e => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_LIMIT) endPress();
  }, true);
  ['pointerup', 'pointercancel', 'scroll'].forEach(t => document.addEventListener(t, endPress, true));
  document.addEventListener('click', e => {
    if (e.detail && performance.now() < screenGuard && e.target.closest('button')) swallow = true;
    if (!swallow) return;
    swallow = false;
    if (e.detail) { e.preventDefault(); e.stopPropagation(); } // 键盘触发的点击 detail 为 0，不吞
  }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-icon]')) e.preventDefault(); });
  document.addEventListener('keydown', e => {
    const el = e.target.closest && e.target.closest('[data-icon]');
    if (el && e.key.toLowerCase() === 'i' && !e.ctrlKey && !e.metaKey) showMeaning(el.dataset.icon, $('grid').contains(el));
  });

  // —— 绘制 ——
  const cells = [], relButtons = [];
  for (let g = 0; g < E.GROUPS; g++) {
    const row = make('div', { className: 'row' }, `<b aria-hidden="true">${g + 1}<small>${g ? '相关' : '谜底'}</small></b>`);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `第 ${g + 1} 组，${g ? '相关事物' : '谜底本身'}`);
    cells.push(Array.from({ length: E.SLOTS }, (_, s) => {
      const b = make('button', { type: 'button', className: 'slot' + (s ? '' : ' cls'), onclick: () => tapSlot(g, s) });
      Object.assign(b.dataset, { g, s });
      row.append(b);
      return b;
    }));
    if (g) {
      const b = relButtons[g] = make('button', { type: 'button', className: 'rel', onclick: () => pickRel(g) });
      row.firstElementChild.after(b);
    }
    $('slots').append(row);
  }
  const tabButtons = CATS.map(c => {
    const b = make('button', { type: 'button', textContent: c.name, onclick: () => { tab = c.id; drawGrid(); render(); } });
    $('tabs').append(b);
    return b;
  });

  function drawGrid() {
    const held = $('grid').contains(document.activeElement); // 换类别会换掉整排按钮，焦点要接住
    $('grid').replaceChildren(...ORDER.filter(id => ICONS[id].cat === tab).map(id => {
      const b = make('button', { type: 'button', onclick: () => tapIcon(id) }, svg(id) + `<span>${ICONS[id].name}</span>` + (mixed(id) ? '<i aria-hidden="true">？</i>' : ''));
      if (mixed(id)) b.setAttribute('aria-label', `${ICONS[id].name}，被看成过${mixed(id)}`);
      b.dataset.icon = id;
      b.dataset.cat = ICONS[id].cat;
      tip(b, id);
      return b;
    }));
    $('grid').scrollTop = 0;
    if (held) $('grid').firstElementChild.focus();
  }

  function render() {
    // 非编辑画面不渲染谜底与草稿
    const editing = screen === 'edit', twin = editing && match.mode === 'pair', v = editing ? M.view(match, 'author') : null;
    const groups = editing ? st.groups : E.create().groups;
    $('target').textContent = !editing ? '' : veiled ? '已遮住' : v.target;
    $('target').classList.toggle('long', $('target').textContent.length > 4);
    const own = editing && (!!v.free || !!v.relay), party = editing && match.mode === 'party', rel = editing && M.hasRel(match);
    $('words').hidden = own || twin;
    $('free-note').hidden = !own && !twin;
    $('free-hint').textContent = twin ? `两人看到的是同一个词（${v.topic}）。想想${NAME[M.roles(match)[M.seat(match) === 'author' ? 'guesser' : 'author']]}会选哪三个图标。` : !own ? '' : v.relay ? relayHint(v) : party ? (v.guesses.length ? `已经给过 ${v.guesses.length} 版，还没人猜中` : `大家会知道：${hintOf(v)}`) : v.guesses.length ? `不是：${v.guesses.map(x => x.word).join('、')}` : `${v.card ? '朋友' : '对方'}会知道：${hintOf(v)}`;
    $('rewrite').textContent = editing && v.relay ? '换个词' : '换谜底';
    $('rewrite').hidden = !own || v.snapshots.length > 0 || v.step > 0;
    $('left').textContent = twin ? '同一个词' : editing && v.relay ? `第 ${v.step + 1} 棒` : editing && v.card ? '谜底' : editing ? `谜底 · 剩 ${v.left} 次` : '';
    if (twin) $('edit-title').setAttribute('aria-label', `要配图的词，${$('target').textContent}`);
    else if (editing && v.relay) $('edit-title').setAttribute('aria-label', `第 ${v.step + 1} 棒，要配图的词，${$('target').textContent}`);
    else if (editing) $('edit-title').setAttribute('aria-label', `谜底，${$('target').textContent}` + (v.card ? '' : `，还能猜 ${v.left} 次`));
    else $('edit-title').removeAttribute('aria-label');
    $('veil').textContent = veiled ? '显示' : '遮住';
    $('veil').setAttribute('aria-pressed', veiled);
    $('words').replaceChildren(...(editing ? v.words : []).map(w => {
      const out = v.guesses.some(x => x.word === w);
      const li = make('li', { textContent: w, className: out ? 'out' : '' });
      if (out) li.setAttribute('aria-label', w + '，已排除');
      return li;
    }));

    cells.forEach((row, g) => row.forEach((b, s) => {
      const id = groups[g][s], kind = s ? '属性' : '物类';
      const on = !!st.active && st.active.g === g && st.active.s === s;
      b.innerHTML = id ? svg(id) + `<span>${ICONS[id].name}</span>` : `<span>${on ? '选' : '＋'}${kind}</span>`;
      b.classList.toggle('full', !!id);
      b.classList.toggle('drop', !!id && id !== b.dataset.icon); // 刚放上的图标落下来
      if (id) { b.dataset.icon = id; b.dataset.cat = ICONS[id].cat; } else { delete b.dataset.icon; delete b.dataset.cat; }
      tip(b, id);
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', `第 ${g + 1} 组${kind}${s || ''}，${id ? ICONS[id].name + '，点按移除' : '空'}`);
    }));
    $('slots').classList.toggle('with-rel', rel);
    relButtons.forEach((b, g) => {
      const id = groups[g][E.SLOTS];
      b.hidden = !rel;
      b.innerHTML = id ? `${svg(id)}<span>${g + 1} ${RELS[id].name}</span>` : `<span>${g + 1} 相关</span><span>＋关系</span>`;
      b.classList.toggle('full', !!id);
      b.setAttribute('aria-label', `第 ${g + 1} 组的关系，${id ? RELS[id].name : '没写'}，点按选择`);
    });
    tabButtons.forEach((b, i) => b.setAttribute('aria-pressed', CATS[i].id === tab));
    $('grid').querySelectorAll('button').forEach(b => b.setAttribute('aria-disabled', !!E.whyNot(st, b.dataset.icon)));
    const same = editing && v.lastGroups && !E.changed(v.lastGroups, st.groups); // 与上一版相同，还不能发布
    $('hint').textContent = !editing ? '' : twin ? twinHint() : v.few ? fewHint() : same ? (E.count(st) >= st.max ? '图标已放满，先点掉一个再换' : where(v)) : E.advice(st);
    $('undo').setAttribute('aria-disabled', !st.past.length);
    $('redo').setAttribute('aria-disabled', !st.future.length);
    $('check').setAttribute('aria-disabled', editing && J.publishErrors(st.groups, v.lastGroups, st.max, rel).length > 0); // 原因就写在上面那句提示里
    $('check').textContent = `${twin ? '配好' : editing && v.card ? '做好' : '发布'} ${E.count(st)}/${st.max}`;
  }
  /* 最少图标的下一步提示 */
  const fewHint = () => (E.validate(st.groups).length ? E.advice(st) : E.count(st) < st.max ? '再放一个：一个属性，或一样相关事物' : 'AI 有把握才会猜，分不清就白用一次');
  const relayHint = v => (v.step ? `这是${NAME[v.relay[v.step - 1]]}看图写下的词。照它配图就好，对不对先别问。` : `下一棒${NAME[v.relay[1]]}只看得到图标，看不到这个词。`);
  /* 猜错后还没动手时，指出哪几组分不开谜底和刚才猜的词。自由出题没有词库可查 */
  function where(v) {
    const wrong = v.guesses[v.guesses.length - 1], list = v.free || !wrong ? [] : A.blur(v.target, wrong.word, v.snapshots[v.snapshots.length - 1], ofAi() ? match.taught : {});
    return list.length ? `第 ${list.join('、')} 组也像「${wrong.word}」，改一处分开` : '和上一版还一样，先改一处';
  }
  function twinHint() {
    const rest = st.max - E.count(st);
    if (E.validate(st.groups).length || !rest) return rest ? E.advice(st) : E.validate(st.groups).length ? '还有一组缺物类，点掉一个图标再补' : '三个都放好了，可以交卷';
    return `还能放 ${rest} 个：再加属性，或点第 2 组加相关事物`;
  }

  // —— 按钮 ——
  $('undo').onclick = () => act(E.undo(st), '已撤销');
  $('redo').onclick = () => act(E.redo(st), '已重做');
  const clearButton = () => make('button', { type: 'button', id: 'clear', textContent: '清空这一版图标', onclick: () => { sheet.close(); act(E.clear(st)); if (!E.count(st) && st.past.length) toast('已清空，可撤销'); } });

  // —— 找图标：按意思查，没写字时列出最近用过的 ——
  const USED = 12;
  /* 名称对上的在前，其次是词义和近义说法 */
  function search(q) {
    const rank = id => (ICONS[id].name.includes(q) ? 0 : TAGS[id].split(' ').some(t => t.includes(q) || q.includes(t)) ? 1 : ICONS[id].mean.some(m => m.includes(q)) ? 2 : 9);
    return ORDER.map(id => [rank(id), id]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  $('find').onclick = () => {
    setInfo(false);
    const pen = make('input', { type: 'text', id: 'find-pen', placeholder: '想表达什么？例如 冰、开心', maxLength: 8, autocomplete: 'off', spellcheck: false }), note = make('p', { className: 'fine' }), box = make('div', { className: 'found' });
    pen.setAttribute('aria-label', '按意思找图标');
    pen.setAttribute('enterkeyhint', 'search');
    note.setAttribute('role', 'status');
    let list = [];
    const put = id => { sheet.close(); putIcon(id); };
    const draw = () => {
      const q = pen.value.trim();
      list = q ? search(q) : record.used;
      note.textContent = q ? (list.length ? `找到 ${list.length} 个，点一下就放进去` : '没找到，换个近一点的说法') : list.length ? '最近用过的' : '发布过的图标会记在这里，下次好找。';
      box.replaceChildren(...list.map(id => {
        const b = make('button', { type: 'button', onclick: () => put(id) }, `${svg(id)}<span>${ICONS[id].name}</span>`);
        b.dataset.found = id;
        b.dataset.cat = ICONS[id].cat;
        b.setAttribute('aria-disabled', !!E.whyNot(st, id));
        return b;
      }));
    };
    pen.oninput = draw;
    pen.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (pen.value.trim() && list.length) put(list[0]); } });
    draw();
    openSheet('找图标', [pen, note, box], [['关闭', null]]);
    sheet.classList.add('high');
    if (canHover || !record.used.length) pen.focus();
  };
  $('info').onclick = () => { setInfo(!infoMode); if (infoMode) toast('点任意图标看词义'); };
  $('veil').onclick = () => { veiled = !veiled; render(); };

  /* same：要标出来的图标，默契挑战用来显示两人选得一样的 */
  function clueRow(c, same) {
    const hit = id => Array.isArray(same) && same.includes(`${c.no}:${id}`);
    const row = make('div', { className: 'clue' },
      `<b>${c.no}</b>` + (c.rel ? `<figure class="rel">${svg(c.rel)}<figcaption>${RELS[c.rel].name}</figcaption></figure>` : '') +
      [c.cls, ...c.attrs].map(id => `<figure class="${hit(id) ? 'same' : ''}">${svg(id)}<figcaption>${hit(id) ? '✓' : ''}${ICONS[id].name}</figcaption></figure>`).join(''));
    row.setAttribute('role', 'img'); // 整组念成一句，不逐个停顿
    row.setAttribute('aria-label', `第 ${c.no} 组：${names(c)}` + ([c.cls, ...c.attrs].some(hit) ? `，其中一样的是${[c.cls, ...c.attrs].filter(hit).map(id => ICONS[id].name).join('、')}` : ''));
    return row;
  }

  const anyName = id => (ICONS[id] || RELS[id]).name;
  /* 比上一版加了什么、去掉什么，一句话；没有就返回空串 */
  const changeText = (list, word) => (list.length ? `${word}：${list.map(x => `第 ${x.no} 组「${anyName(x.id)}」`).join('、')}` : '');

  $('check').onclick = () => {
    const { lastGroups, cap } = M.view(match, 'author'), errors = J.publishErrors(st.groups, lastGroups, cap, M.hasRel(match));
    if (errors.length) {
      return toast(errors[0]);
    }
    const send = ticket(M.seat(match)), groups = st.groups;
    if (record.quick) return send({ type: 'publish', groups });
    if (match.mode === 'pair') {
      const less = E.count(st) < cap ? `还可以再放 ${cap - E.count(st)} 个，多放才有机会多对上。` : '';
      return openSheet('就配这几个？', [make('p', { textContent: `${less}确定后不能再改。${M.seat(match) === 'guesser' ? '接着就公布两人的图标。' : `接着交给${NAME[M.roles(match).guesser]}，配同一个词。`}` }), ...E.snapshot(groups).map(c => clueRow(c))],
        [['继续修改', null], ['配好了', () => send({ type: 'publish', groups }), true]]);
    }
    const d = lastGroups && E.diff(E.snapshot(lastGroups), E.snapshot(groups)), change = d ? [changeText(d.added, '新增'), changeText(d.removed, '去掉')].filter(Boolean).join('。') : '';
    const risky = solo() ? [] : [...new Set(groups.flat())].filter(id => id && mixed(id)); // AI 不会看错图，只提醒真人
    openSheet(isCard() ? '做成谜题卡片？' : '发布这版线索？', [make('p', { textContent: `${NAME[M.roles(match).guesser]}只看得到下面这些图标。${isCard() ? '做好后不能再改。' : '发布后到猜完前不能修改。'}` }), ...(change ? [make('p', { id: 'change', textContent: `比上一版${change}。` })] : []), ...E.snapshot(groups).map(c => clueRow(c)), ...(risky.length ? [make('p', { className: 'mixed', textContent: `${risky.map(id => `「${anyName(id)}」被看成过「${mixed(id)}」`).join('，')}，对方也可能看错。` })] : [])],
      [['继续修改', null], [isCard() ? '做好了' : '发布', () => send({ type: 'publish', groups }), true]]);
  };

  // —— 限时出题：每版线索单独计时。切后台、换手、去写谜底时暂停；时间到就用现有图标发布 ——
  let clock = null; // { key: 哪一版, left: 剩余毫秒, since: 本段从何时开始, null 为暂停 }
  let clockTimer = null;
  const clockKey = () => { const v = M.view(match, M.seat(match)); return `${v.id}/${v.phase}/${v.relay ? v.step : v.guesses.length}`; };
  const clockLeft = () => (clock.since === null ? clock.left : clock.left - (performance.now() - clock.since));
  function pauseClock() {
    clearInterval(clockTimer);
    if (clock && clock.since !== null) Object.assign(clock, { left: clockLeft(), since: null });
  }
  function runClock() {
    pauseClock();
    const on = screen === 'edit' && !!match.limit;
    $('clock').hidden = !on;
    if (!on || document.hidden) return;
    const key = clockKey();
    if (!clock || clock.key !== key) clock = { key, left: match.limit * 1000 };
    clock.since = performance.now();
    clockTimer = setInterval(tick, 200);
    tick();
  }
  function tick() {
    const left = Math.max(0, Math.ceil(clockLeft() / 1000)), low = left <= 10;
    if ($('clock').textContent !== `${left} 秒`) {
      $('clock').textContent = `${left} 秒`;
      if (left === 10) { speak('还剩 10 秒'); chime('pass'); }
    }
    $('clock').classList.toggle('low', low);
    if (!left) timeUp();
  }
  function timeUp() {
    pauseClock();
    endPress();
    if (sheet.open) sheet.close();
    const v = M.view(match, 'author'), groups = J.salvage(st.groups, v.lastGroups, v.cap, M.hasRel(match));
    ticket(M.seat(match))(groups ? { type: 'publish', groups } : { type: 'giveup', late: true });
    toast(groups ? '时间到，已按放好的图标发布' : v.lastGroups ? '时间到，线索没有改动，本题结束' : '时间到，谜底那组还没有物类，本题结束');
  }

  // —— 存档 ——
  const KEY = 'tubiao-fanyishe:match', RECORD = 'tubiao-fanyishe:record';
  const TAB = Math.random().toString(36).slice(2); // 本标签页的记号，用来认出别的标签页写的存档
  let daily = null; // 正在玩的是哪一天的每日挑战，形如 2026-12-30；不是则为 null
  let mate = ''; // 这一局两人搭档的名字，没记名为空；只用来称呼和归档，不进口令和战绩文字
  const isTwo = mode => ['duo', 'free', 'pair'].includes(mode);
  let canSave = true, away = false, rerun = false; // away：玩家主动回了首页；rerun：重玩过的题，不计最好成绩
  let lastText = null; // 本页最后读到或写下的存档
  const store = fn => { try { return fn(localStorage); } catch (e) { return undefined; } };
  /* 刷新时，旧页面离开前补记的计时可能晚于新页面启动才写入。局面没变就只是计时，不算别的标签页在玩 */
  function onlyClock(text) {
    const [now, old] = [text, lastText].map(t => store(() => JSON.parse(t)));
    const core = x => JSON.stringify([x.id, x.games, x.draft]);
    return !!(now && old && now.leaving && core(now) === core(old));
  }
  function save(leaving) {
    if (!match || !canSave) return;
    const now = store(s => s.getItem(KEY));
    if (now && now !== lastText && !onlyClock(now)) return show('stale'); // 别的标签页走得更新，不覆盖它
    const text = JSON.stringify(Object.assign(M.pack(match, st.groups), { clock: clock && { key: clock.key, left: clockLeft() }, away, rerun, daily, mate, tab: TAB, ...(leaving === true ? { leaving } : {}) }));
    if (store(s => { s.setItem(KEY, text); return true; })) { lastText = text; return; }
    canSave = false;
    store(s => s.removeItem(KEY)); // 旧进度已过时，不留着误导
    toast('存不下进度，本局无法续玩，可以继续玩');
  }

  /* 读出最近的存档，成功返回 true */
  function restore() {
    lastText = store(s => s.getItem(KEY)) || null;
    const data = lastText && store(() => JSON.parse(lastText)), saved = data && M.unpack(data);
    if (!saved) return false;
    match = saved.match;
    mate = isTwo(match.mode) ? M.tidyName(data.mate) : '';
    callSeats();
    away = !!data.away;
    rerun = !!data.rerun;
    daily = M.isDay(data.daily) ? data.daily : null;
    pauseClock();
    const c = data.clock;
    clock = c && typeof c.key === 'string' && c.left >= 0 && c.left <= match.limit * 1000 ? { key: c.key, left: c.left, since: null } : null;
    draft(saved.draft);
    return true;
  }
  /* 别的标签页存了新进度：首页直接换成新的，其余画面停下，由玩家决定在哪边继续 */
  window.addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue || !canSave || screen === 'stale') return;
    if (screen !== 'home' && onlyClock(e.newValue)) { lastText = e.newValue; return; }
    if (sheet.open) sheet.close();
    if (screen !== 'home') return show('stale');
    restore();
    show('home');
  });
  $('takeover').onclick = () => {
    if (!restore()) { match = null; return show('home'); }
    away = false;
    if (M.over(match)) wrapUp(); else enter();
    save();
  };

  /* 跨局记录：上次的难度、题包、人数、近期谜底、各模式最好成绩、教过 AI 的联想、聚会的名字、战绩档案。读不到或损坏时从空白开始 */
  /* 名称、玩起来怎样、图标上限 */
  const LEVEL = { mini: ['极简', '适合第一次玩，几分钟一局。', '四题，每版线索最多三个图标。'], normal: ['标准', '自由组合，轻松合作。', '每版线索最多八个图标。'], mid: ['熟练', '线索有限，AI 的首版更含蓄。', '三版线索最多 4、6、8 个图标。'], hard: ['进阶', '六个候选词更像，AI 更含蓄。', '三版线索最多 3、5、8 个图标。'] };
  const MODE = { solo: '一人局', duo: '两人局', free: '自由出题', pair: '默契挑战', party: '看图抢答', relay: '接力翻译', few: '最少图标', card: '谜题卡片' }, COUNT = { 4: '四', 6: '六' };
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), isDeck = x => x === 'all' || DECKS.some(d => d.id === x), deckName = x => (x === 'all' ? '全部' : DECKS.find(d => d.id === x).name);
  const MATES = 6; // 搭档名单最多记几个
  const words = x => (Array.isArray(x) ? x.filter(w => typeof w === 'string') : []);
  const readRecord = () => {
    const r = store(s => JSON.parse(s.getItem(RECORD))) || {};
    return { mute: r.mute === true, quick: r.quick === true, learned: r.learned === true, last: own(MODE, r.last) ? r.last : null, used: [...new Set(words(r.used))].filter(id => own(ICONS, id)).slice(0, USED), limit: M.LIMITS.includes(r.limit) ? r.limit : 0, seen: Q.tidy(r.seen), mate: M.tidyName(r.mate), mates: [...new Set(words(r.mates).map(M.tidyName).filter(Boolean))].slice(0, MATES), deck: isDeck(r.deck) ? r.deck : 'all', names: Array.from({ length: M.SEATS.length }, (_, i) => (Array.isArray(r.names) && typeof r.names[i] === 'string' ? r.names[i].slice(0, 12) : '')), log: P.tidy(r.log), packs: K.tidy(r.packs), taught: A.tidy(r.taught), level: M.isLevel(r.level) ? r.level : 'normal', recent: words(r.recent), pairs: words(r.pairs), best: r.best && typeof r.best === 'object' ? r.best : {},
      daily: Object.fromEntries(Object.entries(r.daily && typeof r.daily === 'object' ? r.daily : {}).filter(([k, n]) => M.isDay(k) && (n === null || Number.isInteger(n))).sort().slice(-400)) };
  };
  const record = readRecord();
  // 别的标签页改了跨局记录，跟着更新，免得之后用旧内容盖掉
  window.addEventListener('storage', e => { if (e.key === RECORD) { Object.assign(record, readRecord()); if (screen === 'home' && !sheet.open) drawHome(); } });
  const keep = () => store(s => { s.setItem(RECORD, JSON.stringify(record)); return true; });
  const levelNow = () => (invite ? invite.level : record.level);
  const bestOf = mode => { const n = record.best[mode + '-' + (plain(mode) ? 'normal' : levelNow())]; return Number.isInteger(n) ? ` · 最好 ${n} 分` : ''; };

  // —— 音效：现场合成，不用音频文件。放不出声时安静地略过 ——
  const TUNES = { win: [523, 659, 784], lose: [330, 262], wrong: [294, 262], pass: [440] };
  let audio = null;
  function chime(name) {
    if (record.mute) return;
    try {
      audio = audio || new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      TUNES[name].forEach((hz, i) => {
        const t = audio.currentTime + i * 0.11, o = audio.createOscillator(), g = audio.createGain();
        o.type = 'triangle';
        o.frequency.value = hz;
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 0.24);
      });
    } catch (e) { /* 浏览器不支持 */ }
  }
  const soundButton = () => {
    const b = make('button', { type: 'button', id: 'sound', onclick: () => { record.mute = !record.mute; keep(); draw(); chime('pass'); } });
    const draw = () => { b.textContent = `音效：${record.mute ? '关' : '开'}`; b.setAttribute('aria-pressed', !record.mute); };
    draw();
    return b;
  };

  /* 快速操作：发布和选候选词都点一下就算；两人局看完结算，下一位直接接着出题，不再单独停一屏 */
  const QUICK = '快速操作：发布、选词点一下就算，不再确认；两人局看完结算，下一位直接接着出题。';
  const quickButton = () => {
    const b = make('button', { type: 'button', id: 'quick', onclick: () => { record.quick = !record.quick; keep(); draw(); if (screen === 'guess') drawChoice(); if (screen === 'done') drawGo(); } });
    const draw = () => { b.textContent = `快速操作：${record.quick ? '开' : '关'}`; b.setAttribute('aria-pressed', record.quick); };
    draw();
    return b;
  };

  // —— 对局流程 ——
  const NAME = { all: '大家', ai: 'AI ', friend: '朋友' }; // 各座位的称呼随当前这一局变，聚会里可能是玩家自己填的，拼进 HTML 前要转义
  const callSeats = () => { const list = M.callNames(['', mate], M.SEATS.length); M.SEATS.forEach((k, i) => { NAME[k] = (match && match.names[i]) || list[i]; }); };
  callSeats();
  const isSolo = mode => mode === 'solo' || mode === 'few', solo = () => isSolo(match.mode); // 一个人和 AI 玩
  const isCard = () => match.mode === 'card', alone = () => solo() || isCard(); // 手机一直在同一个人手里，不用遮屏交接
  const byAi = r => M.roles(match, r).author === 'ai';
  const ofAi = r => M.roles(match, r).guesser === 'ai';

  /* 记下此刻的局号与序号，连点或过期的动作由裁判拒绝 */
  function ticket(seat) {
    const { id, seq } = M.view(match, seat);
    return action => play(Object.assign({ id, seq, seat }, action));
  }
  function play(action) {
    const r = M.act(match, action);
    if (r.error) return toast(r.error);
    match = r.state;
    if (action.type === 'publish' && !['pair', 'relay'].includes(match.mode)) { // 默契挑战和接力不记，免得后配的人看到前面的人用了什么
      record.used = [...new Set([...action.groups.flat().filter(id => id && ICONS[id]), ...record.used])].slice(0, USED);
      keep();
    }
    draft();
    const v = M.view(match, 'guesser');
    if (v.phase === 'edit' && (action.type === 'write' || action.type === 'judge')) show('edit'); // 还是同一个人拿着手机，不用交接
    else enter();
    if (action.type !== 'write') chime(v.phase === 'done' ? (v.result.points || v.card ? 'win' : 'lose') : match.mode === 'relay' || v.phase === 'judge' || v.phase === 'echo' ? 'pass' : action.type !== 'publish' || solo() ? 'wrong' : 'pass');
    if (solo() && byAi() && action.type === 'guess' && v.phase === 'guess') toast(`不是「${action.word}」，线索已增补`);
    save();
  }
  const lines = n => Array.from({ length: n }, () => Array(E.SLOTS).fill(null));
  /* 编辑区从最近发布的一版或给定草稿开始，并选中主组空格 */
  function draft(groups) {
    const { lastGroups, cap, few, target } = M.view(match, 'author');
    const from = groups || (few && target ? [[BOOK[target].cls, null, null, null], ...lines(2)] : lastGroups); // 最少图标每版从物类重新配，省得先删
    st = from ? E.from(from, cap) : E.create(cap);
    const free = st.groups[0].indexOf(null);
    if (from && free >= 0) st = E.select(st, 0, free).state;
    tab = !st.active || st.active.s === 0 ? 'class' : 'color';
    choice = null;
    drawGrid();
  }
  /* 按局面决定画面。两人局换手前一律先遮屏 */
  function enter() {
    const v = M.view(match, 'guesser');
    if (v.phase === 'done') return show('done');
    if (v.card) return show(v.phase);
    if (!solo()) return show('cover');
    show(v.phase === 'guess' ? 'guess' : v.guesses.length ? 'cover' : 'edit');
  }

  const wrapUp = () => show(isCard() ? 'done' : 'final'); // 整局打完后停在哪一页
  const phaseScreen = phase => ({ echo: 'edit', tell: 'guess' }[phase] || phase); // 各阶段用哪个画面
  const SCREENS = ['home', 'write', 'edit', 'cover', 'guess', 'judge', 'done', 'final', 'stale'];
  function show(name) {
    screen = name;
    if (name === 'edit') drawGrid(); // 认图标的结果可能变了，「？」要跟上
    hideToast();
    speak('');
    screenGuard = performance.now() + SWITCH_GUARD;
    setInfo(false);
    veiled = false;
    $('app').dataset.screen = name;
    SCREENS.forEach(s => document.querySelectorAll('.v-' + s).forEach(el => { el.hidden = s !== name; }));
    ['clues', 'choices', 'ledger', 'cover-why', 'board', 'judge-title', 'judge-target', 'reply-hint', 'gone'].forEach(id => $(id).replaceChildren());
    $('pen').value = $('answer').value = ''; // 写过的词不留在换手后的页面里
    $('bar').hidden = name === 'home' || name === 'stale';
    render();
    if (name === 'home') drawHome();
    else if (name !== 'stale') {
      const v = M.view(match, 'guesser'); // 公开信息；编辑画面的谜底由 render 另取
      const what = { write: v.relay ? '起头' : '写谜底', judge: '判定', edit: ['pair', 'relay'].includes(match.mode) ? '配图' : '出题', cover: solo() ? (v.guesses.length && v.guesses[v.guesses.length - 1].word === J.NOBODY ? 'AI 没把握' : 'AI 猜错了') : '换人', guess: v.relay ? '看图写词' : '猜题', done: v.relay ? '揭晓' : '结算' }[name];
      $('status').textContent = v.card ? `谜题卡片 · ${{ write: '写谜底', edit: '配图标' }[name] || '做好了'}` : name === 'final' ? (v.relay ? '全部接力' : '总成绩') : v.relay ? `第 ${M.round(match) + 1}/${M.size(match)} 条${name === 'done' ? '' : ` · 第 ${v.step + 1}/${v.relay.length} 棒`} · ${what}` : `第 ${M.round(match) + 1}/${M.size(match)} 题 · ${what}` + (match.mode === 'party' ? '' : ` · 共 ${M.total(match)} 分`);
      if (name === 'cover') drawCover(v);
      if (name === 'write') drawWrite();
      if (name === 'judge') drawJudge(v);
      if (name === 'guess') drawGuess(v);
      if (name === 'done') drawDone(v);
      if (name === 'final') drawFinal();
    }
    fitKeyboard();
    $(name + '-title').focus();
    runClock();
  }

  // —— 首页 ——
  const homeText = level => `${COUNT[M.sizeOf(level)]}题合作，满分 ${M.maxOf(level)}，拿到 ${M.passOf(level)} 分过关。`;
  /* 口令用过就从网址里拿掉，之后刷新照常续玩 */
  const dropCode = () => { if (query.has('six') || query.has('ask')) try { history.replaceState(null, '', location.pathname); } catch (e) { /* 本地文件打开时可能不允许 */ } };
  const plain = mode => ['pair', 'relay', 'few', 'card'].includes(mode), unit = () => (match.mode === 'relay' ? '条' : '题'); // plain：不分难度的玩法
  let lobby = null; // 首页第二层：'1' 单人、'2' 双人、'3' 聚会；null 是第一层
  const LOBBY = { 1: '单人游戏', 2: '双人合作', 3: '聚会模式' };
  function enterLobby(who) { lobby = who; drawHome(); $('home').scrollTop = 0; $('home-title').focus(); }
  function drawHome() {
    const few = !!invite && invite.mode === 'few', front = !invite && !lobby, idle = !match || M.over(match), twin = !!invite && invite.mode === 'pair';
    const fresh = front && !record.learned && !record.last && !record.log.length && !match; // 还没玩过
    $('home').dataset.lobby = invite ? 'invite' : lobby || '';
    $('warn').hidden = canSave;
    $('back').hidden = !lobby || !!invite;
    $('home-title').textContent = lobby && !invite ? LOBBY[lobby] : '图标翻译社';
    $('riddle').hidden = !riddle || !front;
    $('learn').hidden = !fresh || !!riddle;
    $('resume').hidden = !match || (!front && !invite);
    if (match) $('resume').textContent = isCard() ? (M.over(match) ? '看做好的谜题' : '继续做谜题卡片') : M.over(match) ? (match.mode === 'relay' ? '看上一局接力' : '看上一局成绩') + (M.isCrowd(match.mode) ? '' : `（${M.total(match)} 分）`) : `继续${daily ? '每日挑战' : MODE[match.mode]}${plain(match.mode) ? '' : `（${LEVEL[match.level][0]}）`}，第 ${M.round(match) + 1} ${unit()}`;
    $('resume').classList.toggle('primary', !idle);
    $('last').hidden = !front || !idle || !record.last || !!riddle;
    if (record.last) {
      const two = isTwo(record.last), deck = deckFor(record.last);
      $('last').firstElementChild.textContent = `再来一局${{ solo: '人机搭档', duo: '两人猜词' }[record.last] || MODE[record.last]}`;
      $('last').lastElementChild.textContent = [plain(record.last) ? '' : LEVEL[record.level][0], deck === 'all' ? '' : deckName(deck), record.limit && record.last !== 'card' ? `限${record.limit}秒` : '', two && record.mate ? `和${record.mate}` : ''].filter(Boolean).join(' · ') || ({ relay: '看一个词怎么变', card: '出一道发给朋友' }[record.last] || '六个新词');
    }
    $('who').hidden = $('front').hidden = !front;
    document.querySelectorAll('.modes').forEach(el => { el.hidden = !invite && el.dataset.who !== lobby; });
    $('solo-text').textContent = '轮流出题，互相猜' + bestOf('solo');
    $('duo-text').textContent = '看图标，从六个词里猜' + bestOf('duo');
    $('free-text').textContent = '自己写谜底' + bestOf('free');
    $('pair-text').textContent = '看想得像不像' + bestOf('pair');
    $('few-text').textContent = '每词只用两个' + bestOf('few');
    $('few').hidden = !!invite && !few;
    $('solo').hidden = $('duo').hidden = twin || few; // 朋友发来的题只能用对应的模式玩
    $('pair').hidden = !!invite && !twin;
    $('free').hidden = $('party').hidden = $('relay').hidden = $('quiz').hidden = $('card').hidden = !!invite;
    $('quiz-text').textContent = Object.keys(record.seen).length ? `只看图 · 认得 ${Q.known(record.seen)}/${Q.TOTAL}` : '只看图，选意思';
    $('mate').hidden = !invite && lobby !== '2';
    $('mate').textContent = record.mate ? `和${record.mate}` : '和谁玩';
    $('mate').setAttribute('aria-label', `两人局的搭档：${record.mate || '没记名'}`);
    $('notes').hidden = !!invite || lobby !== '1';
    const day = M.dayOf(new Date()), got = record.daily[day];
    $('daily-text').textContent = Number.isInteger(got) ? `今天 ${got} 分` : '人人同样六题';
    $('deck').hidden = !!invite || lobby === '3';
    $('deck').textContent = `题包：${deckName(record.deck)}`;
    $('packs').hidden = !!invite || !['2', '3'].includes(lobby);
    $('packs').textContent = record.packs.length ? `我的词：${record.packs.length} 包` : '我的词';
    $('limit').textContent = record.limit ? `限${record.limit}秒` : '不限时';
    $('limit').setAttribute('aria-label', `出题限时：${record.limit ? record.limit + ' 秒' : '不限时'}`);
    $('home-text').textContent = twin ? '朋友发来了默契挑战的六个词。两个人各配三个图标，看能对上几个，再和朋友比分。' : few ? '朋友发来了最少图标的六个词。每个词只能用两个图标，看你能让 AI 猜中几个。' : invite ? `朋友发来了${COUNT[M.sizeOf(invite.level)]}题，${LEVEL[invite.level][0]}难度${invite.deck === 'all' ? '' : `，「${deckName(invite.deck)}」题包`}。选一人或两人开始，看你能拿几分。` : front ? '用图标说出一个词，让搭档猜中你的想法。' : lobby === '3' ? '三到六人，一部手机传着玩。' : homeText(record.level);
    $('setup').hidden = front;
    $('levels').hidden = !!invite;
    $('decline').hidden = !invite;
    $('level-text').hidden = twin || few;
    $('mate').hidden = $('mate').hidden || few;
    $('level-text').textContent = (lobby === '3' ? '难度只管看图抢答。' : lobby === '1' ? '难度只管人机搭档。' + LEVEL[levelNow()][1] : invite ? '' : LEVEL[levelNow()][1]) + LEVEL[levelNow()][2];
    $('levels').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === record.level));
  }
  $('back').onclick = () => { const who = lobby; lobby = null; drawHome(); $('who').querySelector(`[data-who="${who}"]`).focus(); };
  $('last').onclick = () => { if (!M.isCrowd(record.last)) return ask(record.last)(); enterLobby('3'); $(record.last).onclick(); };
  $('levels').querySelectorAll('button').forEach(b => { b.onclick = () => { record.level = b.dataset.level; keep(); drawHome(); }; });
  function begin(mode, seed, { level = record.level, again = false, take = 0, bank, deck = 'all', close, deal, players, names, day = null, partner = record.mate } = {}) {
    match = M.create({ id: Date.now().toString(36), mode, seed, take, level, bank, deck, close, deal, players, names, limit: record.limit, taught: day ? {} : record.taught }); // 每日挑战人人同一个 AI，不带教过的联想
    mate = isTwo(mode) ? partner : '';
    callSeats();
    daily = day;
    clock = null;
    away = false;
    rerun = again;
    pen = null;
    if (!day) record.last = mode;
    // 近几局的谜底，下次选题避开。默契挑战另有词表，分开记，免得被别的模式挤掉
    if (mode === 'pair') record.pairs = [...record.pairs, ...M.pairPlan(seed, match.deal).map(q => q.target)].slice(-PAIRS);
    else if (!M.ownWord(match)) record.recent = [...record.recent, ...(mode === 'few' ? M.fewPlan(seed, bank) : M.plan(seed, bank, deck)).slice(0, M.sizeOf(level)).map(q => q.target)].slice(-3 * M.SIZE);
    keep();
    draft();
    enter();
    save();
  }
  const start = (mode, players) => {
    const x = invite;
    invite = null;
    dropCode();
    if (x) begin(mode, x.seed, { level: x.level, bank: x.bank, deck: x.deck, close: !!x.close, deal: x.deal }); else begin(mode, newSeed(mode), { deck: deckFor(mode), players, names: record.names });
  };
  $('decline').onclick = () => { invite = null; lobby = null; dropCode(); drawHome(); $('home-title').focus(); };
  const ask = mode => () => {
    if (!match || M.over(match)) return start(mode);
    openSheet('开始新的一局？', [make('p', { textContent: `上一局停在第 ${M.round(match) + 1} ${unit()}，开新局后不能再继续。` })],
      [['取消', null, true], ['开新局', () => start(mode)]]);
  };
  $('solo').onclick = ask('solo');
  $('few').onclick = ask('few');
  $('card').onclick = ask('card');
  $('duo').onclick = ask('duo');
  $('free').onclick = ask('free');
  $('pair').onclick = ask('pair');
  /* 每日挑战：成绩只记当天第一次。开过一局又丢下的，再玩也不计，免得先看题再重来 */
  const dayName = day => `${+day.slice(5, 7)} 月 ${+day.slice(8)} 日`;
  const streakText = day => { const n = M.streak(record.daily, day); return n > 1 ? `已经连续完成 ${n} 天。` : ''; };
  $('daily').onclick = () => {
    const day = M.dayOf(new Date()), known = Object.prototype.hasOwnProperty.call(record.daily, day), got = record.daily[day], open = match && !M.over(match);
    if (open && daily === day) return $('resume').onclick();
    const first = () => { record.daily[day] = null; begin('solo', M.dailySeed(day), { level: M.DAILY, bank: M.dailyBank(day), day }); };
    const again = () => replay('solo', M.dailySeed(day), { level: M.DAILY, bank: M.dailyBank(day) });
    openSheet(`${dayName(day)}的每日挑战`, [
      !known ? '和 AI 搭档玩六题，熟练难度。今天谁打开都是同样的六题，AI 也不带你教过的联想。成绩只记第一次。'
        : got === null ? '今天的题已经开过一局，没有玩完。可以再玩，不计成绩。' : `今天已经玩过，得 ${got} 分。明天换新题。再玩一次不计成绩。`,
      streakText(day), open ? `上一局停在第 ${M.round(match) + 1} ${unit()}，开新局后不能再继续。` : ''].filter(Boolean).map(t => make('p', { textContent: t })),
      [['取消', null], [known ? '再玩一次' : '开始', known ? again : first, true]]);
  };
  /* 聚会模式先问人数，顺便讲清谁是甲、谁是乙 */
  $('party').onclick = () => gather('party');
  $('relay').onclick = () => gather('relay');
  function gather(mode) {
    const lose = match && !M.over(match) ? `上一局停在第 ${M.round(match) + 1} ${unit()}，开新局后不能再继续。` : '';
    const box = make('div', { className: 'names' });
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', '名字，可以不填');
    box.append(...M.callNames([], M.SEATS.length).map((seat, i) => {
      const el = make('input', { type: 'text', value: record.names[i], placeholder: seat, maxLength: 12, autocomplete: 'off', spellcheck: false, oninput: () => { record.names[i] = el.value; keep(); } });
      el.setAttribute('aria-label', `座位${seat}的名字`);
      el.setAttribute('enterkeyhint', 'next');
      el.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; e.preventDefault(); (el.nextElementSibling || $('sheet-title')).focus(); });
      return el;
    }));
    openSheet('几个人玩？', [say('按座位填名字，最多四个字，不填就叫甲、乙、丙。'), box, ...(mode === 'relay' ? [say('起头的人写一个词，配上图标传给下一位。下一位只看图标，写下看到的词，再传下去。一人配图，一人写词，传完揭晓这个词是怎么变的。'),
      say(`不比分，不分难度，每次最多五个图标。每人起头一条，随时可以收场。${lose}`)] : [say('轮流写谜底、配图标，其他人看着图标喊答案。最先喊对的人和出题的人都得分。'),
      say(`「${LEVEL[record.level][0]}」难度，${new Set(M.LEVELS[record.level]).size === 1 ? `每版线索最多 ${M.LEVELS[record.level][0]}` : `三版线索依次最多 ${M.LEVELS[record.level].join('、')}`} 个图标。${lose}`)])],
      [['取消', null], ...M.PLAYERS.map(n => [`${n} 人`, () => start(mode, n), true])]);
    sheet.classList.add('high'); // 靠上放，软键盘弹出时不挡住输入框
  }
  $('limit').onclick = () => openSheet('出题限时', [make('p', { textContent: '每一版线索单独计时，从下一局起生效。时间到就按放好的图标发布；还发布不了，本题记 0 分。' })],
    M.LIMITS.map(n => [(n === record.limit ? '✓ ' : '') + (n ? `${n} 秒` : '不限时'), () => { record.limit = n; keep(); drawHome(); }, n === record.limit]));
  $('who').querySelectorAll('button').forEach(b => { b.onclick = () => enterLobby(b.dataset.who); });
  $('deck').onclick = () => {
    const box = make('div', { className: 'decks' });
    box.append(...['all', ...DECKS.map(d => d.id)].map(id => {
      const d = DECKS.find(x => x.id === id), b = make('button', { type: 'button', onclick: () => { record.deck = id; keep(); sheet.close(); drawHome(); } },
        `<strong>${deckName(id)}</strong><small>${d ? d.groups.map(g => GROUPS.find(x => x.id === g).name).join('、') : `${GROUPS.length} 组题里随机抽`}</small>`);
      b.dataset.deck = id;
      b.setAttribute('aria-pressed', id === record.deck);
      return b;
    }));
    openSheet('选题包', [say('从下一局起生效，只管「人机搭档」和「两人猜词」。其他玩法的词是自己写的，或另有词表。'), box], [['关闭', null, true]]);
  };

  /* 两人局的搭档：记了名字，换手时就叫名字，档案也按人分开 */
  $('mate').onclick = () => {
    const use = name => { record.mate = name; if (name) record.mates = [name, ...record.mates.filter(x => x !== name)].slice(0, MATES); keep(); drawHome(); };
    const box = make('div', { className: 'chips' });
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', '搭档');
    box.append(...['', ...record.mates].map(name => {
      const b = make('button', { type: 'button', textContent: name || '不记名', onclick: () => { sheet.close(); use(name); } });
      b.setAttribute('aria-pressed', name === record.mate);
      return b;
    }));
    const pen = make('input', { type: 'text', id: 'mate-name', placeholder: '新搭档，最多四个字', maxLength: 12, autocomplete: 'off', spellcheck: false });
    pen.setAttribute('aria-label', '新搭档的名字');
    pen.setAttribute('enterkeyhint', 'done');
    const add = () => { const name = M.tidyName(pen.value); if (name) use(name); };
    pen.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; e.preventDefault(); sheet.close(); add(); });
    openSheet('这次和谁玩？', [say('你是甲，先出题。搭档的名字会代替「乙」，战绩档案也按人分开。从下一局起生效。'), box, pen, quickButton(), make('p', { className: 'fine', textContent: QUICK })],
      [...(record.mate ? [[`删去「${record.mate}」`, () => { record.mates = record.mates.filter(x => x !== record.mate); use(''); }]] : [['取消', null]]), ['好', add, true]]);
    sheet.classList.add('high');
  };

  // —— 战绩档案：只保存在当前浏览器里 ——
  const rate = x => (x === null ? '—' : Math.round(x * 100) + '%'), avg = x => (x === null ? '—' : x.toFixed(1));
  function statTable(rows) {
    return make('table', { className: 'stats' }, `<thead><tr><th scope="col">谁出题</th><th scope="col">题数</th><th scope="col">猜中</th><th scope="col">一次就中</th><th scope="col">平均图标</th></tr></thead><tbody>${
      rows.map(([name, x]) => `<tr><th scope="row">${name}</th><td>${x.n}</td><td>${rate(x.hit)}</td><td>${rate(x.first)}</td><td>${avg(x.icons)}</td></tr>`).join('')}</tbody>`);
  }
  const bestClues = (list, title) => (list.length ? [make('h3', { textContent: title }), ...list.map(x => {
    const box = make('section', {}, `<p><strong>${esc(x.target)}</strong>，${x.icons} 个图标<small>${dayName(x.day)}</small></p>`);
    box.append(...x.snapshot.map(c => clueRow(c)));
    return box;
  })] : []);
  /* 默契词典：两个人用同一个图标说通过哪些词 */
  const LEX = 8, LEX_WORDS = 4;
  function lexicon(log) {
    const rows = P.lexicon(log);
    if (!rows.length) return [];
    const list = make('ul', { className: 'lex' });
    list.append(...rows.slice(0, LEX).map(({ id, words }) => make('li', {}, `${svg(id)}<b>${ICONS[id].name}</b><span>${words.slice(0, LEX_WORDS).map(esc).join('、')}${words.length > LEX_WORDS ? ` 等 ${words.length} 个` : ''}</span>`)));
    return [make('h3', { textContent: '默契词典' }), say(`你们用这些图标说通过的词${rows.length > LEX ? `，列出最常用的 ${LEX} 个图标` : ''}。`), list];
  }
  function profile(who = null) {
    const people = P.mates(record.log), some = who === null ? record.log : P.withMate(record.log, who);
    const { solo: ai, two, pair } = P.summary(some), out = [];
    if (people.length) {
      const tabs = make('div', { className: 'chips' }), loose = record.log.some(x => x.mode !== 'solo' && !x.mate);
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', '两人局的搭档');
      tabs.append(...[null, ...people, ...(loose ? [''] : [])].map(x => {
        const b = make('button', { type: 'button', textContent: x === null ? '全部搭档' : x || '没记名', onclick: () => { profile(x); $('sheet-content').querySelector('[aria-pressed=true]').focus(); } });
        b.setAttribute('aria-pressed', x === who);
        return b;
      }));
      out.push(tabs);
    }
    if (two.games) out.push(make('h3', { textContent: `两个人 · ${two.games} 局` }), statTable([['两人轮流', two.all]]));
    if (pair.games) out.push(make('h3', { textContent: `默契挑战 · ${pair.games} 局` }), say(`平均每题对上 ${avg(pair.each)} 个图标，最好一局 ${pair.best} 分。`));
    out.push(...bestClues(two.top, '两人最精炼的线索'));
    out.push(...lexicon(some));
    if (ai.games) out.push(make('h3', { textContent: `和 AI · ${ai.games} 局` }), statTable([['你', ai.mine], ['AI', ai.theirs]]), ...bestClues(ai.top, '你给 AI 最精炼的线索'));
    const box = make('div', { id: 'profile', className: 'ledger' });
    box.append(...(out.length ? out : [say('打完一局就会记在这里：猜中率、一次就中的比例、平均用几个图标，还有最精炼的线索。')]));
    if (out.length) box.append(make('p', { className: 'fine', textContent: `最近 ${P.KEEP} 局，只保存在当前浏览器里。两人局先在「双人合作」里选好「和谁玩」，就会按人分开。没打完的、重玩的和聚会模式不记。平均图标只算猜中的那一版。` }));
    openSheet('战绩档案', [box], [...(out.length ? [['清空', () => openSheet('清空档案？', [say('所有战绩和精炼线索都会删掉，不能恢复。最好成绩、每日挑战和 AI 笔记不受影响。')], [['取消', () => profile(), true], ['清空', () => { record.log = []; keep(); toast('档案已清空'); }]])]] : []), ['关闭', null, true]]);
  }
  $('profile-go').onclick = () => profile();
  $('resume').onclick = () => { away = false; dropCode(); if (M.over(match)) wrapUp(); else enter(); save(); };
  const goHome = () => { away = true; lobby = null; save(); show('home'); };
  $('home-go').onclick = goHome;

  // —— 解释：按公开词义资料重算某一版，逐图标对照两个词 ——
  const level0 = ranking => ranking[0].total;
  function explain(v, i, target, r) {
    const { word, ok } = v.guesses[i];
    const { ranking } = A.guess({ seed: v.seed, words: v.words, guesses: v.guesses.slice(0, i), snapshots: v.snapshots.slice(0, i + 1) }, ofAi(r) ? match.taught : {});
    const unsure = word === J.NOBODY, mine = unsure ? ranking.find(x => x.word !== target) : ranking.find(x => x.word === word);
    const other = ok ? ranking.find(x => x.word !== word) : ranking.find(x => x.word === target);
    const level = ranking.filter(x => x.total === mine.total).map(x => x.word);
    let say;
    if (unsure) say = `${ranking.filter(x => x.total === ranking[0].total).map(x => `「${x.word}」`).join('')}同为 ${ranking[0].total} 分，AI 没把握，就没猜。`;
    else if (ofAi(r) && mine.total < level0(ranking)) say = `词库更新过，按现在的资料重算，和当时的结果不同。`;
    else if (mine.total === other.total) say = `${level.map(w => `「${w}」`).join('')}同为 ${mine.total} 分，${ofAi(r) ? `AI 抽签选了「${word}」` : '这版线索确实分不清'}。`;
    else if (ofAi(r)) say = `在 AI 看来，「${word}」${mine.total} 分领先，「${other.word}」只有 ${other.total} 分。`;
    else say = `按词库资料，「${other.word}」有 ${other.total} 分，「${word}」是 ${mine.total} 分。`;
    const wrong = !ok && !unsure && A.trip(target, word, v.snapshots[i], ofAi(r) ? match.taught : {});
    const near = mine.parts.some((p, k) => p.near || other.parts[k].near); // 只是意思相近的，说明为什么是 0
    const cell = d => (d === null ? '不计' : d > 0 ? '+' + d : d < 0 ? '−' + -d : '0');
    const table = make('table', { className: 'why' }, `<thead><tr><th scope="col">图标</th><th scope="col">${mine.word}</th><th scope="col">${other.word}</th></tr></thead><tbody>` +
      mine.parts.map((p, k) => {
        const q = other.parts[k], sub = k > 0 && mine.parts[k - 1].no === p.no;
        return `<tr class="${p.delta === q.delta ? '' : 'diff'}${sub ? '' : ' head'}"><th scope="row"><b>${sub ? '' : p.no}</b>${svg(p.id)}${anyName(p.id)}</th><td>${cell(p.delta)}</td><td>${cell(q.delta)}</td></tr>`;
      }).join('') + `</tbody><tfoot><tr><th scope="row">合计</th><td>${mine.total}</td><td>${other.total}</td></tr></tfoot>`);
    return [make('p', { textContent: say }), ...(wrong ? [make('p', { className: 'trip', textContent: `最容易误会的是第 ${wrong.no} 组「${anyName(wrong.id)}」：「${word}」${cell(wrong.wrong)}，「${target}」${cell(wrong.target)}。` })] : []), table, ...(near ? [make('p', { className: 'fine', textContent: '意思相近的图标，例如「发光」和「闪烁」，对不上也不扣分。' })] : [])];
  }

  // —— 教 AI：合理但词库没收录的联想，题目结束后由玩家认可，从下一局起生效 ——
  const teachText = (word, x) => {
    const attrs = x.attrs.map(a => `「${ICONS[a].name}」`).join('');
    if (!x.cls) return `${word}可以是${attrs}`;
    const cls = ICONS[x.cls].name, link = BOOK[word].links.find(l => l.cls === x.cls);
    if (x.link || !link) return `${word}和${attrs ? attrs + '的' : ''}${cls}有关`;
    return `和${word}有关的${cls}可以是${attrs}`;
  };
  function teachBox(v) {
    const list = A.missed(v.target, v.snapshots, match.taught);
    if (!list.length) return [];
    const box = make('section', { className: 'teach' }, `<h3>AI 没认出的联想</h3><p>你觉得说得通就教给它，从下一局起会加分。</p>`);
    box.append(...list.map(x => {
      const b = make('button', { type: 'button', onclick: () => {
        record.taught = A.teach(record.taught, v.target, x, !A.isTaught(record.taught, v.target, x));
        if (!keep()) toast('存不下，关掉网页后就会忘记');
        draw();
      } });
      const draw = () => {
        const on = A.isTaught(record.taught, v.target, x);
        b.innerHTML = `${svg(x.attrs[0] && !x.link ? x.attrs[0] : x.cls)}<span>${teachText(v.target, x)}</span><b>${on ? '✓ 已教' : '教它'}</b>`;
        b.setAttribute('aria-pressed', on);
      };
      draw();
      return b;
    }));
    return [box];
  }
  /* 笔记：列出教过的全部联想，点一条就忘掉 */
  function notebook() {
    const items = Object.entries(record.taught).flatMap(([word, t]) => [
      ...t.attrs.map(a => [word, { cls: null, attrs: [a] }]),
      ...Object.entries(t.links).flatMap(([cls, attrs]) => (BOOK[word].links.some(l => l.cls === cls) ? attrs.map(a => [word, { cls, attrs: [a] }]) : [[word, { cls, attrs, link: true }]]))]);
    const box = make('div', { className: 'teach' });
    box.append(...items.map(([word, x]) => make('button', { type: 'button', onclick: () => {
      record.taught = A.teach(record.taught, word, x, false);
      keep();
      notebook();
    } }, `<span>${teachText(word, x)}</span><b>忘掉</b>`)));
    openSheet('AI 笔记', [make('p', { textContent: items.length ? `你教过 AI ${items.length} 条联想，从新的一局起生效。教错了可以让它忘掉。`
      : '还没有教过。一人局里，你出的题结束后，结算页会列出 AI 没认出的联想，觉得说得通就可以教它。' }), box], [['关闭', null, true]]);
  }
  $('notes').onclick = notebook;

  function drawCover(v) {
    const wrong = v.guesses[v.guesses.length - 1], role = M.roles(match);
    if (solo()) {
      // 仍是出题者本人在看，不用交接；谜底由出题者副本取
      $('cover-title').textContent = wrong.word === J.NOBODY ? 'AI 分不清，没有猜' : `AI 猜「${wrong.word}」，不对`;
      $('cover-text').textContent = `还能再猜 ${v.left} 次。看看它是怎么算的，再${v.few ? '换图标' : '改线索'}。`;
      const { target } = M.view(match, 'author'), lost = A.missed(target, v.snapshots.slice(-1), match.taught);
      $('cover-why').replaceChildren(...(lost.length ? [make('p', { textContent: `AI 不知道${lost.map(x => teachText(target, x)).join('，')}，所以少算了分。${v.few ? '换个更直接的说法。' : '本题结束后可以教它。'}` })] : []),
        ...explain(v, v.guesses.length - 1, target));
      $('cover-why').scrollTop = 0;
      $('take').textContent = v.few ? '换图标' : '改线索';
      return;
    }
    const who = NAME[role[M.seat(match)]], other = NAME[role[M.seat(match) === 'guesser' ? 'author' : 'guesser']];
    $('cover-title').textContent = `请交给${who}`;
    if (v.pair) {
      $('cover-text').textContent = v.phase === 'echo' ? `${other}配好了，图标已经收起。${who}会看到同一个词，也配三个图标，配完一起揭晓。`
        : `两人会给同一个词各配三个图标，选得一样的越多越好。这一题${who}先配，请${other}先别看屏幕，也别商量。`;
      $('take').textContent = `我是${who}，开始配图`;
      return;
    }
    if (v.relay) {
      const { step, relay } = v, prev = NAME[relay[step - 1]], round = relay.length > M.size(match) && step === relay.length - 1; // 人数是单数，最后一棒回到起头的人
      $('cover-text').textContent = v.phase === 'write' ? `这一条由${who}起头：写一个词，再配图标。请大家先别看屏幕。`
        : v.phase === 'edit' ? step ? `${prev}写好了，已经收起。${who}接手后会看到一个词，请给它配图标。` : `${who}已经写好词，接着配图标。请大家先别看屏幕。`
        : `${prev}配好了图标。${who}接手后只看得到图标，写下它说的是什么。${round ? '转了一圈又回到你手里：只看图标，别管你起头的词。' : ''}`;
      $('take').textContent = `我是${who}，${{ write: '来起头', edit: step ? '看词配图' : '接着配图', tell: '看图写词' }[v.phase]}`;
      return;
    }
    if (v.party && v.phase === 'guess') {
      $('cover-title').textContent = '把手机放到大家中间';
      $('cover-text').textContent = `谜底已经收起。看到图标后直接喊答案，${NAME[role.author]}来听谁最先喊对。`;
      $('take').textContent = '都准备好了，看线索';
      return;
    }
    if (v.party && v.phase === 'edit' && wrong) {
      $('cover-text').textContent = `还没人猜中，再补一次线索。还剩 ${v.left} 版，请大家先别看屏幕。`;
      $('take').textContent = `我是${who}，改线索`;
      return;
    }
    if (v.free && v.phase !== 'edit') {
      $('cover-text').textContent = { write: `这一题由${who}出题。接手后自己写一个谜底，请${other}先别看屏幕。`, guess: `谜底已经收起。${who}接手后会看到图标线索，再写下答案。`, judge: `${other}的答案是「${wrong && wrong.word}」，请${who}来判对不对。` }[v.phase];
      $('take').textContent = `我是${who}，${{ write: '写谜底', guess: '看线索', judge: '来判定' }[v.phase]}`;
      return;
    }
    $('cover-text').textContent = v.phase === 'guess' ? `谜底已经收起。${who}接手后会看到图标线索和六个候选词。`
      : wrong ? `${other}猜的是「${wrong.word}」，不对。还能再猜 ${v.left} 次，请${who}修改线索。`
      : `这一题由${who}出题。接手后会看到谜底，请${other}先别看屏幕。`;
    $('take').textContent = v.phase === 'guess' ? `我是${who}，看线索` : wrong ? `我是${who}，改线索` : `我是${who}，看谜底`;
  }
  $('take').onclick = () => { const { phase } = M.view(match, 'guesser'); show(phaseScreen(phase)); };

  // 切到后台时两人局立刻遮屏，回来须重新确认接手。单人局没有要防的人，不打断
  function cover() {
    if (!match || alone() || !['write', 'edit', 'guess', 'judge'].includes(screen)) return;
    if (sheet.open) sheet.close();
    show('cover');
  }
  /* 限时出题随之暂停，剩余时间记进存档，刷新不会重新计时 */
  const leave = () => { const ran = clock && clock.since !== null; cover(); pauseClock(); if (ran && screen !== 'stale') save(true); }; // 没在计时的标签页不写存档，免得打断别的标签页
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else if (match) runClock(); });
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', () => { if (match) runClock(); });

  // —— 自由出题：写谜底、判定 ——
  const hintOf = v => `${v.topic === I.ANY ? '范围不限' : I.label(v.topic)}，${v.length} 个字`;
  let pen = null; // 正在写的谜底，切到后台再回来还在；不放进存档
  const packOf = topic => record.packs.find(p => I.own(p.name) === topic);
  const drawTopics = () => $('topics').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.topic === pen.topic));
  /* 自带的范围在前，自己的词包在后 */
  function fillTopics() {
    $('topics').replaceChildren(...[...I.TOPICS.map(t => t.name), I.ANY, ...record.packs.map(p => I.own(p.name))].map(topic => {
      const b = make('button', { type: 'button', textContent: I.label(topic), className: I.isOwn(topic) ? 'mine' : '', onclick: () => { pen.topic = topic; drawTopics(); } });
      b.dataset.topic = topic;
      if (I.isOwn(topic)) b.setAttribute('aria-label', `我的词：${I.label(topic)}`);
      return b;
    }));
    drawTopics();
  }
  function drawWrite() {
    const v = M.view(match, 'author');
    if (!pen) pen = v.relay && !v.target ? idea(I.ANY) : { word: v.target || '', topic: v.topic }; // 接力先给一个词，不想要再换
    $('write-title').textContent = v.relay ? '给大家起个头，先别让人看到' : '写一个谜底，别让对方看到';
    $('write-note').textContent = v.relay ? '用这个词，换一个，或者自己写。选了范围，换词就从里面抽。' : '范围和字数会告诉对方。';
    $('idea').textContent = v.relay ? '换一个词' : '想不出来，给我一个';
    $('written').textContent = v.relay ? '就传这个词' : '用这个词出题';
    $('pen').value = pen.word;
    if (I.isOwn(pen.topic) && !packOf(pen.topic)) pen.topic = I.ANY; // 词包已经删了
    fillTopics();
  }
  $('pen').oninput = () => { pen.word = $('pen').value; };
  const idea = (topic, now = '') => I.pick(topic, [...match.games.map((_, r) => M.view(match, 'author', r).target), now], Math.random, (packOf(topic) || {}).words);
  $('idea').onclick = () => {
    const x = idea(pen.topic, pen.word);
    if (match.mode === 'relay') x.topic = pen.topic; // 范围只管抽词，抽完不用跟着变
    pen.word = $('pen').value = x.word;
    pen.topic = x.topic;
    drawTopics();
    speak(`${x.word}，${I.label(x.topic)}`);
  };
  $('written').onclick = () => {
    const error = J.wordError(pen.word), v = M.view(match, 'author');
    if (error) return toast(error);
    const { word, topic } = pen;
    if (v.target && J.letters(v.target) === J.letters(word) && v.topic === topic) return show('edit'); // 没改，草稿照留
    ticket('author')({ type: 'write', word, topic });
  };
  $('rewrite').onclick = () => { pen = null; show('write'); };
  /* 输入法选字时的回车不算提交 */
  const onEnter = (id, button) => $(id).addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $(button).click(); } });
  onEnter('pen', 'written');
  onEnter('answer', 'confirm');
  function drawJudge(v) {
    $('judge-title').textContent = `对方的答案：${v.guesses[v.guesses.length - 1].word}`;
    $('judge-target').textContent = `谜底：${M.view(match, 'author').target}`;
    $('judge-no').textContent = v.left ? '不对，去改线索' : '不对，本题结束';
  }
  const verdict = ok => () => ticket('author')({ type: 'judge', ok });
  $('judge-yes').onclick = verdict(true);
  $('judge-no').onclick = verdict(false);

  // —— 软键盘弹出时，把画面压到剩下的高度里，按钮不被挡住 ——
  const vp = window.visualViewport;
  /* 只在可视高度变化或换屏时收起紧凑布局：若随失焦收起，点按钮的瞬间版面会跳走 */
  function fitKeyboard(e) {
    const app = $('app'), low = vp ? vp.height < 480 : false, on = low && ((document.activeElement || {}).tagName === 'INPUT' && ['write', 'guess'].includes(screen) || (!!e && app.classList.contains('typing')));
    app.classList.toggle('typing', on);
    document.body.classList.toggle('typing', on);
    if (on) { app.style.setProperty('--vh', vp.height + 'px'); app.style.setProperty('--vt', vp.offsetTop + 'px'); }
    if (screen === 'guess') drawChoice();
  }
  if (vp) ['resize', 'scroll'].forEach(t => vp.addEventListener(t, fitKeyboard));
  ['pen', 'answer'].forEach(id => $(id).addEventListener('focus', fitKeyboard));

  function drawGuess(v) {
    const now = v.snapshots[v.snapshots.length - 1], prev = v.snapshots[v.snapshots.length - 2];
    const change = prev ? E.diff(prev, now) : { added: [], removed: [] }, isNew = (no, id) => change.added.some(x => x.no === no && x.id === id);
    $('gone').hidden = !change.removed.length;
    $('gone').textContent = changeText(change.removed, '这一版去掉了');
    $('clues').style.setProperty('--n', now.length); // 组数与最宽的一组决定卡片大小
    $('clues').classList.toggle('with-rel', now.some(c => c.rel));
    $('clues').style.setProperty('--m', Math.max(2, ...now.map(c => 1 + c.attrs.length)));
    $('guess-title').textContent = v.relay ? `第 ${v.step + 1} 棒：这些图标说的是什么？` : v.party ? `第 ${v.snapshots.length} 版线索，最先喊对的人得 ${v.worth} 分` : `第 ${v.snapshots.length} 版线索，还能猜 ${v.left} 次，这次猜中得 ${v.worth} 分`;
    $('clues').replaceChildren(...now.map(c => {
      const row = make('div', { className: 'crow' }, `<b aria-hidden="true">${c.no}<small>${c.no > 1 ? '相关' : '谜底'}</small></b>`);
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', `第 ${c.no} 组，${c.no > 1 ? '相关事物' : '谜底本身'}`);
      if (c.rel) {
        const fresh = isNew(c.no, c.rel);
        const b = make('button', { type: 'button', className: 'rel', onclick: () => showRel(c.rel) }, `${svg(c.rel)}<span>${c.no} ${RELS[c.rel].name}</span>` + (fresh ? '<i>新</i>' : ''));
        b.setAttribute('aria-label', `第 ${c.no} 组和谜底的关系：${RELS[c.rel].name}${fresh ? '，新增' : ''}，点按看解释`);
        row.firstElementChild.replaceWith(b);
      }
      [c.cls, ...c.attrs].forEach((id, i) => {
        const fresh = isNew(c.no, id);
        const b = make('button', { type: 'button', className: i ? '' : 'cls', onclick: () => showMeaning(id, false) },
          svg(id) + `<span>${ICONS[id].name}</span>` + (fresh ? '<i>新</i>' : ''));
        b.dataset.icon = id;
        b.dataset.cat = ICONS[id].cat;
        tip(b, id);
        b.setAttribute('aria-label', `第 ${c.no} 组${i ? '属性' : '物类'}，${ICONS[id].name}${fresh ? '，新增' : ''}，点按看词义`);
        row.append(b);
      });
      return row;
    }));
    $('choices').hidden = !!v.relay || (!!v.free && !v.party);
    $('choices').setAttribute('aria-label', v.party ? '谁最先喊对' : '六个候选词');
    $('answer').hidden = !!v.party;
    $('reply').hidden = !v.free && !v.relay;
    if (v.free || v.relay) {
      $('reply-hint').textContent = v.relay ? (v.step < v.relay.length - 1 ? `下一棒${NAME[v.relay[v.step + 1]]}只看得到你写的词。` : '这是最后一棒，写完就揭晓。') : `提示：${hintOf(v)}。${v.party ? `${NAME[M.roles(match).author]}来点最先喊对的人。` : v.guesses.length ? `不是：${v.guesses.map(x => x.word).join('、')}` : ''}`;
      $('answer').value = choice || '';
    }
    if (v.party) {
      $('choices').replaceChildren(...[...v.party, J.NOBODY].map(k => {
        const b = make('button', { type: 'button', textContent: k === J.NOBODY ? '没人猜中' : NAME[k], onclick: () => { choice = k; drawChoice(); } });
        b.dataset.word = k;
        return b;
      }));
      return drawChoice();
    }
    $('choices').replaceChildren(...v.words.map(w => {
      const out = v.guesses.some(x => x.word === w);
      const b = make('button', { type: 'button', textContent: w, onclick: () => {
        if (out) return toast(`「${w}」已排除，换一个`);
        if (record.quick) return ticket('guesser')({ type: 'guess', word: w });
        choice = w;
        drawChoice();
      } });
      b.dataset.word = w;
      b.setAttribute('aria-disabled', out);
      if (out) b.setAttribute('aria-label', w + '，已排除');
      return b;
    }));
    drawChoice();
  }
  const blankChoice = () => (match.mode === 'party' ? '先点谁喊对了' : match.mode === 'relay' ? '先写一个词' : match.mode === 'free' ? '先写下答案' : record.quick ? '点一个词就猜' : '先选一个词');
  $('answer').oninput = () => { choice = $('answer').value.trim() || null; drawChoice(); };
  function drawChoice() {
    $('choices').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.word === choice));
    $('confirm').textContent = match.mode === 'party' ? (!choice ? blankChoice() : choice !== J.NOBODY ? `${NAME[choice]}猜中了，看谜底` : M.view(match, 'guesser').left > 1 ? '没人猜中，补线索' : '没人猜中，看谜底') : match.mode === 'relay' ? (choice ? `写好了，${M.view(match, 'guesser').step < M.view(match, 'guesser').relay.length - 1 ? '传下去' : '揭晓'}` : blankChoice()) : $('app').classList.contains('typing') ? '就猜这个' : choice ? `就猜「${choice}」` : blankChoice();
    $('confirm').setAttribute('aria-disabled', !choice);
  }
  $('confirm').onclick = () => {
    if (!choice) return toast(blankChoice() + (record.quick && !M.ownWord(match) ? '' : '，再确认'));
    ticket('guesser')({ type: 'guess', word: choice });
  };

  /* AI 出题时，说明相关事物原本指什么 */
  function notes(v, r) {
    if (!byAi(r)) return [];
    return v.snapshots[v.snapshots.length - 1].filter(c => c.no > 1)
      .map(c => make('p', { textContent: `第 ${c.no} 组想说的是：${BOOK[v.target].links.find(l => l.cls === c.cls).note}` }));
  }
  /* 最少图标：列出别的两图标说法。最多几条，玩家用过的不重复列 */
  const DUETS = 4;
  function duetBox(v) {
    const id = s => s.flatMap(c => [c.no, c.cls, ...c.attrs]).join(), used = v.snapshots.map(id), all = A.duets(v.target, v.words).filter(s => A.ease(v.target, s) < 3), list = all.filter(s => !used.includes(id(s)));
    if (!list.length) return all.length ? [say('这个词只有你用的这一种两图标说法。')] : [];
    const box = make('section', { className: 'duets' }, `<h3>${v.result.reason === 'hit' ? '还能这样说' : '可以这样说'}</h3><p>说得通、AI 也听得懂的两图标说法共 ${all.length} 种${list.length > DUETS ? `，列出最顺口的 ${DUETS} 种` : ''}。</p>`), row = make('div', { className: 'duet-row' });
    row.append(...list.slice(0, DUETS).map(s => { const k = s[1] ? s[1].cls : s[0].attrs[0], el = make('figure', {}, `${svg(k)}<figcaption>${s[1] ? '相关' : ''}${ICONS[k].name}</figcaption>`); return el; }));
    box.append(row);
    return [box];
  }
  /* 某一题的完整依据，结算页和总成绩页共用 */
  function ledger(v, r) {
    if (v.pair) return twinLedger(v, r);
    if (v.relay) return relayLedger(v, r === undefined ? M.round(match) : r);
    if (v.card) return cardLedger(v);
    const { reason, attempt, by, points } = v.result;
    const lines = v.party && v.guesses.map(g => (g.ok ? `${NAME[g.word]}猜中` : '没人猜中'));
    const why = v.party && reason === 'hit' ? `${NAME[v.guesses[attempt - 1].word]}看到第 ${attempt} 版猜中，和出题的${NAME[M.roles(match, r).author]}各得 ${points} 分。三版依次值 ${J.POINTS.join('、')} 分。`
      : v.party && reason === 'miss' ? '三版都没人猜中，不得分。' : reason === 'hit' ? `第 ${attempt} 次猜中得 ${points} 分。三次依次值 ${J.POINTS.join('、')} 分。`
      : reason === 'miss' ? '三次猜测都不对，不得分。' : `${solo() ? '你' : NAME[M.roles(match, r)[by]]}${v.result.late ? '没赶上限时' : '放弃'}，不得分。`;
    return [
      make('p', {}, v.target === null ? '没有写谜底' : `谜底是 <strong>${esc(v.target)}</strong>`), make('p', { textContent: why }), ...askButton(v), ...(v.few ? duetBox(v) : ofAi(r) ? teachBox(v) : []),
      ...v.snapshots.map((snap, i) => {
        const g = v.guesses[i], box = make('section', {}, `<h3>第 ${i + 1} 版：${lines && g ? esc(lines[i]) : g && g.word === J.NOBODY ? 'AI 分不清，没有猜' : g ? `猜「${esc(g.word)}」${g.ok ? (v.free && J.letters(g.word) !== J.letters(v.target) ? '✓ 出题者判对' : '✓ 正确') : '✕ 不对'}` : '没有猜'}</h3>`);
        box.append(...snap.map(c => clueRow(c)));
        if (g && solo() && !(byAi(r) && g.ok)) box.append(...explain(v, i, v.target, r));
        return box;
      }), ...notes(v, r)];
  }

  /* 默契挑战：两份配图上下对照，标出一样的，再给一个聊天话头 */
  function twinLedger(v, r) {
    const { reason, points, same, by } = v.result, role = M.roles(match, r), who = [NAME[role.author], NAME[role.guesser]];
    const out = [make('p', {}, `词是 <strong>${v.target}</strong>`), make('p', { textContent: reason === 'giveup' ? `${NAME[role[by]]}${v.result.late ? '没赶上限时' : '放弃'}，不得分。` : `有 ${points} 个图标一样，得 ${points} 分。第 1 组对第 1 组；相关事物要物类相同，才接着比属性。` })];
    v.snapshots.forEach((snap, i) => {
      const box = make('section', {}, `<h3>${esc(who[i])}的配图</h3>`);
      box.append(...snap.map(c => clueRow(c, same && same[i ? 'b' : 'a'])));
      out.push(box);
    });
    const odd = same && v.snapshots.map((snap, i) => snap.flatMap(c => [c.cls, ...c.attrs].filter(id => !same[i ? 'b' : 'a'].includes(`${c.no}:${id}`)))[0]);
    if (odd && odd.some(Boolean)) out.push(make('p', { className: 'talk', textContent: '聊一聊：' + odd.map((id, i) => id && `${who[i]}为什么选「${ICONS[id].name}」？`).filter(Boolean).join('') }));
    return out;
  }

  /* 接力翻译：从头到尾一棒一棒摊开，标出在哪里变了样 */
  const relayWords = v => [v.target, ...v.guesses.map(g => g.word)];
  function relayLedger(v, r) {
    const { drift, reason, late } = v.result, same = v.same || [], who = v.relay.map(k => NAME[k]), words = relayWords(v), out = [];
    if (v.target === null) return [say('还没写词就收场了。')];
    out.push(make('p', { className: 'leg' }, `<b>${esc(who[0])}</b>起头写下<strong>${esc(v.target)}</strong>`));
    v.snapshots.forEach((snap, i) => {
      const box = make('section', {}, `<h3>${esc(who[2 * i])}给「${esc(words[i])}」配图</h3>`), g = v.guesses[i];
      box.append(...snap.map(c => clueRow(c)));
      if (g) box.append(make('p', { className: 'leg' + (drift.includes(i) ? ' off' : '') }, `<b>${esc(who[2 * i + 1])}</b>看成<strong>${esc(g.word)}</strong><small>${drift.includes(i) ? '变了' : J.letters(g.word) === J.letters(words[i]) ? '✓ 没变' : '✓ 意思一样'}</small>`));
      if (g && (drift.includes(i) || same.includes(i))) { // 字面不同的，由大家定算不算变
        const b = make('button', { type: 'button', className: 'same-btn', textContent: same.includes(i) ? '改回「变了」' : '意思一样，算没变', onclick: () => remark(r, i) });
        b.dataset.leg = i;
        b.setAttribute('aria-label', `「${words[i]}」和「${g.word}」：${b.textContent}`);
        box.append(b);
      }
      out.push(box);
    });
    if (reason === 'giveup') out.push(say(`传到${who[v.step]}这里${late ? '没赶上限时' : '停下了'}。`));
    if (drift.length) { const i = drift[0]; out.push(make('p', { className: 'talk', textContent: `聊一聊：${who[2 * i]}想说「${words[i]}」，${who[2 * i + 1]}从哪个图标想到了「${words[i + 1]}」？` })); }
    return out;
  }
  /* 标成意思一样，或取消。结算页和回看弹层都能点，点完留在原处 */
  function remark(r, i) {
    const x = M.mark(match, r, i);
    if (x.error) return toast(x.error);
    match = x.state;
    save();
    if (screen === 'stale') { if (sheet.open) sheet.close(); return; }
    const v = M.view(match, 'guesser', r), box = sheet.open ? $('sheet-content').querySelector('.ledger') : $('ledger'), top = box.scrollTop, outer = $('sheet-content').scrollTop;
    if (sheet.open) { drawRelayFinal(); $('sheet-title').textContent = relayName(v, r); } else { $('done-title').textContent = relayTitle(v); $('done').classList.toggle('hit', v.result.points > 0); }
    box.replaceChildren(...ledger(v, r));
    box.scrollTop = top;
    $('sheet-content').scrollTop = outer;
    const b = box.querySelector(`[data-leg="${i}"]`);
    if (b) b.focus({ preventScroll: true });
    speak(M.results(match)[r].drift.includes(i) ? '算变了' : '算没变');
  }
  const relayName = (v, r) => `第 ${r + 1} 条：${relayEnd(v.result, v)}`;
  const literal = v => { const w = relayWords(v).map(J.letters); return w.every(x => x === w[0]); }; // 一个字都没变
  const relayEnd = (x, v) => (x.reason !== 'relay' ? '没传完' : !x.drift.length ? (literal(v) ? '原样传到' : '意思没变') : x.points ? '绕一圈又回来了' : `变了 ${x.drift.length} 次`);
  function relayTitle(v) {
    const words = relayWords(v), last = words[words.length - 1];
    return v.result.reason !== 'relay' ? '这条没传完' : !v.result.points ? `「${v.target}」传成了「${last}」` : v.result.drift.length ? `绕了一圈，又回到「${v.target}」` : literal(v) ? `「${v.target}」原样传到了` : `「${v.target}」的意思没变`;
  }

  function drawDone(v) {
    const { points, reason } = v.result;
    $('done-title').textContent = v.card ? '谜题做好了' : v.relay ? relayTitle(v) : reason === 'pair' ? ['一个都没对上，得 0 分', '对上 1 个，得 1 分', '对上 2 个，得 2 分', '三个全对上，得 3 分'][points] : v.party && reason === 'hit' ? `${NAME[v.guesses[v.result.attempt - 1].word]}猜中了，和${NAME[M.roles(match).author]}各得 ${points} 分` : v.party && reason === 'miss' ? '三版都没人猜中，得 0 分' : v.result.late ? '时间到，得 0 分' : reason === 'hit' ? `${ofAi() ? 'AI ' : ''}猜中了，得 ${points} 分` : reason === 'miss' ? '三次都没猜中，得 0 分' : '已放弃，得 0 分';
    $('done').classList.toggle('hit', points > 0 || !!v.card);
    $('burst').replaceChildren(...(points || v.card ? Array.from({ length: 12 }, (_, i) => { const el = make('i'); el.style.setProperty('--a', i * 30 + 'deg'); return el; }) : []));
    $('ledger').replaceChildren(...ledger(v));
    $('ledger').scrollTop = 0;
    drawGo();
  }
  /* 能不能省掉下一题开头的遮屏页：换由按钮上写明谁接手、谁别看 */
  const skipCover = () => record.quick && isTwo(match.mode) && !M.over(match);
  function drawGo() {
    if (isCard()) { $('go').textContent = '再出一道'; return; }
    if (!skipCover()) { $('go').textContent = match.mode === 'relay' ? (M.over(match) ? '看全部接力' : `下一条，由${NAME[M.roles(match, M.round(match) + 1).author]}起头`) : M.over(match) ? '看总成绩' : '下一题'; return; }
    const role = M.roles(match, M.round(match) + 1);
    $('go').replaceChildren(`我是${NAME[role.author]}，${{ duo: '看下一题谜底', free: '写下一题谜底', pair: '先配下一题' }[match.mode]}`, make('small', { textContent: `${NAME[role.guesser]}请先别看屏幕` }));
  }
  $('go').onclick = () => {
    if (isCard()) return start('card');
    if (M.over(match)) return show('final');
    const skip = skipCover(), r = M.next(match, M.round(match));
    if (r.error) return toast(r.error);
    match = r.state;
    pen = null;
    draft();
    if (skip) show(phaseScreen(M.view(match, 'guesser').phase)); else enter();
    save();
  };

  // —— 总成绩 ——
  /* 默契挑战没有过关线，只给一句评语。分档凭感觉定，待真人试玩后再调 */
  const bond = sum => (sum >= 14 ? '心有灵犀' : sum >= 10 ? '很合拍' : sum >= 6 ? '有点默契' : '各有各的想法');
  /* 聚会模式的名次，高分在前 */
  const ranking = () => Object.entries(M.scores(match)).sort((x, y) => y[1] - x[1]);
  const winners = () => { const list = ranking(), top = list[0][1], who = list.filter(x => x[1] === top).map(x => NAME[x[0]]); return !top ? '这一局没人得分' : who.length > 1 ? `${who.join('、')}并列第一，${top} 分` : `${who[0]}赢了，${top} 分`; };
  function drawFinal() {
    $('fresh').textContent = match.mode === 'relay' ? '再传一局' : '换新题再来';
    if (match.mode === 'relay') return drawRelayFinal();
    const party = match.mode === 'party';
    const sum = M.total(match), line = M.passOf(match.level), pass = sum >= line;
    const twin = match.mode === 'pair', few = match.mode === 'few';
    $('final-title').textContent = party ? winners() : twin ? `${bond(sum)}：${sum} / ${M.MAX} 分` : `${pass ? '过关' : '没过关'}：${sum} / ${M.maxOf(match.level)} 分`;
    $('again').hidden = M.ownWord(match) || twin; // 谜底是现写的，或已经看过对方怎么配，没有重玩的意义
    const key = match.mode + '-' + match.level;
    if (!party && !rerun && !(record.best[key] >= sum)) { record.best[key] = sum; keep(); }
    if (daily && record.daily[daily] === null) { record.daily[daily] = sum; keep(); }
    if (!party && match.mode !== 'few' && !rerun && !record.log.some(x => x.id === match.id)) { record.log = P.add(record.log, P.digest(match, M.dayOf(new Date()), mate)); keep(); }
    $('final-text').textContent = (daily ? `${dayName(daily)}的每日挑战。${streakText(daily)}` : '') + (party ? '猜中的人和出题的人都得分。点一题可看线索。' : twin ? '每个一样的图标得 1 分。点一题可看两人的配图。' : (pass ? `过关线是 ${line} 分。` : `离过关还差 ${line - sum} 分。`) + '点一题可看依据。');
    const [recap, ...more] = recapBox();
    $('board').replaceChildren(recap, ...M.results(match).map((x, r) => {
      const v = M.view(match, 'guesser', r), role = M.roles(match, r), name = k => (solo() ? (role[k] === 'ai' ? 'AI ' : '你') : NAME[role[k]]);
      const end = x.late ? '超时' : party && x.reason === 'hit' ? `${NAME[v.guesses[x.attempt - 1].word]}猜中` : party && x.reason === 'miss' ? '没人猜中' : x.reason === 'hit' ? `第 ${x.attempt} 次猜中` : x.reason === 'miss' ? '三次没中' : x.reason === 'pair' ? `一样的 ${x.points} 个` : '放弃';
      return make('button', { type: 'button', onclick: () => {
        const box = make('div', { className: 'ledger' });
        box.append(...ledger(v, r));
        openSheet(`第 ${r + 1} 题：得 ${x.points} 分`, [box], [['关闭', null, true]]);
      } }, `<b>${r + 1}</b><span>${v.target === null ? '（没写）' : esc(v.target)}</span><small>${esc((twin || few ? '' : `${name('author')}出题，`) + end)}</small><i>${x.points} 分</i>`);
    }), ...more, make('p', { className: 'seed', textContent: twin ? (mate ? `和${mate} · ` : '') + `本局种子 ${match.seed}` : (few ? '最少图标' : `${LEVEL[match.level][0]}难度`) + (match.deck === 'all' ? '' : ` · ${deckName(match.deck)}题包`) + (mate ? ` · 和${mate}` : '') + (M.ownWord(match) ? '' : ` · 本局种子 ${match.seed}`) }));
    $('board').scrollTop = 0;
  }
  function drawRelayFinal() {
    const list = M.results(match).map((x, r) => ({ x, r, v: M.view(match, 'guesser', r) })).filter(o => o.x), intact = M.total(match), turns = list.reduce((n, o) => n + o.x.drift.length, 0);
    $('final-title').textContent = !turns ? intact ? '一个词都没走样' : '这一局没有传完的' : intact === list.length ? '绕来绕去，都回来了' : '看看这些词变成了什么';
    $('final-text').textContent = '点一条，看它是在谁手里变的。';
    $('again').hidden = true;
    const box = make('div', { id: 'recap' });
    box.append(facts([[`${intact}/${list.length}`, '条传回原词'], [`${turns} 次`, '中途变样']]));
    $('board').replaceChildren(box, ...list.map(({ x, r, v }) => make('button', { type: 'button', className: 'chain', onclick: () => {
      const all = make('div', { className: 'ledger' });
      all.append(...ledger(M.view(match, 'guesser', r), r));
      openSheet(relayName(M.view(match, 'guesser', r), r), [all], [['关闭', null, true]]);
    } }, `<b>${r + 1}</b><span>${v.target === null ? '（没写）' : relayWords(v).map(esc).join(' → ')}</span><small>${esc(NAME[v.relay[0]])}起头，${relayEnd(x, v)}</small>`)));
    $('board').scrollTop = 0;
  }
  /* 几个一眼能看懂的数 */
  const facts = list => { const ul = make('ul', { className: 'facts' }); ul.append(...list.filter(Boolean).map(([n, t]) => make('li', {}, `<b>${n}</b>${t}`))); return ul; };
  const accord = () => [Math.round(100 * M.total(match) / M.maxOf(match.level)) + '%', '默契度'];
  function recapBox() {
    if (match.mode === 'pair') {
      const { best } = M.recap(match), box = make('div', { id: 'recap' }), all = M.results(match).filter(x => x.points === 3).length;
      box.append(facts([accord(), [`${all} 题`, '三个全对上']]), say(best ? `最合拍的一题：「${best.target}」，都选了${best.icons.map(id => `「${ICONS[id].name}」`).join('')}。` : '这一局一个都没对上。点开每题，聊聊各自是怎么想的。'));
      return [box];
    }
    if (match.mode === 'few') {
      const tale = M.story(match), missed = match.games.reduce((n, g) => n + g.guesses.filter(x => x.word === J.NOBODY).length, 0);
      return [recapOf([facts([accord(), [`${tale.first}/${tale.size}`, '一次就中'], [`${missed} 次`, 'AI 没把握']]), say('点开每题，看还有哪些两图标的说法。')]), ...oopsBox(tale)];
    }
    const { points, best } = M.recap(match), tale = M.story(match), who = k => (solo() ? (k === 'ai' ? 'AI ' : '你') : NAME[k]);
    const before = rerun || match.mode === 'party' ? null : P.summary(record.log.filter(x => x.id !== match.id))[solo() ? 'solo' : 'two'].top[0];
    const out = [facts([match.mode === 'party' ? null : accord(), [`${tale.first}/${tale.size}`, '一次就中'], best && [`${best.icons} 个`, before && best.icons < before.icons ? '最少图标，新纪录' : '最少图标']]), make('div', { textContent: match.mode === 'party' ? ranking().map(([k, n]) => `${NAME[k]} ${n} 分`).join('，') + '。' : Object.keys(points).map(k => `${who(k)}出题共得 ${points[k]} 分`).join('，') + '。' })];
    if (best) {
      const row = make('div', { className: 'icons' }, best.snapshot.map(c => `<b>${c.no}</b>` + [...(c.rel ? [c.rel] : []), c.cls, ...c.attrs].map(svg).join('')).join(''));
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', best.snapshot.map(c => `第 ${c.no} 组：${names(c)}`).join('；'));
      out.push(make('div', { textContent: `最精炼的线索：第 ${best.round + 1} 题，${best.icons} 个图标说出「${best.target}」。${best.rivals ? `当时还有 ${best.rivals} 个词同样说得通，${solo() ? '运气不错' : '很有默契'}。` : ''}` }), row);
    }
    return [recapOf(out), ...oopsBox(tale)];
  }
  const recapOf = out => { const box = make('div', { id: 'recap' }); box.append(...out); return box; };
  /* 放在六题下面，小屏先看全六题 */
  function oopsBox({ oops }) {
    if (!oops) return [];
    const { round, target, word, why } = oops;
    return [make('div', { id: 'oops', textContent: `最有趣的误会：第 ${round + 1} 题，「${target}」被猜成「${word}」${why ? `，多半是第 ${why.no} 组「${anyName(why.id)}」惹的` : M.ownWord(match) ? '' : '。当时线索两边都说得通，也不奇怪'}。` })];
  }
  /* 战绩只有分数和口令，不含谜底 */
  $('share').onclick = () => {
    if (match.mode === 'relay') return shareText(['图标翻译社 · 接力翻译', ...M.results(match).map((x, r) => x && relayWords(M.view(match, 'guesser', r))).filter(w => w && w[0] !== null).map(w => w.join(' → '))], '你也来传一条：', location.origin + location.pathname, '这里有你们写过的词，不想发的可以先删掉。');
    const sum = M.total(match), twin = match.mode === 'pair', party = match.mode === 'party', own = M.ownWord(match), page = location.origin + location.pathname;
    shareText([`图标翻译社 · ${daily ? `${dayName(daily)}每日挑战` : MODE[match.mode]}${plain(match.mode) ? '' : ` · ${LEVEL[match.level][0]}`}${match.deck === 'all' ? '' : ` · ${deckName(match.deck)}题包`}`,
      party ? `${winners()}（${ranking().map(([k, n]) => `${NAME[k]} ${n}`).join('，')}）` : `${sum}/${M.maxOf(match.level)} 分，${twin ? bond(sum) : sum >= M.passOf(match.level) ? '过关' : '没过关'}（${M.results(match).map(x => x.points).join(' ')}）`], own ? '你也来出题：' : twin ? '同样六个词，你们俩能对上几个：' : `同样${COUNT[M.sizeOf(match.level)]}题，换你来：`, own ? page : `${page}?six=${M.code(match)}`,
      twin ? '不含题目里的词。朋友两人打开链接，会给同样的六个词配图。' : own ? '不含谜底。谜底是你们自己写的，朋友打开链接后要另写。' : '不含谜底。朋友打开链接会玩到同样的题。');
  };
  /* lines 是战绩，call 和 link 是邀请的话和网址，tip 说明里面有什么 */
  function shareText(lines, call, link, tip) {
    const web = /^https?:$/.test(location.protocol);
    const box = make('textarea', { readOnly: match.mode !== 'relay', value: [...lines, ...(web ? [call, link] : [])].join('\n') });
    box.setAttribute('aria-label', '要发送的文字');
    const copy = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(box.value); ok = true; } catch (e) {
        box.focus(); box.select();
        try { ok = document.execCommand('copy'); } catch (x) { /* 留给玩家手动复制 */ }
      }
      note.textContent = ok ? '已复制，去粘贴给朋友吧。' : '没能自动复制，请长按上面的文字手动复制。';
    };
    const note = make('p', { textContent: tip });
    note.setAttribute('role', 'status');
    if (!web) note.textContent += '现在是从本地文件打开的，没有可以发送的链接。';
    openSheet('发给朋友', [box, note], [['关闭', null]]);
    $('sheet-actions').append(make('button', { type: 'button', className: 'primary', id: 'copy', textContent: '复制', onclick: copy })); // 复制后不关闭，好看到结果
  }
  $('again').onclick = () => replay(match.mode, match.seed, { level: match.level, bank: match.bank, deck: match.deck, close: match.close, partner: mate });
  /* 同样的六题再玩一次：AI 出题换一条线索路径，不计最好成绩 */
  function replay(mode, seed, more) {
    begin(mode, seed, { ...more, again: true, take: match && match.seed === seed ? (match.take + 1) % 1000 : 1 });
    if (match.mode === 'solo') toast('谜底不变，AI 会尽量换一种线索');
  }
  $('fresh').onclick = () => { // 换题不换规则：难度、题包、人数、名字和搭档都照旧
    const { mode, level, deck, players, names } = match, seed = nextSeed === null ? M.fresh(usedFor(mode), Math.random, 60, mode, deck) : newSeed(mode);
    begin(mode, seed, { level, deck, players, names, partner: mate });
  };

  // —— 菜单与玩法 ——
  $('menu').onclick = () => {
    const actions = [['关闭', null, true], ['回首页', goHome]];
    if (['write', 'edit', 'guess'].includes(screen) && !isCard()) {
      const send = ticket(M.seat(match)), relay = match.mode === 'relay';
      actions.splice(1, 0, [relay ? '不传了' : '放弃本题', () => openSheet(relay ? '这条不传了？' : '放弃这一题？', [make('p', { textContent: relay ? '这一条到此为止，直接揭晓前面几棒。' : match.mode === 'pair' ? '本题记 0 分，直接看结果。' : '本题记 0 分，并公布谜底。' })],
        [['取消', null, true], [relay ? '揭晓' : '放弃', () => send({ type: 'giveup' })]])]);
    }
    if (screen === 'done' && match.mode === 'relay' && !M.over(match)) actions.splice(1, 0, ['就到这，看全部', () => show('final')]);
    openSheet('菜单', [make('p', { textContent: canSave ? '进度已自动保存，回首页后可以继续。' : '这个浏览器不能保存进度。回首页后可以继续，关闭或刷新网页就不行了。' }), ...(screen === 'edit' && E.count(st) ? [clearButton()] : []), soundButton(), quickButton(), make('p', { className: 'fine', textContent: QUICK })], actions);
  };

  $('help').onclick = $('home-help').onclick = () => openSheet('玩法', [make('ol', {}, [
    '首页先选单人、双人或聚会，再选玩法、难度和题包。选过的都会记住，下次点「再来一局」直接开始。',
    '一局六题，两边轮流出题。出题者用图标描述谜底，搭档从六个候选词里猜。',
    `每题最多猜三次，依次猜中得 3、2、1 分。总分 ${M.PASS} 过关，满分 ${M.MAX}。`,
    '出题：点下方图标就会放进去，物类自动开新的一组，属性跟着刚动过的组；想换地方就先点空格，或把放好的图标拖过去。第 1 组说谜底本身，必须有一个物类；第 2、3 组说相关事物，例如它吃什么、住哪里。',
    '每组最多三个不同属性，全部图标最多八个。点已放的图标可移除，菜单里可以清空。一时想不到放哪个，点「找图标」按意思查。',
    '熟练和进阶难度限制每版的图标数，依次最多 4、6、8 个和 3、5、8 个，双方都一样。极简只玩四题，每版最多三个图标，8 分过关。进阶的六个候选词也更像，从同类的词里挑最接近的。',
    '自由出题：两人轮流自己写谜底，对方看图标写答案。写得和谜底不一样时，由出题者判对不对。',
    '还可以给相关事物写关系，例如「动物＋黑白，需要，植物＋细长」。点组号旁的「＋关系」，算一个图标。默契挑战和最少图标没有。',
    '每日挑战：每天一套题，当天谁打开都一样。和 AI 玩，熟练难度，成绩只记第一次。',
    '默契挑战：两人先后给同一个词各配最多三个图标，中途不商量。配完一起揭晓，一样的图标每个 1 分，六题满分 18。',
    '看图抢答：在「聚会模式」里，可以按座位填名字。三到六人轮流写谜底、配图标，其他人看着图标喊答案。第 1、2、3 版猜中，猜中的人和出题的人各得 3、2、1 分，各算各的。',
    '接力翻译：也在「聚会模式」里，三到六人。起头的人写一个词并配图标，下一位只看图标写词，再下一位只看那个词配图标，一路传下去，最后揭晓词是怎么变的。写法不同、意思一样的词，揭晓后可以点一下改成没变。每次最多五个图标，不比分。',
    '题包：在单人或双人页选自然、生活或人文，六题都出自这个题包。发给朋友的链接会带上题包。',
    '个人档案：在首页查看猜中率、一次就中的比例、平均用几个图标和最精炼的线索，只保存在当前浏览器里。两人局先在「双人合作」里点「和谁玩」选好搭档，就能按人分开看。里面的「默契词典」列出你们用同一个图标说通过哪些词。',
    '认图标：在「单人游戏」里，十个图标只看图选意思，适合开局前热身。认错的下一轮会再出现。',
    '最少图标：在「单人游戏」里。六个词都由你出题，每版只有两个图标，物类已经放好，再挑一个。AI 有把握才猜，几个词分不清时就不猜，照样用掉一次机会。结算时会列出别的说法。',
    '谜题卡片：在「单人游戏」里。写一个谜底，配好图标，做成一张图片和一个链接。朋友打开链接就能猜，最多三次，不用和你同时在线。打完一题后，结算页也能把那条线索「发给朋友猜」。',
    '我的词：在「双人合作」和「聚会模式」页。自己写几包词，例如同事的名字、大家看过的剧，写谜底时选中就从里面抽。词包的名字会当作范围告诉猜的人。只保存在当前浏览器里。',
    '出题限时：选好人数后可以打开，每版线索限 60 或 30 秒。时间到按放好的图标发布，发布不了就记 0 分。',
    '发布后线索锁定。猜错的词会排除，再发布前至少改动一组内容，只换顺序不算。',
    'AI 按图标算分：第 1 组物类对上加 4；相关事物的物类对上加 2、对不上减 2；属性对上加 2、对不上减 1。较远的联想只加 1，意思相近的图标（例如「发光」和「闪烁」）不加不扣。关系说对加 1，不对不扣；「不是」后面的属性，哪个词有就扣它 2 分。分最高的就是它的答案，同分抽签。',
    '合理的联想 AI 没认出来，可以在结算页教它，从下一局起生效。「单人游戏」里的「AI 笔记」能查看和忘掉。',
    '快速操作：在菜单或「和谁玩」里打开。发布和选候选词都点一下就算；两人局看完结算，下一位直接接着出题。',
    '原题重玩：谜底不变，AI 会尽量换一种线索。不计最好成绩。',
    '长按图标可看它的多种意思。图标上有「？」，是你认图标时看错过的，换个更好认的更稳妥。'
  ].map(x => `<li>${x}</li>`).join(''))], [['知道了', null, true]]);

  // —— 新手教学：三课。先猜，再出题，最后学关系 ——
  const DEMO = [{ no: 1, cls: 'animal', attrs: ['bw'] }, { no: 2, cls: 'plant', attrs: ['slim'] }], NOT = { no: 2, rel: 'not', cls: 'animal', attrs: ['stripe'] };
  const pick = fn => ['斑马', '熊猫', '老虎'].map(w => [w, () => fn(w)]);
  function demo(step, note) {
    if (step === 1) openSheet('新手教学 1/3：猜一猜', [clueRow(DEMO[0]), say('搭档只能用图标告诉你答案。第 1 组说的是谜底本身：动物，黑白。你觉得是哪个？')],
      pick(w => demo(2, w === '老虎' ? '老虎不是黑白的。熊猫和斑马才说得通，可到底是哪个？' : `「${w}」说得通，可${w === '熊猫' ? '斑马' : '熊猫'}也黑白相间，还分不清。`)));
    else if (step === 2) openSheet('新手教学 1/3：猜一猜', [say(note), ...DEMO.map(clueRow), say('搭档补了第 2 组，说的是相关事物：细长的植物。现在是哪个？')],
      pick(w => (w === '熊猫' ? demo(3) : demo(2, `不是「${w}」。想想谁离不开细长的植物？`))));
    else openSheet('对，是熊猫', [...DEMO.map(clueRow), say('细长的植物是竹子。「细长」只形容同组的植物，不是说熊猫细长。'), say('下一课换你出题：先说它是什么、什么样，猜错了再补相关事物。')], [['先学到这', null], ['下一课', practice, true]]);
  }
  function relLesson(note) {
    openSheet('新手教学 3/3：写关系', [say(note || '相关事物还能写上关系，少走弯路。还是黑白的动物，这次第 2 组前面多了「不是」：'), clueRow(DEMO[0]), clueRow(NOT), say('黑白的动物，不带条纹。是哪个？')],
      pick(w => (w === '熊猫' ? learned() : relLesson(w === '斑马' ? '斑马有条纹，「不是」正好排除了它。再看看：' : '老虎不是黑白的，也有条纹。再看看：'))));
  }
  function learned() {
    record.learned = true;
    keep();
    openSheet('学会了！', [make('ul', {}, ['第 1 组说谜底本身，第 2、3 组说相关事物。', '猜错不要紧，改一处线索再来，最多三次。', '关系可写可不写。有七种，例如「需要」「常在」「不是」。'].map(x => `<li>${x}</li>`).join('')), say('先玩一局极简：四题，每版最多三个图标。')], [['回首页', () => { if (screen === 'home') drawHome(); }],
      ['开始极简局', () => { invite = null; dropCode(); record.level = 'mini'; keep(); $('solo').onclick(); }, true]]);
  }
  $('demo').onclick = $('learn').onclick = () => demo(1);

  // —— 练习出题：亲手放图标，看 AI 猜。规则在 lesson.js，这里只画 ——
  function practice() {
    let s = L.create();
    const box = make('div', { id: 'lesson' }), line = make('p', { id: 'lesson-say' }), body = make('div');
    line.setAttribute('role', 'status');
    box.append(line, body);
    const row = g => {
      const r = s.groups[g], live = !L.over(s) && L.group(s) === g, el = make('div', { className: 'lrow' + (live ? ' live' : '') }, `<b>${g + 1}<small>${g ? '相关' : '谜底'}</small></b>` +
        r.slice(0, 3).map((id, i) => (id ? `<figure>${svg(id)}<figcaption>${ICONS[id].name}</figcaption></figure>` : `<figure class="empty">${i ? '属性' : '物类'}</figure>`)).join(''));
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', `第 ${g + 1} 组：${r.filter(Boolean).map(id => ICONS[id].name).join('，') || '还空着'}`);
      return el;
    };
    const act = (next, e) => {
      s = next;
      draw();
      if (e.detail) return; // 键盘操作时，换掉的按钮要接住焦点
      ($('sheet-actions').querySelector('.primary:not([aria-disabled="true"])') || body.querySelector('button') || $('sheet-title')).focus();
    };
    function draw() {
      const x = L.step(s), done = L.over(s);
      line.textContent = s.say;
      const words = make('ul', { className: 'lwords' }, L.WORDS.map(w => `<li class="${s.guesses.includes(w) && w !== L.TARGET ? 'out' : w === L.TARGET ? 'aim' : ''}">${w}</li>`).join(''));
      words.setAttribute('aria-label', '六个候选词');
      const keys = make('div', { className: 'lkeys' });
      if (x) keys.append(...x.show.map(id => { const b = make('button', { type: 'button', onclick: e => act(L.tap(s, id), e) }, `${svg(id)}<span>${ICONS[id].name}</span>`); b.dataset.pick = id; return b; }));
      body.replaceChildren(words, row(0), ...(s.guesses.length ? [row(1)] : []), keys);
      const button = (textContent, onclick, primary) => make('button', { type: 'button', textContent, onclick, className: primary ? 'primary' : '' });
      const ask = button('让 AI 猜', e => { if (!L.ready(s)) return; act(L.guess(s), e); chime(L.over(s) ? 'win' : 'wrong'); }, true);
      ask.setAttribute('aria-disabled', !L.ready(s));
      $('sheet-actions').replaceChildren(...(done ? [button('再练一次', e => act(L.create(), e)), button('最后一课', () => relLesson(), true)] : [button('不练了', () => sheet.close()), ask]));
    }
    openSheet('新手教学 2/3：你来出题', [box], []);
    draw();
  }

  // —— 认图标：只看图选意思。出题和记录在 quiz.js，这里只画 ——
  function quiz() {
    let q = Q.create(record.seen, Math.random);
    const box = make('div', { id: 'quiz-box' });
    const button = (textContent, onclick, primary) => make('button', { type: 'button', textContent, onclick, className: primary ? 'primary' : '' });
    const act = (next, e) => {
      q = next;
      draw();
      if (!e.detail) ($('sheet-actions').querySelector('.primary') || box.querySelector('.qkeys button')).focus();
    };
    const line = id => `${Q.ALL[id].name}：${[].concat(Q.ALL[id].mean).join('；')}`;
    const card = (id, cls = '') => { const el = make('figure', { className: 'qcard ' + cls }, svg(id)); if (Q.ALL[id].cat) el.dataset.cat = Q.ALL[id].cat; return el; };
    function draw() {
      if (Q.over(q)) {
        const bad = Q.missed(q);
        $('sheet-title').textContent = `认出 ${q.list.length - bad.length} 个，共 ${q.list.length} 个`;
        box.replaceChildren(say(bad.length ? '这几个没认出来，下一轮会再出现，出题时图标上也会标「？」：' : '全都认得，出题时放心用。'), ...bad.map(x => {
          const row = make('div', { className: 'qmiss' });
          row.append(card(x.id), make('p', { textContent: `${line(x.id)}。你选的是「${Q.ALL[x.as].name}」。` }));
          return row;
        }));
        $('sheet-content').scrollTop = 0;
        return $('sheet-actions').replaceChildren(button('关闭', () => { sheet.close(); drawHome(); }), button('再认十个', e => act(Q.create(record.seen, Math.random), e), true));
      }
      const { id, options } = Q.now(q), got = Q.picked(q), kind = Q.ALL[id].kind;
      $('sheet-title').textContent = `第 ${q.at + 1}/${q.list.length} 个是什么意思？`;
      const keys = make('div', { className: 'qkeys' });
      keys.append(...options.map(x => {
        const b = button(Q.ALL[x].name + (got && x === id ? ' ✓' : got === x ? ' ✕' : ''), e => {
          if (got) return;
          record.seen = Q.note(record.seen, id, x);
          keep();
          act(Q.pick(q, x), e);
          chime(x === id ? 'pass' : 'wrong');
        });
        b.dataset.name = x;
        b.setAttribute('aria-disabled', !!got);
        if (got) b.classList.add(x === id ? 'right' : got === x ? 'bad' : 'off');
        return b;
      }));
      const tell = make('p', { id: 'quiz-say', textContent: !got ? { class: '物类：说这一组讲的是什么。', attr: '属性：形容同组的东西。', rel: '关系：谜底和相关事物怎么连。' }[kind] : got === id ? `对。${line(id)}。` : `这是「${Q.ALL[id].name}」：${[].concat(Q.ALL[id].mean).join('；')}。右边才是「${Q.ALL[got].name}」。` });
      tell.setAttribute('role', 'status');
      const pics = make('div', { className: 'qpics' });
      pics.append(card(id), ...(got && got !== id ? [card(got, 'other')] : []));
      box.replaceChildren(pics, keys, tell);
      $('sheet-actions').replaceChildren(button('不认了', () => { sheet.close(); drawHome(); }), ...(got ? [button(q.at + 1 < q.list.length ? '下一个' : '看结果', e => act(Q.next(q), e), true)] : []));
    }
    openSheet('认图标', [box], []);
    draw();
  }
  $('quiz').onclick = quiz;

  // —— 谜题卡片：把一条线索做成图片和链接。拼图和编码在 riddle.js ——
  /* 结算页上的入口。每日挑战人人同题，发出去会漏题，不给 */
  const askButton = v => (daily || !v.target || !v.snapshots.length ? [] : [make('button', { type: 'button', className: 'ask-btn' + (v.card ? ' primary' : ''), textContent: v.card ? '发给朋友' : '把这条线索发给朋友猜', onclick: () => cardSheet(v) })]);
  function cardLedger(v) {
    const box = make('section');
    box.append(...v.snapshots.flat().map(c => clueRow(c)));
    return [make('p', {}, `谜底是 <strong>${esc(v.target)}</strong>`), say(`朋友打开链接就能猜，最多 ${R.TRIES} 次。朋友会知道：${hintOf(v)}。`), ...askButton(v), box];
  }
  /* 把 SVG 画成 PNG，返回 canvas */
  async function paint({ width, height, svg }) {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width, height });
    c.getContext('2d').drawImage(img, 0, 0, width, height);
    return c;
  }
  function cardSheet(v) {
    const q = { target: v.target, topic: v.topic || I.ANY, words: v.words, snapshot: v.snapshots[v.snapshots.length - 1] };
    shareText(['我用图标出了一道谜题：', q.snapshot.map(names).join('；'), R.hint(q) + (q.words.length ? q.words.join('、') : '')], '点开来猜，最多三次：', `${location.origin + location.pathname}?ask=${R.encode(q)}`, '图片和文字不会说破谜底。谜底打乱后藏在链接里，猜完才显示。');
    $('sheet-title').textContent = '发给朋友猜';
    const pic = make('img', { className: 'card-pic', alt: `谜题图片：${q.snapshot.map(names).join('；')}` }), note = $('sheet-content').querySelector('[role=status]');
    $('sheet-content').prepend(pic);
    const keepPic = make('button', { type: 'button', id: 'save-pic', textContent: '存图片' });
    keepPic.setAttribute('aria-disabled', 'true');
    $('sheet-actions').lastElementChild.before(keepPic);
    paint(R.picture(q)).then(c => {
      pic.src = c.toDataURL('image/png');
      c.toBlob(blob => {
        const file = new File([blob], '图标谜题.png', { type: 'image/png' });
        keepPic.setAttribute('aria-disabled', 'false');
        keepPic.onclick = async () => {
          if (!canHover && navigator.canShare && navigator.canShare({ files: [file] })) { // 手机上走系统分享，能存相册也能直接发
            try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
          }
          make('a', { href: pic.src, download: file.name }).click();
          note.textContent = '图片已交给浏览器下载。没有反应的话，长按上面的图片保存。';
        };
      });
    }).catch(() => { pic.remove(); keepPic.remove(); note.textContent = '这个浏览器画不出图片，发文字和链接就行。'; });
  }

  /* 收到的谜题：不进存档，关掉弹层还能接着猜，刷新网页就从头猜 */
  function solve() {
    let s = solving || R.create(riddle);
    const { q } = s, box = make('div', { id: 'riddle-box' }), line = make('p', { id: 'riddle-say' });
    line.setAttribute('role', 'status');
    const button = (textContent, onclick, primary) => make('button', { type: 'button', textContent, onclick, className: primary ? 'primary' : '' });
    const update = (next, focus) => {
      s = solving = next;
      if (s.end) { riddle = null; dropCode(); drawHome(); }
      draw();
      if (focus) (s.end ? $('sheet-title') : $('riddle-pen') || $('sheet-title')).focus();
    };
    const send = (word, e) => {
      const r = R.guess(s, word);
      if (r.error) { line.textContent = r.error; return; }
      update(r.state, !e.detail);
      chime(s.end === 'hit' ? 'win' : s.end ? 'lose' : 'wrong');
    };
    function draw() {
      const last = s.guesses[s.guesses.length - 1], open = !!s.end;
      $('sheet-title').textContent = !open ? '朋友出了一道图标谜题' : s.end === 'hit' ? `猜中了，是「${q.target}」` : `谜底是「${q.target}」`;
      line.textContent = !open ? (last ? `不是「${last}」${q.words.length ? '' : '，至少写法不一样'}。还能猜 ${R.left(s)} 次。` : R.hint(q) + `最多猜 ${R.TRIES} 次。`)
        : s.end === 'hit' ? `第 ${s.at} 次猜中。` : s.guesses.length ? `你猜的是${s.guesses.map(w => `「${w}」`).join('')}。` : '这次没有猜。';
      const keys = make('div', { className: 'rkeys' });
      if (!open && q.words.length) keys.append(...q.words.map(w => {
        const out = s.guesses.includes(w), b = button(w, e => (out ? undefined : send(w, e)));
        b.dataset.word = w;
        b.setAttribute('aria-disabled', out);
        if (out) b.setAttribute('aria-label', w + '，已排除');
        return b;
      }));
      if (open && s.end !== 'hit' && !q.words.length) keys.append(...s.guesses.map((w, i) => button(`「${w}」意思一样，算猜中`, () => update(R.claim(s, i), true))));
      const parts = [line, ...q.snapshot.map(c => clueRow(c)), ...(open ? [] : [make('p', { className: 'fine', textContent: q.snapshot.length > 1 ? '第 1 组说谜底本身，其余说和它相关的事物。' : '图标说的是谜底本身。' })]), keys];
      if (!open && !q.words.length) {
        const pen = make('input', { type: 'text', id: 'riddle-pen', placeholder: '写下你的答案', autocomplete: 'off', spellcheck: false });
        pen.setAttribute('aria-label', '你的答案');
        pen.setAttribute('enterkeyhint', 'done');
        pen.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(pen.value, {}); } });
        parts.push(pen);
      }
      box.replaceChildren(...parts);
      const said = s.end === 'hit' ? `你的图标谜题，我第 ${s.at} 次就猜中了！` : s.guesses.length ? `你的图标谜题难住我了，我猜的是${s.guesses.map(w => `「${w}」`).join('')}。` : '你的图标谜题难住我了，直接看了谜底。';
      $('sheet-actions').replaceChildren(...(open ? [button('关闭', () => sheet.close()), button('回复朋友', () => shareText([said], '换我出一道？在这里做：', location.origin + location.pathname, '不含谜底，发到群里也不会漏题。')), button('我也出题', () => { sheet.close(); $('card').onclick(); }, true)]
        : [button('看谜底', () => update(R.reveal(s), true)), ...(q.words.length ? [] : [button('就猜这个', e => send($('riddle-pen').value, e), true)])]));
    }
    openSheet('', [box], []);
    if (!q.words.length) sheet.classList.add('high'); // 靠上放，软键盘不挡输入框
    draw();
  }
  $('riddle').onclick = solve;

  // —— 我的词：自己写的词包，规则在 packs.js ——
  function packList() {
    const box = make('div', { className: 'decks' });
    box.append(...record.packs.map((p, i) => {
      const b = make('button', { type: 'button', onclick: () => packEdit(i) }, `<strong>${esc(p.name)}</strong><small>${p.words.length} 个词：${esc(p.words.slice(0, 4).join('、'))}${p.words.length > 4 ? '……' : ''}</small>`);
      b.dataset.pack = i;
      return b;
    }));
    openSheet('我的词', [say('把你们都熟的词写成一包，例如同事的名字、一起看过的剧。写谜底时选中它，就从里面抽。两人的自由出题、聚会玩法和谜题卡片都能用。'), box, make('p', { className: 'fine', textContent: '只保存在当前浏览器里。词包的名字会告诉猜的人。' })],
      [['关闭', null, !!record.packs.length], ...(record.packs.length < K.KEEP ? [['新写一包', () => packEdit(-1), !record.packs.length]] : [])]);
  }
  function packEdit(at) {
    const old = record.packs[at] || { name: '', words: [] };
    const name = make('input', { type: 'text', id: 'pack-name', value: old.name, placeholder: '名字，最多四个字', maxLength: 12, autocomplete: 'off', spellcheck: false });
    name.setAttribute('aria-label', '词包的名字');
    const pen = make('textarea', { id: 'pack-words', value: old.words.join('\n'), placeholder: '一行一个词，也可以用逗号或顿号隔开', spellcheck: false }), note = make('p', { className: 'fine' });
    pen.setAttribute('aria-label', '这一包里的词');
    note.setAttribute('role', 'status');
    const count = () => { const { words, long, over } = K.parse(pen.value); note.textContent = `收下 ${words.length} 个词` + (long.length ? `，${long.length} 个超过 ${J.MAX_WORD} 个字没收：${long[0].slice(0, 8)}……` : '') + (over ? `，每包最多 ${K.MAX} 个，多出 ${over} 个` : '') + '。'; };
    pen.oninput = count;
    count();
    openSheet(at < 0 ? '新写一包' : '改这一包', [name, pen, note], [['返回', packList], ...(at < 0 ? [] : [['删除', () => openSheet(`删掉「${old.name}」？`, [say('这一包的词都会删掉，不能恢复。')], [['取消', () => packEdit(at), true], ['删掉', () => { record.packs = record.packs.filter((_, i) => i !== at); keep(); drawHome(); packList(); }]])]])]);
    $('sheet-actions').append(make('button', { type: 'button', className: 'primary', id: 'pack-save', textContent: '保存', onclick: () => {
      const r = K.put(record.packs, at, name.value, pen.value);
      if (r.error) { note.textContent = r.error; return; }
      record.packs = r.list;
      if (!keep()) toast('存不下，关掉网页后就会丢失');
      drawHome();
      packList();
    } }));
    sheet.classList.add('high');
  }
  $('packs').onclick = packList;

  // —— 启动：有没玩完的局就接着玩，主动回过首页的停在首页 ——
  canSave = !!store(s => { s.setItem(KEY + ':t', '1'); s.removeItem(KEY + ':t'); return true; });
  const saved = restore();
  if (!saved) drawGrid();
  if (invite && saved && M.code(match) === M.code(invite)) invite = null; // 这六题已经在玩或玩过
  if (!saved || away || invite || riddle) show('home');
  else if (M.over(match)) wrapUp();
  else enter();
  if (lastText && !saved) toast('上一局的存档已失效，请开新局');
  else if (query.has('six') && !M.decode(query.get('six'))) toast('这条链接里的题目读不出来，可以随机开局');
  else if (query.has('ask') && !riddle) toast('这道谜题的链接不完整，请朋友重新发一次');
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {}); // 断网也能重新打开；装不上不影响玩
  if (riddle) solve();
  screenGuard = 0; // 首屏前面没有画面，不必防穿透
})();
