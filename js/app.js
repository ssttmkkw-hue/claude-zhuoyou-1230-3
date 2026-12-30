/* 界面层：把编辑器状态画到页面，处理触控。 */
(function () {
  'use strict';
  const { icons: { CATS, ICONS, ORDER, svg }, words: { GROUPS, SAMPLES }, editor: E } = globalThis.TY;
  const $ = id => document.getElementById(id);
  const LONG_PRESS = 450, MOVE_LIMIT = 10, SWITCH_GUARD = 350;

  let sample = 0, st = E.create(), tab = 'class', infoMode = false, veiled = false;
  let guardUntil = 0; // 类别自动切换后短暂忽略图标点击，防止双击误放

  const make = (tag, props, html) => {
    const el = Object.assign(document.createElement(tag), props);
    if (html !== undefined) el.innerHTML = html;
    return el;
  };

  // —— 提示与弹层 ——
  let toastTimer;
  function toast(msg) {
    $('toast').textContent = msg;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2200);
  }

  const sheet = $('sheet');
  function openSheet(title, content, actions) {
    $('sheet-title').textContent = title;
    $('sheet-content').replaceChildren(...content);
    $('sheet-actions').replaceChildren(...actions.map(([label, fn, primary]) =>
      make('button', { type: 'button', textContent: label, className: primary ? 'primary' : '', onclick: () => { sheet.close(); if (fn) fn(); } })));
    if (!sheet.open) sheet.showModal();
    $('sheet-title').focus();
  }
  let downOnBackdrop = false;
  sheet.addEventListener('pointerdown', e => { downOnBackdrop = e.target === sheet; });
  sheet.addEventListener('click', e => { if (e.target === sheet && downOnBackdrop) sheet.close(); });

  function showMeaning(id, fromPalette) {
    setInfo(false);
    const icon = ICONS[id];
    const actions = [['关闭', null, true]];
    if (fromPalette && !E.whyNot(st, id)) actions.unshift([`放入第 ${st.active.g + 1} 组`, () => act(E.place(st, id))]);
    openSheet(icon.name, [
      make('div', { className: 'zoom' }, svg(id)),
      make('p', { textContent: icon.kind === 'class' ? '物类图标，说明这一组讲的是什么。' : '属性图标，形容同组的物类。' }),
      make('ul', {}, icon.mean.map(m => `<li>${m}</li>`).join(''))
    ], actions);
  }

  function setInfo(on) {
    infoMode = on;
    $('info').setAttribute('aria-pressed', on);
    $('app').classList.toggle('info', on);
  }

  // —— 编辑 ——
  function act(result) {
    if (result.error) return toast(result.error);
    st = result.state;
    followSlot();
    render();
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
    act(id ? E.remove(st, g, s) : E.select(st, g, s));
  }
  function tapIcon(id) {
    if (performance.now() < guardUntil) return;
    if (infoMode) return showMeaning(id, true);
    act(E.place(st, id));
  }

  // —— 长按看词义：移动、取消或抬手都会中止，触发后吞掉随后的点击 ——
  let press = null, swallow = false;
  const endPress = () => { if (press) clearTimeout(press.timer); press = null; };
  document.addEventListener('pointerdown', e => {
    endPress();
    swallow = false;
    const el = e.target.closest && e.target.closest('[data-icon]');
    if (!el || !e.isPrimary || e.button) return;
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
      press = null; swallow = true;
      showMeaning(el.dataset.icon, !el.classList.contains('slot'));
    }, LONG_PRESS) };
  }, true);
  document.addEventListener('pointermove', e => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_LIMIT) endPress();
  }, true);
  ['pointerup', 'pointercancel', 'scroll'].forEach(t => document.addEventListener(t, endPress, true));
  document.addEventListener('click', e => {
    if (!swallow) return;
    swallow = false;
    if (e.detail) { e.preventDefault(); e.stopPropagation(); } // 键盘触发的点击 detail 为 0，不吞
  }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-icon]')) e.preventDefault(); });
  document.addEventListener('keydown', e => {
    const el = e.target.closest && e.target.closest('[data-icon]');
    if (el && e.key.toLowerCase() === 'i' && !e.ctrlKey && !e.metaKey) showMeaning(el.dataset.icon, !el.classList.contains('slot'));
  });

  // —— 绘制 ——
  const cells = [];
  for (let g = 0; g < E.GROUPS; g++) {
    const row = make('div', { className: 'row' }, `<b>${g + 1}<small>${g ? '副组' : '主组'}</small></b>`);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `第 ${g + 1} 组，${g ? '副组' : '主组'}`);
    cells.push(Array.from({ length: E.SLOTS }, (_, s) => {
      const b = make('button', { type: 'button', className: 'slot' + (s ? '' : ' cls'), onclick: () => tapSlot(g, s) });
      row.append(b);
      return b;
    }));
    $('slots').append(row);
  }
  const tabButtons = CATS.map(c => {
    const b = make('button', { type: 'button', textContent: c.name, onclick: () => { tab = c.id; drawGrid(); render(); } });
    $('tabs').append(b);
    return b;
  });

  function drawGrid() {
    $('grid').replaceChildren(...ORDER.filter(id => ICONS[id].cat === tab).map(id => {
      const b = make('button', { type: 'button', onclick: () => tapIcon(id) }, svg(id) + `<span>${ICONS[id].name}</span>`);
      b.dataset.icon = id;
      return b;
    }));
    $('grid').scrollTop = 0;
  }

  function render() {
    const [gi, wi] = SAMPLES[sample];
    $('target').textContent = veiled ? '已遮住' : GROUPS[gi].words[wi];
    $('veil').textContent = veiled ? '显示' : '遮住';
    $('veil').setAttribute('aria-pressed', veiled);
    $('words').replaceChildren(...GROUPS[gi].words.map(w => make('li', { textContent: w })));

    cells.forEach((row, g) => row.forEach((b, s) => {
      const id = st.groups[g][s], kind = s ? '属性' : '物类';
      const on = !!st.active && st.active.g === g && st.active.s === s;
      b.innerHTML = id ? svg(id) + `<span>${ICONS[id].name}</span>` : `<span>${on ? '选' : '＋'}${kind}</span>`;
      b.classList.toggle('full', !!id);
      if (id) b.dataset.icon = id; else delete b.dataset.icon;
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', `第 ${g + 1} 组${kind}${s || ''}，${id ? ICONS[id].name + '，点按移除' : '空'}`);
    }));
    tabButtons.forEach((b, i) => b.setAttribute('aria-pressed', CATS[i].id === tab));
    $('grid').querySelectorAll('button').forEach(b => b.setAttribute('aria-disabled', !!E.whyNot(st, b.dataset.icon)));
    $('undo').setAttribute('aria-disabled', !st.past.length);
    $('redo').setAttribute('aria-disabled', !st.future.length);
    $('clear').setAttribute('aria-disabled', !E.count(st));
    $('check').textContent = `检查 ${E.count(st)}/${E.MAX_ICONS}`;
  }

  // —— 按钮 ——
  $('undo').onclick = () => act(E.undo(st));
  $('redo').onclick = () => act(E.redo(st));
  $('clear').onclick = () => { const had = E.count(st); act(E.clear(st)); if (had) toast('已清空，可撤销'); };
  $('info').onclick = () => { setInfo(!infoMode); if (infoMode) toast('点任意图标看词义'); };
  $('veil').onclick = () => { veiled = !veiled; render(); };

  $('check').onclick = () => {
    const errors = E.validate(st.groups);
    if (errors.length) {
      return openSheet('还不能提交', [make('ul', {}, errors.map(e => `<li>${e}</li>`).join(''))], [['继续修改', null, true]]);
    }
    const rows = E.snapshot(st.groups).map(c => make('div', { className: 'clue' },
      `<b>${c.no}</b>` + [c.cls, ...c.attrs].map(id => `<figure>${svg(id)}<figcaption>${ICONS[id].name}</figcaption></figure>`).join('')));
    openSheet('线索合格，猜者会看到', [...rows, make('p', { textContent: '当前是编辑练习版，发布和猜词还未开放。' })],
      [['继续修改', null, true]]);
  };

  function nextSample() {
    sample = (sample + 1) % SAMPLES.length;
    st = E.create(); tab = 'class'; setInfo(false);
    drawGrid(); render();
  }
  $('next').onclick = () => {
    if (!E.count(st)) return nextSample();
    openSheet('换一题？', [make('p', { textContent: '当前线索会丢弃，且不能撤销。' })], [['取消', null, true], ['丢弃并换题', nextSample]]);
  };

  $('help').onclick = () => openSheet('怎么造谜', [make('ol', {}, [
    '用图标描述谜底，让人能从六个候选词里认出它。',
    '先点空格，再点下方图标。点已放的图标可移除。',
    '主组必须有一个物类，每组最多加三个不同属性。',
    '副组补充相关事物，例如它吃什么、住在哪里。',
    '总共最多八个图标。长按图标，或先点「词义」再点图标，可看它的多种意思。'
  ].map(x => `<li>${x}</li>`).join(''))], [['知道了', null, true]]);

  drawGrid();
  render();
})();
