/* 界面层：把编辑器状态画到页面，处理触控。 */
(function () {
  'use strict';
  const { icons: { CATS, ICONS, ORDER, svg }, words: { GROUPS, BOOK, SAMPLES }, editor: E, judge: J, ai: A } = globalThis.TY;
  const $ = id => document.getElementById(id);
  const LONG_PRESS = 450, MOVE_LIMIT = 10, SWITCH_GUARD = 350;

  // 抽签种子：网址加 ?seed=数字 可重现；默认随机
  const asked = new URLSearchParams(location.search).get('seed');
  const SEED = /^\d{1,9}$/.test(asked || '') ? +asked : Math.floor(Math.random() * 1e9);

  let turn = 0, serial = 0, game; // game 只交给裁判函数，界面一律经 J.view 取数
  let mate = null; // 玩家出题时谁来猜：'ai' 或 'peer'，首次发布时选定
  let screen = 'edit', choice = null;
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
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2200);
  }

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
    // 非编辑画面不渲染谜底与草稿
    const editing = screen === 'edit', v = editing ? J.view(game, 'author') : null;
    const groups = editing ? st.groups : E.create().groups;
    $('target').textContent = !editing ? '' : veiled ? '已遮住' : v.target;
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
    $('undo').setAttribute('aria-disabled', !st.past.length);
    $('redo').setAttribute('aria-disabled', !st.future.length);
    $('clear').setAttribute('aria-disabled', !E.count(st));
    $('check').textContent = `发布 ${E.count(st)}/${E.MAX_ICONS}`;
  }

  // —— 按钮 ——
  $('undo').onclick = () => act(E.undo(st));
  $('redo').onclick = () => act(E.redo(st));
  $('clear').onclick = () => { const had = E.count(st); act(E.clear(st)); if (had) toast('已清空，可撤销'); };
  $('info').onclick = () => { setInfo(!infoMode); if (infoMode) toast('点任意图标看词义'); };
  $('veil').onclick = () => { veiled = !veiled; render(); };

  const clueRow = c => make('div', { className: 'clue' },
    `<b>${c.no}</b>` + [c.cls, ...c.attrs].map(id => `<figure>${svg(id)}<figcaption>${ICONS[id].name}</figcaption></figure>`).join(''));

  $('check').onclick = () => {
    const errors = J.publishErrors(st.groups, J.view(game, 'author').lastGroups);
    if (errors.length) {
      return openSheet('还不能发布', [make('ul', {}, errors.map(e => `<li>${e}</li>`).join(''))], [['继续修改', null, true]]);
    }
    const seq = game.seq, groups = st.groups;
    const send = who => () => { mate = who; play('author', seq, { type: 'publish', groups }); };
    const ways = mate ? [['发布', send(mate), true]] : [['给同伴猜', send('peer')], ['让 AI 猜', send('ai'), true]];
    openSheet('发布这版线索？', [make('p', { textContent: mate === 'ai' ? 'AI 只看得到下面这些图标。' : '猜者会看到下面这些图标。发布后到猜完前不能修改。' }), ...E.snapshot(groups).map(clueRow)],
      [['继续修改', null], ...ways]);
  };

  // —— 对局流程 ——
  // 出题与猜题交替，每走完一圈词库对调
  const machineAuthor = () => (turn + Math.floor(turn / SAMPLES.length)) % 2 === 1;
  const actor = { edit: 'author', guess: 'guesser' };

  function play(seat, seq, action) {
    const r = J.act(game, Object.assign({ id: game.id, seq, seat }, action));
    if (r.error) return toast(r.error);
    game = r.state;
    choice = null;
    if (!machineAuthor() && mate === 'ai' && game.phase === 'guess') {
      // AI 只拿到猜者副本
      return play('guesser', game.seq, { type: 'guess', word: A.guess(J.view(game, 'guesser')).word });
    }
    if (game.phase === 'done') return show('done');
    if (!machineAuthor()) return show('cover');
    if (game.phase === 'edit') {
      const wrong = game.guesses[game.guesses.length - 1];
      publishClue();
      show('guess');
      return toast(`不是「${wrong.word}」，线索已增补`);
    }
    show('guess');
  }
  function publishClue() {
    const r = J.act(game, { id: game.id, seq: game.seq, seat: 'author', type: 'publish', groups: A.author(J.view(game, 'author')).groups });
    if (r.error) throw new Error(r.error);
    game = r.state;
  }

  function show(name) {
    screen = name;
    $('toast').classList.remove('on');
    screenGuard = performance.now() + SWITCH_GUARD;
    setInfo(false);
    ['edit', 'cover', 'guess', 'done'].forEach(s => document.querySelectorAll('.v-' + s).forEach(el => { el.hidden = s !== name; }));
    ['clues', 'choices', 'ledger', 'cover-why'].forEach(id => $(id).replaceChildren());
    render();
    const v = J.view(game, 'guesser'); // 公开信息；编辑画面的谜底由 render 另取
    const started = v.snapshots.length > 0;
    $('next').hidden = name === 'cover' || name === 'done';
    $('next').textContent = started ? '放弃' : '换题';
    $('status').textContent = `第 ${turn + 1} 题 · ` + (name === 'done' ? '结算' : machineAuthor() ? '你来猜' : name === 'edit' ? `出题，还剩 ${v.left} 次` : mate === 'ai' ? 'AI 猜错了' : '交给同伴猜');
    if (name === 'cover') drawCover(v);
    if (name === 'guess') drawGuess(v);
    if (name === 'done') drawDone(v);
    if (name !== 'edit') $(name + '-title').focus();
  }

  // —— 解释：按公开词义资料重算某一版，逐图标对照两个词 ——
  function explain(v, i, target) {
    const { word, ok } = v.guesses[i];
    const { ranking } = A.guess({ seed: v.seed, words: v.words, guesses: v.guesses.slice(0, i), snapshots: v.snapshots.slice(0, i + 1) });
    const mine = ranking.find(r => r.word === word);
    const other = ok ? ranking.find(r => r.word !== word) : ranking.find(r => r.word === target);
    const level = ranking.filter(r => r.total === mine.total).map(r => r.word);
    const byAi = !machineAuthor();
    let say;
    if (mine.total === other.total) say = `${level.map(w => `「${w}」`).join('')}同为 ${mine.total} 分，${byAi ? `AI 抽签选了「${word}」` : '这版线索确实分不清'}。`;
    else if (byAi) say = `在 AI 看来，「${word}」${mine.total} 分领先，「${other.word}」只有 ${other.total} 分。`;
    else say = `按词库资料，「${other.word}」有 ${other.total} 分，「${word}」是 ${mine.total} 分。`;
    const cell = d => (d === null ? '不计' : d > 0 ? '+' + d : d < 0 ? '−' + -d : '0');
    const table = make('table', { className: 'why' }, `<thead><tr><th scope="col">图标</th><th scope="col">${word}</th><th scope="col">${other.word}</th></tr></thead><tbody>` +
      mine.parts.map((p, k) => {
        const q = other.parts[k], sub = k > 0 && mine.parts[k - 1].no === p.no;
        return `<tr class="${p.delta === q.delta ? '' : 'diff'}${sub ? '' : ' head'}"><th scope="row"><b>${sub ? '' : p.no}</b>${svg(p.id)}${ICONS[p.id].name}</th><td>${cell(p.delta)}</td><td>${cell(q.delta)}</td></tr>`;
      }).join('') + `</tbody><tfoot><tr><th scope="row">合计</th><td>${mine.total}</td><td>${other.total}</td></tr></tfoot>`);
    return [make('p', { textContent: say }), table];
  }

  function drawCover(v) {
    const toGuesser = v.phase === 'guess', wrong = v.guesses[v.guesses.length - 1];
    $('cover-title').textContent = toGuesser ? '请交给猜者' : '请交还出题者';
    $('cover-text').textContent = toGuesser ? '谜底已经收起。接手后会看到图标线索和六个候选词。'
      : `猜的是「${wrong.word}」，不对。还能再猜 ${v.left} 次，请出题者修改线索。`;
    if (mate === 'ai') {
      // 仍是出题者本人在看，不用交接；谜底由出题者副本取
      $('cover-title').textContent = `AI 猜「${wrong.word}」，不对`;
      $('cover-text').textContent = `还能再猜 ${v.left} 次。看看它是怎么算的，再改线索。`;
      $('cover-why').replaceChildren(...explain(v, v.guesses.length - 1, J.view(game, 'author').target));
      $('cover-why').scrollTop = 0;
      $('take').textContent = '改线索';
      return;
    }
    $('take').textContent = toGuesser ? '我是猜者，看线索' : '我是出题者，改线索';
  }
  $('take').onclick = () => {
    if (game.phase === 'guess') return show('guess');
    st = E.from(J.view(game, 'author').lastGroups);
    const free = st.groups[0].indexOf(null); // 先选中主组空格，图标库立即可用
    if (free > 0) act(E.select(st, 0, free));
    show('edit');
  };

  function drawGuess(v) {
    const now = v.snapshots[v.snapshots.length - 1], prev = v.snapshots[v.snapshots.length - 2];
    $('guess-title').textContent = `第 ${v.snapshots.length} 版线索，还能猜 ${v.left} 次，这次猜中得 ${v.worth} 分`;
    $('clues').replaceChildren(...now.map(c => {
      const row = make('div', { className: 'crow' }, `<b>${c.no}<small>${c.no > 1 ? '副组' : '主组'}</small></b>`);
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
    play('guesser', game.seq, { type: 'guess', word: choice });
  };

  /* AI 出题时，说明副组原本指什么 */
  function notes(v) {
    if (!machineAuthor()) return [];
    const last = v.snapshots[v.snapshots.length - 1].filter(c => c.no > 1);
    return last.map(c => make('p', { textContent: `第 ${c.no} 组想说的是：${BOOK[v.target].links.find(l => l.cls === c.cls).note}` }));
  }

  function drawDone(v) {
    const { points, reason, attempt, by } = v.result;
    $('done-title').textContent = reason === 'hit' ? `${mate === 'ai' ? 'AI ' : ''}猜中了，得 ${points} 分` : reason === 'miss' ? '三次都没猜中，得 0 分' : '已放弃，得 0 分';
    const why = reason === 'hit' ? `第 ${attempt} 次猜中得 ${points} 分。三次依次值 ${J.POINTS.join('、')} 分。`
      : reason === 'miss' ? '三次猜测都不对，不得分。' : `${by === 'author' ? '出题者' : '猜者'}放弃，不得分。`;
    $('ledger').replaceChildren(
      make('p', {}, `谜底是 <strong>${v.target}</strong>`), make('p', { textContent: why }),
      ...v.snapshots.map((snap, i) => {
        const g = v.guesses[i], box = make('section', {}, `<h3>第 ${i + 1} 版：${g ? `猜「${g.word}」${g.ok ? '✓ 正确' : '✕ 不对'}` : '没有猜'}</h3>`);
        box.append(...snap.map(clueRow));
        if (g && !(machineAuthor() && g.ok) && mate !== 'peer') box.append(...explain(v, i, v.target));
        return box;
      }), ...notes(v), make('p', { className: 'seed', textContent: `抽签种子 ${SEED}` }));
    $('ledger').scrollTop = 0;
  }

  function start() {
    const [group, word] = SAMPLES[turn % SAMPLES.length], { words } = GROUPS[group];
    game = J.create(++serial, words, words[word], SEED + turn);
    st = E.create(); tab = 'class'; choice = null; mate = null;
    if (machineAuthor()) publishClue();
    drawGrid();
    show(machineAuthor() ? 'guess' : 'edit');
  }
  const nextSample = () => { turn++; start(); };
  $('go').onclick = nextSample;
  $('next').onclick = () => {
    if (game.versions.length) {
      const seat = actor[game.phase], seq = game.seq;
      return openSheet('放弃这一题？', [make('p', { textContent: '本题记 0 分，并公布谜底。' })],
        [['取消', null, true], ['放弃', () => play(seat, seq, { type: 'giveup' })]]);
    }
    if (!E.count(st)) return nextSample();
    openSheet('换一题？', [make('p', { textContent: '当前线索会丢弃，且不能撤销。' })], [['取消', null, true], ['丢弃并换题', nextSample]]);
  };

  $('help').onclick = () => openSheet('玩法', [make('ol', {}, [
    '一人用图标描述谜底，另一人从六个候选词里猜。最多猜三次，猜中依次得 3、2、1 分。',
    '出题：先点空格，再点下方图标。主组必须有一个物类，副组写相关事物，例如它吃什么、住哪里。',
    '每组最多三个不同属性，全部图标最多八个。点已放的图标可移除。',
    '发布后线索锁定。猜错的词会排除，再发布前至少改动一组内容，只换顺序不算。',
    '出题和猜题交替。你出的题可以让 AI 猜，也可以给身边同伴猜；轮到你猜时由 AI 出题。',
    'AI 按图标算分：主组物类对上加 4，副组物类对上加 2、对不上减 2，属性对上加 2、对不上减 1。分最高的就是它的答案，同分抽签。',
    '长按图标可看它的多种意思。'
  ].map(x => `<li>${x}</li>`).join(''))], [['知道了', null, true]]);

  start();
  screenGuard = 0; // 首屏前面没有画面，不必防穿透
})();
