/* 界面层：把编辑器状态画到页面，处理触控。 */
(function () {
  'use strict';
  const { icons: { CATS, ICONS, ORDER, svg }, words: { BOOK }, editor: E, judge: J, ai: A, match: M } = globalThis.TY;
  const $ = id => document.getElementById(id);
  const LONG_PRESS = 450, MOVE_LIMIT = 10, SWITCH_GUARD = 350;

  // 首局种子：网址加 ?seed=数字 可重现；其余随机。?six=口令 是朋友发来的同一套六题
  const query = new URLSearchParams(location.search), asked = query.get('seed');
  let invite = M.decode(query.get('six'));
  let nextSeed = /^\d{1,9}$/.test(asked || '') ? +asked : null;
  const newSeed = () => { const s = nextSeed === null ? M.fresh(record.recent, Math.random) : nextSeed; nextSeed = null; return s; };

  let match = null; // 含谜底，只交给 M 的函数；界面一律经 M.view 取数
  let screen = 'home', choice = null;
  let st = E.create(), tab = 'class', infoMode = false, veiled = false;
  let guardUntil = 0; // 类别自动切换后短暂忽略图标点击，防止双击误放
  let screenGuard = 0; // 换屏或弹层刚出现时忽略按钮点击，防止双击穿透到新按钮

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
    toastTimer = setTimeout(hideToast, 2200);
  }
  // 收起时清掉文字，免得读屏软件浏览到过时的提示
  function hideToast() { clearTimeout(toastTimer); $('toast').classList.remove('on'); $('toast').textContent = ''; }
  const speak = msg => { $('speech').textContent = msg; }; // 只念给读屏软件听，画面上已经看得到
  const names = c => [c.cls, ...c.attrs].map(id => ICONS[id].name).join('，');

  const sheet = $('sheet');
  function openSheet(title, content, actions) {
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
    if (fromPalette && !E.whyNot(st, id)) actions.unshift([`放入第 ${st.active.g + 1} 组`, () => putIcon(id)]);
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
  function act(result, done) {
    if (result.error) return toast(result.error);
    st = result.state;
    followSlot();
    render();
    speak(done ? `${done}，共 ${E.count(st)} 个图标` : '');
    save();
  }
  function putIcon(id) {
    const at = st.active;
    act(E.place(st, id), at && `${ICONS[id].name}放入第 ${at.g + 1} 组`);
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
  const cells = [];
  for (let g = 0; g < E.GROUPS; g++) {
    const row = make('div', { className: 'row' }, `<b aria-hidden="true">${g + 1}<small>${g ? '相关' : '谜底'}</small></b>`);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `第 ${g + 1} 组，${g ? '相关事物' : '谜底本身'}`);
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
    const held = $('grid').contains(document.activeElement); // 换类别会换掉整排按钮，焦点要接住
    $('grid').replaceChildren(...ORDER.filter(id => ICONS[id].cat === tab).map(id => {
      const b = make('button', { type: 'button', onclick: () => tapIcon(id) }, svg(id) + `<span>${ICONS[id].name}</span>`);
      b.dataset.icon = id;
      return b;
    }));
    $('grid').scrollTop = 0;
    if (held) $('grid').firstElementChild.focus();
  }

  function render() {
    // 非编辑画面不渲染谜底与草稿
    const editing = screen === 'edit', v = editing ? M.view(match, 'author') : null;
    const groups = editing ? st.groups : E.create().groups;
    $('target').textContent = !editing ? '' : veiled ? '已遮住' : v.target;
    $('left').textContent = editing ? `谜底 · 剩 ${v.left} 次` : '';
    if (editing) $('edit-title').setAttribute('aria-label', `谜底，${$('target').textContent}，还能猜 ${v.left} 次`);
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
      if (id) b.dataset.icon = id; else delete b.dataset.icon;
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', `第 ${g + 1} 组${kind}${s || ''}，${id ? ICONS[id].name + '，点按移除' : '空'}`);
    }));
    tabButtons.forEach((b, i) => b.setAttribute('aria-pressed', CATS[i].id === tab));
    $('grid').querySelectorAll('button').forEach(b => b.setAttribute('aria-disabled', !!E.whyNot(st, b.dataset.icon)));
    $('hint').textContent = editing ? E.advice(st) : '';
    $('undo').setAttribute('aria-disabled', !st.past.length);
    $('redo').setAttribute('aria-disabled', !st.future.length);
    $('clear').setAttribute('aria-disabled', !E.count(st));
    $('check').textContent = `发布 ${E.count(st)}/${st.max}`;
  }

  // —— 按钮 ——
  $('undo').onclick = () => act(E.undo(st), '已撤销');
  $('redo').onclick = () => act(E.redo(st), '已重做');
  $('clear').onclick = () => { const had = E.count(st); act(E.clear(st)); if (had) toast('已清空，可撤销'); };
  $('info').onclick = () => { setInfo(!infoMode); if (infoMode) toast('点任意图标看词义'); };
  $('veil').onclick = () => { veiled = !veiled; render(); };

  function clueRow(c) {
    const row = make('div', { className: 'clue' },
      `<b>${c.no}</b>` + [c.cls, ...c.attrs].map(id => `<figure>${svg(id)}<figcaption>${ICONS[id].name}</figcaption></figure>`).join(''));
    row.setAttribute('role', 'img'); // 整组念成一句，不逐个停顿
    row.setAttribute('aria-label', `第 ${c.no} 组：${names(c)}`);
    return row;
  }

  $('check').onclick = () => {
    const { lastGroups, cap } = M.view(match, 'author'), errors = J.publishErrors(st.groups, lastGroups, cap);
    if (errors.length) {
      return openSheet('还不能发布', [make('ul', {}, errors.map(e => `<li>${e}</li>`).join(''))], [['继续修改', null, true]]);
    }
    const send = ticket('author'), groups = st.groups;
    openSheet('发布这版线索？', [make('p', { textContent: `${NAME[M.roles(match).guesser]}只看得到下面这些图标。发布后到猜完前不能修改。` }), ...E.snapshot(groups).map(clueRow)],
      [['继续修改', null], ['发布', () => send({ type: 'publish', groups }), true]]);
  };

  // —— 存档 ——
  const KEY = 'tubiao-fanyishe:match', RECORD = 'tubiao-fanyishe:record';
  const TAB = Math.random().toString(36).slice(2); // 本标签页的记号，用来认出别的标签页写的存档
  let canSave = true, away = false, rerun = false; // away：玩家主动回了首页；rerun：重玩过的题，不计最好成绩
  let lastText = null; // 本页最后读到或写下的存档
  const store = fn => { try { return fn(localStorage); } catch (e) { return undefined; } };
  function save() {
    if (!match || !canSave) return;
    const now = store(s => s.getItem(KEY));
    if (now && now !== lastText) return show('stale'); // 别的标签页走得更新，不覆盖它
    const text = JSON.stringify(Object.assign(M.pack(match, st.groups), { away, rerun, tab: TAB }));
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
    away = !!data.away;
    rerun = !!data.rerun;
    draft(saved.draft);
    return true;
  }
  /* 别的标签页存了新进度：首页直接换成新的，其余画面停下，由玩家决定在哪边继续 */
  window.addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue || !canSave || screen === 'stale') return;
    if (sheet.open) sheet.close();
    if (screen !== 'home') return show('stale');
    restore();
    show('home');
  });
  $('takeover').onclick = () => {
    if (!restore()) { match = null; return show('home'); }
    away = false;
    if (M.over(match)) show('final'); else enter();
    save();
  };

  /* 跨局记录：上次的难度、近期谜底、各模式最好成绩、教过 AI 的联想。读不到或损坏时从空白开始 */
  const LEVEL = { normal: ['标准', '每版线索最多八个图标。'], mid: ['熟练', '三版线索最多 4、6、8 个图标，AI 的首版更含蓄。'], hard: ['进阶', '三版线索最多 3、5、8 个图标，AI 的线索也更含蓄。'] };
  const readRecord = () => {
    const r = store(s => JSON.parse(s.getItem(RECORD))) || {};
    return { mute: r.mute === true, taught: A.tidy(r.taught), level: M.isLevel(r.level) ? r.level : 'normal', recent: Array.isArray(r.recent) ? r.recent.filter(w => typeof w === 'string') : [], best: r.best && typeof r.best === 'object' ? r.best : {} };
  };
  const record = readRecord();
  // 别的标签页改了跨局记录，跟着更新，免得之后用旧内容盖掉
  window.addEventListener('storage', e => { if (e.key === RECORD) { Object.assign(record, readRecord()); if (screen === 'home' && !sheet.open) drawHome(); } });
  const keep = () => store(s => { s.setItem(RECORD, JSON.stringify(record)); return true; });
  const levelNow = () => (invite ? invite.level : record.level);
  const bestOf = mode => { const n = record.best[mode + '-' + levelNow()]; return Number.isInteger(n) ? ` · 最好 ${n} 分` : ''; };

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

  // —— 对局流程 ——
  const NAME = { a: '甲', b: '乙', ai: 'AI ' };
  const solo = () => match.mode === 'solo';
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
    draft();
    enter();
    const v = M.view(match, 'guesser');
    chime(v.phase === 'done' ? (v.result.reason === 'hit' ? 'win' : 'lose') : action.type === 'guess' || solo() ? 'wrong' : 'pass');
    if (solo() && byAi() && action.type === 'guess' && v.phase === 'guess') toast(`不是「${action.word}」，线索已增补`);
    save();
  }
  /* 编辑区从最近发布的一版或给定草稿开始，并选中主组空格 */
  function draft(groups) {
    const { lastGroups, cap } = M.view(match, 'author'), from = groups || lastGroups;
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
    if (!solo()) return show('cover');
    show(v.phase === 'guess' ? 'guess' : v.guesses.length ? 'cover' : 'edit');
  }

  const SCREENS = ['home', 'edit', 'cover', 'guess', 'done', 'final', 'stale'];
  function show(name) {
    screen = name;
    hideToast();
    speak('');
    screenGuard = performance.now() + SWITCH_GUARD;
    setInfo(false);
    veiled = false;
    $('app').dataset.screen = name;
    SCREENS.forEach(s => document.querySelectorAll('.v-' + s).forEach(el => { el.hidden = s !== name; }));
    ['clues', 'choices', 'ledger', 'cover-why', 'board'].forEach(id => $(id).replaceChildren());
    $('bar').hidden = name === 'home' || name === 'stale';
    render();
    if (name === 'home') drawHome();
    else if (name !== 'stale') {
      const v = M.view(match, 'guesser'); // 公开信息；编辑画面的谜底由 render 另取
      const what = { edit: '出题', cover: solo() ? 'AI 猜错了' : '换人', guess: '猜题', done: '结算' }[name];
      $('status').textContent = name === 'final' ? '总成绩' : `第 ${M.round(match) + 1}/${M.SIZE} 题 · ${what} · 共 ${M.total(match)} 分`;
      if (name === 'cover') drawCover(v);
      if (name === 'guess') drawGuess(v);
      if (name === 'done') drawDone(v);
      if (name === 'final') drawFinal();
    }
    $(name + '-title').focus();
  }

  // —— 首页 ——
  const HOME_TEXT = $('home-text').textContent;
  /* 口令用过就从网址里拿掉，之后刷新照常续玩 */
  const dropCode = () => { if (query.has('six')) try { history.replaceState(null, '', location.pathname); } catch (e) { /* 本地文件打开时可能不允许 */ } };
  function drawHome() {
    $('warn').hidden = canSave;
    $('resume').hidden = !match;
    if (match) $('resume').textContent = M.over(match) ? `看上一局成绩（${M.total(match)} 分）` : `继续${solo() ? '一人' : '两人'}局，第 ${M.round(match) + 1} 题`;
    $('solo').classList.toggle('primary', !match);
    $('solo-text').textContent = '和 AI 搭档，轮流出题和猜' + bestOf('solo');
    $('duo-text').textContent = '共用一台手机，换人时遮住谜底' + bestOf('duo');
    $('home-text').textContent = invite ? `朋友发来了六题，${LEVEL[invite.level][0]}难度。选一人或两人开始，看你能拿几分。` : HOME_TEXT;
    $('levels').hidden = !!invite;
    $('decline').hidden = !invite;
    $('level-text').textContent = LEVEL[levelNow()][1];
    $('levels').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === record.level));
  }
  $('levels').querySelectorAll('button').forEach(b => { b.onclick = () => { record.level = b.dataset.level; keep(); drawHome(); }; });
  function begin(mode, seed, level = record.level, again = false, bank = undefined) {
    match = M.create({ id: Date.now().toString(36), mode, seed, level, bank, taught: record.taught });
    away = false;
    rerun = again;
    record.recent = [...record.recent, ...M.plan(seed, bank).map(q => q.target)].slice(-3 * M.SIZE); // 近三局的谜底，下次选题避开
    keep();
    draft();
    enter();
    save();
  }
  const start = mode => {
    const x = invite;
    invite = null;
    dropCode();
    if (x) begin(mode, x.seed, x.level, false, x.bank); else begin(mode, newSeed());
  };
  $('decline').onclick = () => { invite = null; dropCode(); drawHome(); $('home-title').focus(); };
  const ask = mode => () => {
    if (!match || M.over(match)) return start(mode);
    openSheet('开始新的一局？', [make('p', { textContent: `上一局停在第 ${M.round(match) + 1} 题，开新局后不能再继续。` })],
      [['取消', null, true], ['开新局', () => start(mode)]]);
  };
  $('solo').onclick = ask('solo');
  $('duo').onclick = ask('duo');
  $('resume').onclick = () => { away = false; dropCode(); if (M.over(match)) show('final'); else enter(); save(); };
  const goHome = () => { away = true; save(); show('home'); };
  $('home-go').onclick = goHome;

  // —— 解释：按公开词义资料重算某一版，逐图标对照两个词 ——
  const level0 = ranking => ranking[0].total;
  function explain(v, i, target, r) {
    const { word, ok } = v.guesses[i];
    const { ranking } = A.guess({ seed: v.seed, words: v.words, guesses: v.guesses.slice(0, i), snapshots: v.snapshots.slice(0, i + 1) }, ofAi(r) ? match.taught : {});
    const mine = ranking.find(x => x.word === word);
    const other = ok ? ranking.find(x => x.word !== word) : ranking.find(x => x.word === target);
    const level = ranking.filter(x => x.total === mine.total).map(x => x.word);
    let say;
    if (ofAi(r) && mine.total < level0(ranking)) say = `词库更新过，按现在的资料重算，和当时的结果不同。`;
    else if (mine.total === other.total) say = `${level.map(w => `「${w}」`).join('')}同为 ${mine.total} 分，${ofAi(r) ? `AI 抽签选了「${word}」` : '这版线索确实分不清'}。`;
    else if (ofAi(r)) say = `在 AI 看来，「${word}」${mine.total} 分领先，「${other.word}」只有 ${other.total} 分。`;
    else say = `按词库资料，「${other.word}」有 ${other.total} 分，「${word}」是 ${mine.total} 分。`;
    const cell = d => (d === null ? '不计' : d > 0 ? '+' + d : d < 0 ? '−' + -d : '0');
    const table = make('table', { className: 'why' }, `<thead><tr><th scope="col">图标</th><th scope="col">${word}</th><th scope="col">${other.word}</th></tr></thead><tbody>` +
      mine.parts.map((p, k) => {
        const q = other.parts[k], sub = k > 0 && mine.parts[k - 1].no === p.no;
        return `<tr class="${p.delta === q.delta ? '' : 'diff'}${sub ? '' : ' head'}"><th scope="row"><b>${sub ? '' : p.no}</b>${svg(p.id)}${ICONS[p.id].name}</th><td>${cell(p.delta)}</td><td>${cell(q.delta)}</td></tr>`;
      }).join('') + `</tbody><tfoot><tr><th scope="row">合计</th><td>${mine.total}</td><td>${other.total}</td></tr></tfoot>`);
    return [make('p', { textContent: say }), table];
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
      $('cover-title').textContent = `AI 猜「${wrong.word}」，不对`;
      $('cover-text').textContent = `还能再猜 ${v.left} 次。看看它是怎么算的，再改线索。`;
      const { target } = M.view(match, 'author'), lost = A.missed(target, v.snapshots.slice(-1), match.taught);
      $('cover-why').replaceChildren(...(lost.length ? [make('p', { textContent: `AI 不知道${lost.map(x => teachText(target, x)).join('，')}，所以少算了分。本题结束后可以教它。` })] : []),
        ...explain(v, v.guesses.length - 1, target));
      $('cover-why').scrollTop = 0;
      $('take').textContent = '改线索';
      return;
    }
    const who = NAME[role[v.phase === 'guess' ? 'guesser' : 'author']], other = NAME[role[v.phase === 'guess' ? 'author' : 'guesser']];
    $('cover-title').textContent = `请交给${who}`;
    $('cover-text').textContent = v.phase === 'guess' ? `谜底已经收起。${who}接手后会看到图标线索和六个候选词。`
      : wrong ? `${other}猜的是「${wrong.word}」，不对。还能再猜 ${v.left} 次，请${who}修改线索。`
      : `这一题由${who}出题。接手后会看到谜底，请${other}先别看屏幕。`;
    $('take').textContent = v.phase === 'guess' ? `我是${who}，看线索` : wrong ? `我是${who}，改线索` : `我是${who}，看谜底`;
  }
  $('take').onclick = () => show(M.view(match, 'guesser').phase);

  // 切到后台时两人局立刻遮屏，回来须重新确认接手。单人局没有要防的人，不打断
  function cover() {
    if (!match || solo() || !(screen === 'edit' || screen === 'guess')) return;
    if (sheet.open) sheet.close();
    show('cover');
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cover(); });
  window.addEventListener('pagehide', cover);

  function drawGuess(v) {
    const now = v.snapshots[v.snapshots.length - 1], prev = v.snapshots[v.snapshots.length - 2];
    $('clues').style.setProperty('--n', now.length); // 组数与最宽的一组决定卡片大小
    $('clues').style.setProperty('--m', Math.max(2, ...now.map(c => 1 + c.attrs.length)));
    $('guess-title').textContent = `第 ${v.snapshots.length} 版线索，还能猜 ${v.left} 次，这次猜中得 ${v.worth} 分`;
    $('clues').replaceChildren(...now.map(c => {
      const row = make('div', { className: 'crow' }, `<b aria-hidden="true">${c.no}<small>${c.no > 1 ? '相关' : '谜底'}</small></b>`);
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', `第 ${c.no} 组，${c.no > 1 ? '相关事物' : '谜底本身'}`);
      const old = prev && prev.find(p => p.no === c.no);
      [c.cls, ...c.attrs].forEach((id, i) => {
        const fresh = prev && !(old && (i ? old.attrs.includes(id) : old.cls === id));
        const b = make('button', { type: 'button', className: i ? '' : 'cls', onclick: () => showMeaning(id, false) },
          svg(id) + `<span>${ICONS[id].name}</span>` + (fresh ? '<i>新</i>' : ''));
        b.dataset.icon = id;
        b.setAttribute('aria-label', `第 ${c.no} 组${i ? '属性' : '物类'}，${ICONS[id].name}${fresh ? '，新增' : ''}，点按看词义`);
        row.append(b);
      });
      return row;
    }));
    $('choices').replaceChildren(...v.words.map(w => {
      const out = v.guesses.some(x => x.word === w);
      const b = make('button', { type: 'button', textContent: w, onclick: () => {
        if (out) return toast(`「${w}」已排除，换一个`);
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
  function drawChoice() {
    $('choices').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.word === choice));
    $('confirm').textContent = choice ? `就猜「${choice}」` : '先选一个词';
    $('confirm').setAttribute('aria-disabled', !choice);
  }
  $('confirm').onclick = () => {
    if (!choice) return toast('先选一个词，再确认');
    ticket('guesser')({ type: 'guess', word: choice });
  };

  /* AI 出题时，说明相关事物原本指什么 */
  function notes(v, r) {
    if (!byAi(r)) return [];
    return v.snapshots[v.snapshots.length - 1].filter(c => c.no > 1)
      .map(c => make('p', { textContent: `第 ${c.no} 组想说的是：${BOOK[v.target].links.find(l => l.cls === c.cls).note}` }));
  }
  /* 某一题的完整依据，结算页和总成绩页共用 */
  function ledger(v, r) {
    const { reason, attempt, by, points } = v.result;
    const why = reason === 'hit' ? `第 ${attempt} 次猜中得 ${points} 分。三次依次值 ${J.POINTS.join('、')} 分。`
      : reason === 'miss' ? '三次猜测都不对，不得分。' : `${solo() ? '你' : NAME[M.roles(match, r)[by]]}放弃，不得分。`;
    return [
      make('p', {}, `谜底是 <strong>${v.target}</strong>`), make('p', { textContent: why }), ...(ofAi(r) ? teachBox(v) : []),
      ...v.snapshots.map((snap, i) => {
        const g = v.guesses[i], box = make('section', {}, `<h3>第 ${i + 1} 版：${g ? `猜「${g.word}」${g.ok ? '✓ 正确' : '✕ 不对'}` : '没有猜'}</h3>`);
        box.append(...snap.map(clueRow));
        if (g && solo() && !(byAi(r) && g.ok)) box.append(...explain(v, i, v.target, r));
        return box;
      }), ...notes(v, r)];
  }

  function drawDone(v) {
    const { points, reason } = v.result;
    $('done-title').textContent = reason === 'hit' ? `${ofAi() ? 'AI ' : ''}猜中了，得 ${points} 分` : reason === 'miss' ? '三次都没猜中，得 0 分' : '已放弃，得 0 分';
    $('done').classList.toggle('hit', reason === 'hit');
    $('ledger').replaceChildren(...ledger(v));
    $('ledger').scrollTop = 0;
    $('go').textContent = M.over(match) ? '看总成绩' : '下一题';
  }
  $('go').onclick = () => {
    if (M.over(match)) return show('final');
    const r = M.next(match, M.round(match));
    if (r.error) return toast(r.error);
    match = r.state;
    draft();
    enter();
    save();
  };

  // —— 总成绩 ——
  function drawFinal() {
    const sum = M.total(match), pass = sum >= M.PASS;
    $('final-title').textContent = `${pass ? '过关' : '没过关'}：${sum} / ${M.MAX} 分`;
    const key = match.mode + '-' + match.level;
    if (!rerun && !(record.best[key] >= sum)) { record.best[key] = sum; keep(); }
    $('final-text').textContent = (pass ? `过关线是 ${M.PASS} 分。` : `离过关还差 ${M.PASS - sum} 分。`) + '点一题可看依据。';
    $('board').replaceChildren(recapBox(), ...M.results(match).map((x, r) => {
      const v = M.view(match, 'guesser', r), role = M.roles(match, r), name = k => (solo() ? (role[k] === 'ai' ? 'AI ' : '你') : NAME[role[k]]);
      const end = x.reason === 'hit' ? `第 ${x.attempt} 次猜中` : x.reason === 'miss' ? '三次没中' : '放弃';
      return make('button', { type: 'button', onclick: () => {
        const box = make('div', { className: 'ledger' });
        box.append(...ledger(v, r));
        openSheet(`第 ${r + 1} 题：得 ${x.points} 分`, [box], [['关闭', null, true]]);
      } }, `<b>${r + 1}</b><span>${v.target}</span><small>${name('author')}出题，${end}</small><i>${x.points} 分</i>`);
    }), make('p', { className: 'seed', textContent: `${LEVEL[match.level][0]}难度 · 本局种子 ${match.seed}` }));
    $('board').scrollTop = 0;
  }
  function recapBox() {
    const { points, best } = M.recap(match), who = k => (solo() ? (k === 'ai' ? 'AI ' : '你') : NAME[k]);
    const out = [make('div', { textContent: Object.keys(points).map(k => `${who(k)}出题共得 ${points[k]} 分`).join('，') + '。' })];
    if (best) {
      const row = make('div', { className: 'icons' }, best.snapshot.map(c => `<b>${c.no}</b>` + [c.cls, ...c.attrs].map(svg).join('')).join(''));
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', best.snapshot.map(c => `第 ${c.no} 组：${names(c)}`).join('；'));
      out.push(make('div', { textContent: `最精炼的线索：第 ${best.round + 1} 题，${best.icons} 个图标说出「${best.target}」。${best.rivals ? `当时还有 ${best.rivals} 个词同样说得通，${solo() ? '运气不错' : '很有默契'}。` : ''}` }), row);
    }
    const box = make('div', { id: 'recap' });
    box.append(...out);
    return box;
  }
  /* 战绩只有分数和口令，不含谜底 */
  $('share').onclick = () => {
    const sum = M.total(match), web = /^https?:$/.test(location.protocol);
    const box = make('textarea', { readOnly: true, value: [`图标翻译社 · ${solo() ? '一人局' : '两人局'} · ${LEVEL[match.level][0]}`,
      `${sum}/${M.MAX} 分，${sum >= M.PASS ? '过关' : '没过关'}（${M.results(match).map(x => x.points).join(' ')}）`,
      ...(web ? ['同样六题，换你来：', `${location.origin}${location.pathname}?six=${M.code(match)}`] : [])].join('\n') });
    box.setAttribute('aria-label', '要发送的文字');
    const copy = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(box.value); ok = true; } catch (e) {
        box.focus(); box.select();
        try { ok = document.execCommand('copy'); } catch (x) { /* 留给玩家手动复制 */ }
      }
      note.textContent = ok ? '已复制，去粘贴给朋友吧。' : '没能自动复制，请长按上面的文字手动复制。';
    };
    const note = make('p', { textContent: '不含谜底。朋友打开链接会玩到同样的六题。' });
    note.setAttribute('role', 'status');
    if (!web) note.textContent = '现在是从本地文件打开的，没有可以发送的链接。';
    openSheet('发给朋友', [box, note], [['关闭', null]]);
    $('sheet-actions').append(make('button', { type: 'button', className: 'primary', id: 'copy', textContent: '复制', onclick: copy })); // 复制后不关闭，好看到结果
  };
  $('again').onclick = () => begin(match.mode, match.seed, match.level, true, match.bank);
  $('fresh').onclick = () => begin(match.mode, newSeed(), match.level);

  // —— 菜单与玩法 ——
  $('menu').onclick = () => {
    const actions = [['关闭', null, true], ['回首页', goHome]];
    if (screen === 'edit' || screen === 'guess') {
      const send = ticket(screen === 'edit' ? 'author' : 'guesser');
      actions.splice(1, 0, ['放弃本题', () => openSheet('放弃这一题？', [make('p', { textContent: '本题记 0 分，并公布谜底。' })],
        [['取消', null, true], ['放弃', () => send({ type: 'giveup' })]])]);
    }
    openSheet('菜单', [make('p', { textContent: canSave ? '进度已自动保存，回首页后可以继续。' : '这个浏览器不能保存进度。回首页后可以继续，关闭或刷新网页就不行了。' }), soundButton()], actions);
  };

  $('help').onclick = $('home-help').onclick = () => openSheet('玩法', [make('ol', {}, [
    '一局六题，两边轮流出题。出题者用图标描述谜底，搭档从六个候选词里猜。',
    `每题最多猜三次，依次猜中得 3、2、1 分。总分 ${M.PASS} 过关，满分 ${M.MAX}。`,
    '出题：先点空格，再点下方图标。第 1 组说谜底本身，必须有一个物类；第 2、3 组说相关事物，例如它吃什么、住哪里。',
    '每组最多三个不同属性，全部图标最多八个。点已放的图标可移除。',
    '熟练和进阶难度限制每版的图标数，依次最多 4、6、8 个和 3、5、8 个，双方都一样。',
    '发布后线索锁定。猜错的词会排除，再发布前至少改动一组内容，只换顺序不算。',
    'AI 按图标算分：第 1 组物类对上加 4；相关事物的物类对上加 2、对不上减 2；属性对上加 2、对不上减 1。较远的联想，物类和属性各加 1，不倒扣。分最高的就是它的答案，同分抽签。',
    '合理的联想 AI 没认出来，可以在结算页教它，从下一局起生效。首页「AI 笔记」能查看和忘掉。',
    '长按图标可看它的多种意思。'
  ].map(x => `<li>${x}</li>`).join(''))], [['知道了', null, true]]);

  // —— 例子：熊猫题，点着走一遍 ——
  const DEMO = [{ no: 1, cls: 'animal', attrs: ['bw'] }, { no: 2, cls: 'plant', attrs: ['slim'] }];
  const say = t => make('p', { textContent: t });
  function demo(step, note) {
    const pick = fn => ['斑马', '熊猫', '老虎'].map(w => [w, () => fn(w)]);
    if (step === 1) openSheet('例子：这是什么动物？', [clueRow(DEMO[0]), say('第 1 组说的是谜底本身：动物，黑白。点一个你觉得对的。')],
      pick(w => demo(2, w === '老虎' ? '老虎不是黑白的。熊猫和斑马才说得通，可到底是哪个？' : `「${w}」说得通，可${w === '熊猫' ? '斑马' : '熊猫'}也黑白相间，还分不清。`)));
    else if (step === 2) openSheet('例子：补一组线索', [say(note), ...DEMO.map(clueRow), say('第 2 组说的是相关事物：细长的植物。现在是哪个？')],
      pick(w => (w === '熊猫' ? demo(3) : demo(2, `不是「${w}」。想想谁离不开细长的植物？`))));
    else openSheet('对，是熊猫', [...DEMO.map(clueRow), say('细长的植物是竹子。「细长」只形容同组的植物，不是说熊猫细长。'), say('你出题时也这样想：先说它是什么、什么样，再用相关事物说它吃什么、住哪里、和什么一起出现。')], [['知道了', null, true]]);
  }
  $('demo').onclick = () => demo(1);

  // —— 启动：有没玩完的局就接着玩，主动回过首页的停在首页 ——
  canSave = !!store(s => { s.setItem(KEY + ':t', '1'); s.removeItem(KEY + ':t'); return true; });
  const saved = restore();
  if (!saved) drawGrid();
  if (invite && saved && M.code(match) === M.code(invite)) invite = null; // 这六题已经在玩或玩过
  if (!saved || away || invite) show('home');
  else if (M.over(match)) show('final');
  else enter();
  if (lastText && !saved) toast('上一局的存档已失效，请开新局');
  else if (query.has('six') && !M.decode(query.get('six'))) toast('这条链接里的题目读不出来，可以随机开局');
  screenGuard = 0; // 首屏前面没有画面，不必防穿透
})();
