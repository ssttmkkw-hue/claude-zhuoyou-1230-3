/* 出题的编辑区：图标格、图标库、找图标、拖动和长按看词义、发布前确认。草稿 st 只在这里改；存档和换屏在 app.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { CATS, ICONS, RELS, ORDER, TAGS, svg }, words: { BOOK }, editor: E, judge: J, ai: A, match: M, profile: P, quiz: Q, nudge: N } = T;
  const LONG_PRESS = 450, MOVE_LIMIT = 10, SWITCH_GUARD = 350, FITS = 10;
  T.ui = Object.assign(T.ui || {}, { edit: app => {
  const { $, make, clueRow, sheet, openSheet, toast, speak, record, isCard, NAME, solo, ofAi, anyName, changeText, hintOf, tip, canHover, ticket, save } = app;
  let st = E.create(), tab = 'class', infoMode = false, veiled = false;
  let guardUntil = 0; // 类别自动切换后短暂忽略图标点击，防止双击误放

  // —— 词义 ——
  /* 这个图标最近惹出的误会，教过 AI 的不算。一人局看自己和 AI 的，两人猜词看和这位搭档的；别的玩法没有词库可查，不提 */
  function trapOf(id, target) {
    const mode = app.match && app.match.mode, log = record.log.filter(x => (mode === 'duo' ? x.mode === 'duo' && x.mate === app.mate : ['solo', 'few'].includes(mode) && x.mode === 'solo'));
    const row = P.traps(log, c => mode !== 'duo' && app.learnt(c)).find(x => x.id === id);
    return (row && row.cases.find(c => !target || c.target === target)) || null;
  }
  function showMeaning(id, fromPalette) {
    setInfo(false);
    const icon = ICONS[id], trap = fromPalette && trapOf(id);
    const actions = [['关闭', null, true]];
    if (fromPalette && !E.whyNot(st, id)) actions.unshift([`放入第 ${E.resolve(st, id).g + 1} 组`, () => putIcon(id)]);
    openSheet(icon.name, [
      make('div', { className: 'zoom' }, svg(id)),
      make('p', { textContent: icon.kind === 'class' ? '物类图标，说明这一组讲的是什么。' : '属性图标，形容同组的物类。' }),
      make('ul', {}, icon.mean.map(m => `<li>${m}</li>`).join('')),
      ...(fromPalette && mixed(id) ? [make('p', { className: 'mixed', textContent: `认图标时，它被看成过「${mixed(id)}」。对方也可能看错。` })] : []),
      ...(trap ? [make('p', { className: 'mixed', textContent: `以前用它说「${trap.target}」，被猜成「${trap.wrong}」。` })] : [])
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
    if (e.detail && app.holding && e.target.closest('button')) swallow = true;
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
  const more = make('button', { type: 'button', id: 'more-row', textContent: '＋ 加一样相关事物，例如它在哪里、吃什么' });
  $('slots').append(more);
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

  /* 最少图标：上次分不清的几个词，和当时用的图标。猜了但猜错的，只有那一个词 */
  function doubt(v) {
    if (!v.few || !v.guesses.length) return null;
    const n = v.guesses.length - 1, last = v.guesses[n].word, snap = v.snapshots[n], used = snap[1] ? snap[1].cls : snap[0].attrs[0];
    const { tied } = A.guess({ seed: v.seed, words: v.words, guesses: v.guesses.slice(0, n), snapshots: v.snapshots.slice(0, n + 1) });
    return { used, wrong: last === J.NOBODY ? null : last, near: last === J.NOBODY ? tied.filter(w => w !== v.target) : [] };
  }

  /* 极简每版只有三个图标，空着的第 2、3 组先收起，点「＋相关事物」或放进物类才出现 */
  let opened = 0;
  function foldRows(slim) {
    const seen = g => !g || !slim || g <= opened || st.groups[g].some(Boolean) || (!!st.active && st.active.g === g), next = [1, 2].find(g => !seen(g));
    [...$('slots').querySelectorAll('.row')].forEach((row, g) => { row.hidden = !seen(g); });
    more.hidden = !next || E.count(st) >= st.max;
    more.onclick = () => { opened = next; act(E.select(st, next, 0)); cells[next][0].focus(); };
  }
  function render() {
    // 非编辑画面不渲染谜底与草稿
    const editing = app.screen === 'edit', twin = editing && app.match.mode === 'pair', v = editing ? M.view(app.match, 'author') : null;
    const groups = editing ? st.groups : E.create().groups;
    $('target').textContent = !editing ? '' : veiled ? '已遮住' : v.target;
    $('target').classList.toggle('long', $('target').textContent.length > 4);
    const own = editing && (!!v.free || !!v.relay), party = editing && app.match.mode === 'party', rel = editing && M.hasRel(app.match);
    $('words').hidden = own || twin;
    $('free-note').hidden = !own && !twin;
    $('free-hint').textContent = twin ? `两人看到的是同一个词（${v.topic}）。想想${NAME[M.roles(app.match)[M.seat(app.match) === 'author' ? 'guesser' : 'author']]}会选哪三个图标。` : !own ? '' : v.relay ? relayHint(v) : party ? (v.guesses.length ? `已经给过 ${v.guesses.length} 版，还没人猜中` : `大家会知道：${hintOf(v)}`) : v.guesses.length ? `不是：${v.guesses.map(x => x.word).join('、')}` : `${v.card ? '朋友' : '对方'}会知道：${hintOf(v)}`;
    $('rewrite').textContent = editing && v.relay ? '换个词' : '换谜底';
    $('rewrite').hidden = !own || v.snapshots.length > 0 || v.step > 0;
    $('nudge').hidden = !editing || !(v.card || (v.free && v.snapshots.length));
    $('nudge').textContent = editing && v.card ? '给点提示' : '怎么改？';
    $('left').textContent = twin ? '同一个词' : editing && v.relay ? `第 ${v.step + 1} 棒` : editing && v.card ? '谜底' : editing ? `谜底 · 剩 ${v.left} 次` : '';
    if (twin) $('edit-title').setAttribute('aria-label', `要配图的词，${$('target').textContent}`);
    else if (editing && v.relay) $('edit-title').setAttribute('aria-label', `第 ${v.step + 1} 棒，要配图的词，${$('target').textContent}`);
    else if (editing) $('edit-title').setAttribute('aria-label', `谜底，${$('target').textContent}` + (v.card ? '' : `，还能猜 ${v.left} 次`));
    else $('edit-title').removeAttribute('aria-label');
    $('veil').textContent = veiled ? '显示' : '遮住';
    $('veil').setAttribute('aria-pressed', veiled);
    const vague = editing ? doubt(v) : null;
    $('words').replaceChildren(...(editing ? v.words : []).map(w => {
      const out = v.guesses.some(x => x.word === w), near = !!vague && vague.near.includes(w);
      const li = make('li', { textContent: (near ? '≈' : '') + w, className: out ? 'out' : near ? 'near' : '' });
      if (near) li.setAttribute('aria-label', w + '，上次分不清');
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
    foldRows(editing && app.match.level === 'mini' && !M.noLevel(app.match.mode));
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
    $('hint').textContent = !editing ? '' : twin ? twinHint() : v.few ? fewHint(vague) : same ? (E.count(st) >= st.max ? '图标已放满，先点掉一个再换' : where(v)) : E.advice(st);
    $('undo').setAttribute('aria-disabled', !st.past.length);
    $('redo').setAttribute('aria-disabled', !st.future.length);
    $('check').setAttribute('aria-disabled', editing && J.publishErrors(st.groups, v.lastGroups, st.max, rel).length > 0); // 原因就写在上面那句提示里
    $('check').textContent = `${twin ? '配好' : editing && v.card ? '做好' : '发布'} ${E.count(st)}/${st.max}`;
  }
  /* 最少图标的下一步提示 */
  const fewHint = x => (E.validate(st.groups).length ? E.advice(st) : E.count(st) < st.max ? (!x ? '再放一个：一个属性，或一样相关事物' : x.wrong ? `上次用「${ICONS[x.used].name}」更像「${x.wrong}」，换一个` : `上次用「${ICONS[x.used].name}」分不清标 ≈ 的词，避开它们`) : 'AI 有把握才会猜，分不清就白用一次');
  const relayHint = v => (v.step ? `这是${NAME[v.relay[v.step - 1]]}看图写下的词。照它配图就好，对不对先别问。` : `下一棒${NAME[v.relay[1]]}只看得到图标，看不到这个词。`);
  /* 猜错后还没动手时，指出哪几组分不开谜底和刚才猜的词。自由出题没有词库可查 */
  function where(v) {
    const wrong = v.guesses[v.guesses.length - 1], list = v.free || !wrong ? [] : A.blur(v.target, wrong.word, v.snapshots[v.snapshots.length - 1], ofAi() ? app.match.taught : {});
    return list.length ? `第 ${list.join('、')} 组也像「${wrong.word}」，改一处分开` : '和上一版还一样，先改一处';
  }
  function twinHint() {
    const rest = st.max - E.count(st);
    if (E.validate(st.groups).length || !rest) return rest ? E.advice(st) : E.validate(st.groups).length ? '还有一组缺物类，点掉一个图标再补' : '三个都放好了，可以交卷';
    return `还能放 ${rest} 个：再加属性，或点第 2 组加相关事物`;
  }

  /* 自由出题和看图抢答没人猜中后、谜题卡片做好之前，点开看怎么改。按正在改的草稿提，能照做的点一下就放进去 */
  function follow(a) {
    if (a.op === 'fill') { const ids = [a.rel, a.cls, ...(a.attrs || [])].filter(Boolean); return [ids, `放进第 ${a.g + 1} 组`, () => act(E.fill(st, a.g, a), `${ids.map(id => (ICONS[id] || RELS[id]).name).join('、')}放进第 ${a.g + 1} 组`)]; }
    if (a.op === 'drop') { const id = st.groups[a.g][a.s]; return [[id], `从第 ${a.g + 1} 组去掉`, () => act(E.remove(st, a.g, a.s), `已从第 ${a.g + 1} 组移除${ICONS[id].name}`)]; }
    if (a.op === 'rel') return [[], `选第 ${a.g + 1} 组的关系`, () => pickRel(a.g)];
    return [[], `去第 ${a.g + 1} 组选${a.s ? '特点' : '物类'}`, () => act(E.select(st, a.g, a.s))];
  }
  $('nudge').onclick = () => {
    setInfo(false);
    const list = make('ul', { id: 'nudges' });
    list.append(...N.tips(M.view(app.match, 'author'), st.groups).map(x => {
      const li = make('li', { textContent: x.text }), row = make('div', { className: 'fixes' });
      row.append(...x.acts.map(a => {
        const [ids, label, run] = follow(a), names = ids.map(id => (ICONS[id] || RELS[id]).name).join('＋');
        return make('button', { type: 'button', onclick: () => { sheet.close(); app.holdTaps(); run(); if (ids.length) toast(`「${names}」已${label}，可撤销`); } }, `${ids.map(id => svg(id)).join('')}<span>${names ? `<b>${names}</b>` : ''}${label}</span>`);
      }));
      if (x.acts.length) li.append(row);
      return li;
    }));
    openSheet(isCard() ? '线索可以怎么配' : '线索可以怎么改', [list, make('p', { className: 'fine', textContent: '程序不懂你写的谜底，只按字面和图标搭配来提，不合适就不用理。' })], [['知道了', null, true]]);
  };

  // —— 按钮 ——
  $('undo').onclick = () => act(E.undo(st), '已撤销');
  $('redo').onclick = () => act(E.redo(st), '已重做');
  const clearButton = () => make('button', { type: 'button', id: 'clear', textContent: '清空这一版图标', onclick: () => { sheet.close(); act(E.clear(st)); if (!E.count(st) && st.past.length) toast('已清空，可撤销'); } });

  // —— 找图标：按意思查，没写字时列出最近用过的 ——
  /* 名称对上的在前，其次是词义和近义说法 */
  function search(q) {
    const rank = id => (ICONS[id].name.includes(q) ? 0 : TAGS[id].split(' ').some(t => t.includes(q) || q.includes(t)) ? 1 : ICONS[id].mean.some(m => m.includes(q)) ? 2 : 9);
    return ORDER.map(id => [rank(id), id]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  $('find').onclick = () => {
    setInfo(false);
    const pen = make('input', { type: 'text', id: 'find-pen', placeholder: '想表达什么？例如 冰、开心', maxLength: 8, autocomplete: 'off', spellcheck: false }), note = make('p', { className: 'fine' }), box = make('div', { className: 'found' }), g = st.active ? st.active.g : st.last, cls = st.groups[g][0], fits = cls ? N.fit(cls).filter(id => !st.groups[g].includes(id)).slice(0, FITS) : [];
    const chip = (id, key) => { const b = make('button', { type: 'button', onclick: () => put(id) }, `${svg(id)}<span>${ICONS[id].name}</span>`); b.dataset[key] = id; b.dataset.cat = ICONS[id].cat; b.setAttribute('aria-disabled', !!E.whyNot(st, id)); return b; };
    const more = make('div', { id: 'fits' }, `<p class="fine">说「${cls ? ICONS[cls].name : ''}」常用的特点，放进第 ${g + 1} 组</p>`), row = make('div', { className: 'found' });
    row.append(...fits.map(id => chip(id, 'fit')));
    more.append(row);
    pen.setAttribute('aria-label', '按意思找图标');
    pen.setAttribute('enterkeyhint', 'search');
    note.setAttribute('role', 'status');
    let list = [];
    const put = id => { sheet.close(); putIcon(id); };
    const draw = () => {
      const q = pen.value.trim();
      list = q ? search(q) : record.used;
      note.textContent = q ? (list.length ? `找到 ${list.length} 个，点一下就放进去` : '没找到，换个近一点的说法') : list.length ? '最近用过的' : '发布过的图标会记在这里，下次好找。';
      more.hidden = !!q || !fits.length;
      box.replaceChildren(...list.map(id => chip(id, 'found')));
    };
    pen.oninput = draw;
    pen.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (pen.value.trim() && list.length) put(list[0]); } });
    draw();
    openSheet('找图标', [pen, more, note, box], [['关闭', null]]);
    sheet.classList.add('high');
    if (canHover || !record.used.length) pen.focus();
  };
  $('info').onclick = () => { setInfo(!infoMode); if (infoMode) toast('点任意图标看词义'); };
  $('veil').onclick = () => { veiled = !veiled; render(); };

  $('check').onclick = () => {
    const { lastGroups, cap } = M.view(app.match, 'author'), errors = J.publishErrors(st.groups, lastGroups, cap, M.hasRel(app.match));
    if (errors.length) {
      return toast(errors[0]);
    }
    const send = ticket(M.seat(app.match)), groups = st.groups;
    if (record.quick) return send({ type: 'publish', groups });
    if (app.match.mode === 'pair') {
      const less = E.count(st) < cap ? `还可以再放 ${cap - E.count(st)} 个，多放才有机会多对上。` : '';
      return openSheet('就配这几个？', [make('p', { textContent: `${less}确定后不能再改。${M.seat(app.match) === 'guesser' ? '接着就公布两人的图标。' : `接着交给${NAME[M.roles(app.match).guesser]}，配同一个词。`}` }), ...E.snapshot(groups).map(c => clueRow(c))],
        [['继续修改', null], ['配好了', () => send({ type: 'publish', groups }), true]]);
    }
    const d = lastGroups && E.diff(E.snapshot(lastGroups), E.snapshot(groups)), change = d ? [changeText(d.added, '新增'), changeText(d.removed, '去掉')].filter(Boolean).join('。') : '';
    const risky = solo() ? [] : [...new Set(groups.flat())].filter(id => id && mixed(id)); // AI 不会看错图，只提醒真人
    const again = isCard() || app.match.mode === 'free' ? [] : groups.flatMap(g => g.slice(0, E.SLOTS).filter(Boolean).map(id => trapOf(id, M.view(app.match, 'author').target)).filter(c => c && (c.cls || groups[0][0]) === g[0])); // 同一个词、同一个图标，上次就惹过误会
    openSheet(isCard() ? '做成谜题卡片？' : '发布这版线索？', [make('p', { textContent: `${NAME[M.roles(app.match).guesser]}只看得到下面这些图标。${isCard() ? '做好后不能再改。' : '发布后到猜完前不能修改。'}` }), ...(change ? [make('p', { id: 'change', textContent: `比上一版${change}。` })] : []), ...E.snapshot(groups).map(c => clueRow(c)), ...(risky.length ? [make('p', { className: 'mixed', textContent: `${risky.map(id => `「${anyName(id)}」被看成过「${mixed(id)}」`).join('，')}，对方也可能看错。` })] : []), ...(again.length ? [make('p', { className: 'mixed', textContent: `上次用「${anyName(again[0].id)}」说这个词，被猜成「${again[0].wrong}」。` })] : [])],
      [['继续修改', null], [isCard() ? '做好了' : '发布', () => send({ type: 'publish', groups }), true]]);
  };

  const lines = n => Array.from({ length: n }, () => Array(E.SLOTS).fill(null));
  /* 从最近发布的一版或给定草稿开始，并选中主组空格 */
  function draft(groups) {
    opened = 0;
    const { lastGroups, cap, few, target } = M.view(app.match, 'author');
    const from = groups || (few && target ? [[BOOK[target].cls, null, null, null], ...lines(2)] : lastGroups); // 最少图标每版从物类重新配，省得先删
    st = from ? E.from(from, cap) : E.create(cap);
    const free = st.groups[0].indexOf(null);
    if (from && free >= 0) st = E.select(st, 0, free).state;
    tab = !st.active || st.active.s === 0 ? 'class' : 'color';
    drawGrid();
  }
  /* 换屏时：退出看词义，谜底恢复显示 */
  function reset() { setInfo(false); veiled = false; }

  return { get groups() { return st.groups; }, get count() { return E.count(st); }, draft, reset, render, drawGrid, showMeaning, showRel, endPress, clearButton };
  } });
})(globalThis);
