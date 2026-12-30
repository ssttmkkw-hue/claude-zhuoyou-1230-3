/* 猜题的界面：线索、候选词或答案框、确认键，几种玩法共用。猜完怎么走在 app.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { ICONS, RELS, svg }, editor: E, judge: J, match: M } = T;
  T.ui = Object.assign(T.ui || {}, { guess: app => {
  const { $, make, toast, record, NAME, changeText, hintOf, tip, ticket } = app, { showMeaning, showRel } = app.edit;
  let choice = null; // 选中或写下、还没确认的答案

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
      $('reply-hint').textContent = v.relay ? (v.step < v.relay.length - 1 ? `下一棒${NAME[v.relay[v.step + 1]]}只看得到你写的词。` : '这是最后一棒，写完就揭晓。') : `提示：${hintOf(v)}。${v.party ? `${NAME[M.roles(app.match).author]}来点最先喊对的人。` : v.guesses.length ? `不是：${v.guesses.map(x => x.word).join('、')}` : ''}`;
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
  const blankChoice = () => (app.match.mode === 'party' ? '先点谁喊对了' : app.match.mode === 'relay' ? '先写一个词' : app.match.mode === 'free' ? '先写下答案' : record.quick ? '点一个词就猜' : '先选一个词');
  $('answer').oninput = () => { choice = $('answer').value.trim() || null; drawChoice(); };
  function drawChoice() {
    $('choices').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.word === choice));
    $('confirm').textContent = app.match.mode === 'party' ? (!choice ? blankChoice() : choice !== J.NOBODY ? `${NAME[choice]}猜中了，看谜底` : M.view(app.match, 'guesser').left > 1 ? '没人猜中，补线索' : '没人猜中，看谜底') : app.match.mode === 'relay' ? (choice ? `写好了，${M.view(app.match, 'guesser').step < M.view(app.match, 'guesser').relay.length - 1 ? '传下去' : '揭晓'}` : blankChoice()) : $('app').classList.contains('typing') ? '就猜这个' : choice ? `就猜「${choice}」` : blankChoice();
    $('confirm').setAttribute('aria-disabled', !choice);
  }
  $('confirm').onclick = () => {
    if (!choice) return toast(blankChoice() + (record.quick && !M.ownWord(app.match) ? '' : '，再确认'));
    ticket('guesser')({ type: 'guess', word: choice });
  };

  return { draw: drawGuess, drawChoice, forget: () => { choice = null; } };
  } });
})(globalThis);
