/* 单题结算的界面：每一版的依据、AI 怎么算分、教 AI 和 AI 笔记，几种玩法各有各的写法。换题在 app.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { ICONS, svg }, words: { BOOK }, judge: J, ai: A, match: M, apart: X } = T;
  T.ui = Object.assign(T.ui || {}, { result: app => {
  const { $, esc, make, say, clueRow, sheet, openSheet, toast, speak, record, keep, isTwo, isCard, NAME, solo, byAi, ofAi, anyName } = app;
  // —— 解释：按公开词义资料重算某一版，逐图标对照两个词 ——
  const level0 = ranking => ranking[0].total;
  /* 怎么把谜底和猜错的词分开，用在题目结束后的建议里。给了这一题的候选词，才说怎么和另外五个都分开 */
  const partText = (target, wrong, words) => { const { attr, cls, both } = A.part(target, wrong, words), list = [attr && `用「${ICONS[attr].name}」`, cls && `加一组「${ICONS[cls].name}」`].filter(Boolean); return list.length ? `要和「${wrong}」分开，可以${list.join('，或')}。${both && words ? `想和另外五个词都分开，把${both.map(id => `「${ICONS[id].name}」`).join('')}一起用。` : ''}` : ''; };
  function explain(v, i, target, r) {
    const { word, ok } = v.guesses[i];
    const { ranking, keen } = A.guess({ seed: v.seed, words: v.words, guesses: v.guesses.slice(0, i), snapshots: v.snapshots.slice(0, i + 1) }, ofAi(r) ? app.match.taught : {});
    const unsure = word === J.NOBODY, mine = unsure ? ranking.find(x => x.word !== target) : ranking.find(x => x.word === word);
    const other = ok ? ranking.find(x => x.word !== word) : ranking.find(x => x.word === target);
    const level = ranking.filter(x => x.total === mine.total).map(x => x.word);
    let say;
    if (unsure) say = `${ranking.filter(x => x.total === ranking[0].total).map(x => `「${x.word}」`).join('')}同为 ${ranking[0].total} 分，AI 没把握，就没猜。`;
    else if (ofAi(r) && mine.total < level0(ranking)) say = `词库更新过，按现在的资料重算，和当时的结果不同。`;
    else if (mine.total === other.total) say = `${level.map(w => `「${w}」`).join('')}同为 ${mine.total} 分，${!ofAi(r) ? '这版线索确实分不清' : keen.length === 1 && keen[0] === word ? `AI 犹豫了一下，觉得这样说更像「${word}」` : `AI 抽签选了「${word}」`}。`;
    else if (ofAi(r)) say = `在 AI 看来，「${word}」${mine.total} 分领先，「${other.word}」只有 ${other.total} 分。`;
    else say = `按词库资料，「${other.word}」有 ${other.total} 分，「${word}」是 ${mine.total} 分。`;
    const wrong = !ok && !unsure && A.trip(target, word, v.snapshots[i], ofAi(r) ? app.match.taught : {});
    const tip = v.result && ofAi(r) && !v.few && !ok ? partText(target, word, v.words) : ''; // 还没猜完时不给答案
    const near = mine.parts.some((p, k) => p.near || other.parts[k].near); // 只是意思相近的，说明为什么是 0
    const cell = d => (d === null ? '不计' : d > 0 ? '+' + d : d < 0 ? '−' + -d : '0');
    const table = make('table', { className: 'why' }, `<thead><tr><th scope="col">图标</th><th scope="col">${mine.word}</th><th scope="col">${other.word}</th></tr></thead><tbody>` +
      mine.parts.map((p, k) => {
        const q = other.parts[k], sub = k > 0 && mine.parts[k - 1].no === p.no;
        return `<tr class="${p.delta === q.delta ? '' : 'diff'}${sub ? '' : ' head'}"><th scope="row"><b>${sub ? '' : p.no}</b>${svg(p.id)}${anyName(p.id)}</th><td>${cell(p.delta)}</td><td>${cell(q.delta)}</td></tr>`;
      }).join('') + `</tbody><tfoot><tr><th scope="row">合计</th><td>${mine.total}</td><td>${other.total}</td></tr></tfoot>`);
    return [make('p', { textContent: say }), ...(wrong ? [make('p', { className: 'trip', textContent: `最容易误会的是第 ${wrong.no} 组「${anyName(wrong.id)}」：「${word}」${cell(wrong.wrong)}，「${target}」${cell(wrong.target)}。` })] : []), ...(tip ? [make('p', { className: 'part', textContent: tip })] : []), table, ...(near ? [make('p', { className: 'fine', textContent: '意思相近的图标，例如「发光」和「闪烁」，对不上也不扣分。' })] : [])];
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
    const list = A.missed(v.target, v.snapshots, app.match.taught);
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
    if (v.relay) return relayLedger(v, r === undefined ? M.round(app.match) : r);
    if (v.card) return app.riddles.ledger(v);
    const { reason, attempt, by, points } = v.result;
    const lines = v.party && v.guesses.map(g => (g.ok ? `${NAME[g.word]}猜中` : '没人猜中'));
    const why = v.party && reason === 'hit' ? `${NAME[v.guesses[attempt - 1].word]}看到第 ${attempt} 版猜中，和出题的${NAME[M.roles(app.match, r).author]}各得 ${points} 分。三版依次值 ${J.POINTS.join('、')} 分。`
      : v.party && reason === 'miss' ? '三版都没人猜中，不得分。' : reason === 'hit' ? `第 ${attempt} 次猜中得 ${points} 分。三次依次值 ${J.POINTS.join('、')} 分。`
      : reason === 'miss' ? '三次猜测都不对，不得分。' : `${solo() ? '你' : NAME[M.roles(app.match, r)[by]]}${v.result.late ? '没赶上限时' : '放弃'}，不得分。`;
    return [
      make('p', {}, v.target === null ? '没有写谜底' : `谜底是 <strong>${esc(v.target)}</strong>`), make('p', { textContent: why }), ...app.riddles.buttons(v), ...(v.few ? duetBox(v) : ofAi(r) ? teachBox(v) : []),
      ...v.snapshots.map((snap, i) => {
        const g = v.guesses[i], box = make('section', {}, `<h3>第 ${i + 1} 版：${lines && g ? esc(lines[i]) : g && g.word === J.NOBODY ? 'AI 分不清，没有猜' : g ? `猜「${esc(g.word)}」${g.ok ? (v.free && J.letters(g.word) !== J.letters(v.target) ? '✓ 出题者判对' : '✓ 正确') : '✕ 不对'}` : '没有猜'}</h3>`);
        box.append(...snap.map(c => clueRow(c)));
        if (g && solo() && !(byAi(r) && g.ok)) box.append(...explain(v, i, v.target, r));
        return box;
      }), ...notes(v, r)];
  }

  /* 默契挑战：两份配图上下对照，标出一样的，再给一个聊天话头 */
  function twinLedger(v, r) {
    const { reason, points, same, by } = v.result, role = M.roles(app.match, r), who = [NAME[role.author], NAME[role.guesser]];
    const out = [make('p', {}, `词是 <strong>${v.target}</strong>`), make('p', { textContent: reason === 'giveup' ? `${NAME[role[by]]}${v.result.late ? '没赶上限时' : '放弃'}，不得分。` : `有 ${points} 个图标一样，得 ${points} 分。第 1 组对第 1 组；相关事物要物类相同，才接着比属性。` })];
    v.snapshots.forEach((snap, i) => {
      const box = make('section', {}, `<h3>${esc(who[i])}的配图</h3>`);
      box.append(...snap.map(c => clueRow(c, same && same[i ? 'b' : 'a'])));
      out.push(box);
    });
    const redo = same && app.match.redo[r === undefined ? M.round(app.match) : r];
    if (redo) out.splice(2, 0, make('p', { className: 'closer', textContent: `上次对上 ${redo.before} 个，这次 ${points} 个，${points > redo.before ? '靠近了' : points < redo.before ? '更远了' : '没有变'}。` }));
    const odd = same && v.snapshots.map((snap, i) => snap.flatMap(c => [c.cls, ...c.attrs].filter(id => !same[i ? 'b' : 'a'].includes(`${c.no}:${id}`)))[0]);
    const foes = same && X.clash(...v.snapshots);
    if (foes) out.push(make('p', { className: 'talk', textContent: `聊一聊：说到「${v.target}」，${who[0]}想到「${ICONS[foes[0]].name}」，${who[1]}想到「${ICONS[foes[1]].name}」，正好相反。各是怎么想的？` }));
    else if (odd && odd.some(Boolean)) out.push(make('p', { className: 'talk', textContent: '聊一聊：' + odd.map((id, i) => id && `${who[i]}为什么选「${ICONS[id].name}」？`).filter(Boolean).join('') }));
    return out;
  }

  /* 接力翻译：从头到尾一棒一棒摊开，标出在哪里变了样 */
  const relayWords = v => [v.target, ...v.guesses.map(g => g.word)];
  /* 刚传完时一棒一棒翻开：held 记着翻到这一条的第几棒。刷新或回看时直接看全部 */
  let held = null;
  const hold = id => { held = { id, step: 0 }; };
  const holding = v => !!held && held.id === v.id && !!v.relay && v.result.reason === 'relay' && held.step < v.guesses.length;
  /* 点「翻开」时走一棒，返回 true；已经翻完就不管 */
  function flip(all) {
    const v = M.view(app.match, 'guesser');
    if (!holding(v)) return false;
    held.step = all ? v.guesses.length : held.step + 1;
    const i = held.step - 1, off = v.result.drift.includes(i), end = !holding(v);
    drawDone(v);
    app.holdTaps();
    if (end) $('done-title').focus(); // 翻完了念结论
    else {
      const last = $('ledger').querySelector('.leg.now');
      if (last) last.scrollIntoView({ block: 'start' });
      speak(`${NAME[v.relay[2 * i + 1]]}看成${v.guesses[i].word}，${off ? '变了' : '没变'}`);
    }
    app.chime(end ? (v.result.points ? 'win' : 'lose') : off ? 'wrong' : 'pass');
    return true;
  }
  /* upto：只摊开前几棒，后面的先盖着；不给就是全部 */
  function relayLedger(v, r, upto = Infinity) {
    const { drift, reason, late } = v.result, same = v.same || [], who = v.relay.map(k => NAME[k]), words = relayWords(v), out = [], whole = upto === Infinity;
    if (v.target === null) return [say('还没写词就收场了。')];
    out.push(make('p', { className: 'leg' }, `<b>${esc(who[0])}</b>起头写下<strong>${esc(v.target)}</strong>`));
    v.snapshots.forEach((snap, i) => {
      if (i > upto) return;
      const box = make('section', {}, `<h3>${esc(who[2 * i])}给「${esc(words[i])}」配图</h3>`), g = i < upto && v.guesses[i];
      box.append(...snap.map(c => clueRow(c)));
      if (g) box.append(make('p', { className: 'leg' + (drift.includes(i) ? ' off' : '') + (i === upto - 1 ? ' now' : '') }, `<b>${esc(who[2 * i + 1])}</b>看成<strong>${esc(g.word)}</strong><small>${drift.includes(i) ? '变了' : J.letters(g.word) === J.letters(words[i]) ? '✓ 没变' : '✓ 意思一样'}</small>`));
      if (g && whole && (drift.includes(i) || same.includes(i))) { // 字面不同的，由大家定算不算变
        const b = make('button', { type: 'button', className: 'same-btn', textContent: same.includes(i) ? '改回「变了」' : '意思一样，算没变', onclick: () => remark(r, i) });
        b.dataset.leg = i;
        b.setAttribute('aria-label', `「${words[i]}」和「${g.word}」：${b.textContent}`);
        box.append(b);
      }
      out.push(box);
    });
    if (!whole) return out;
    if (reason === 'giveup') out.push(say(`传到${who[v.step]}这里${late ? '没赶上限时' : '停下了'}。`));
    if (drift.length) { const i = drift[0]; out.push(make('p', { className: 'talk', textContent: `聊一聊：${who[2 * i]}想说「${words[i]}」，${who[2 * i + 1]}从哪个图标想到了「${words[i + 1]}」？` })); }
    return out;
  }
  /* 标成意思一样，或取消。结算页和回看弹层都能点，点完留在原处 */
  function remark(r, i) {
    if (!app.mark(r, i)) return;
    if (app.screen === 'stale') { if (sheet.open) sheet.close(); return; }
    const v = M.view(app.match, 'guesser', r), box = sheet.open ? $('sheet-content').querySelector('.ledger') : $('ledger'), top = box.scrollTop, outer = $('sheet-content').scrollTop;
    if (sheet.open) { app.final.relay(); $('sheet-title').textContent = relayName(v, r); } else { $('done-title').textContent = relayTitle(v); $('done').classList.toggle('hit', v.result.points > 0); }
    box.replaceChildren(...ledger(v, r));
    box.scrollTop = top;
    $('sheet-content').scrollTop = outer;
    const b = box.querySelector(`[data-leg="${i}"]`);
    if (b) b.focus({ preventScroll: true });
    speak(M.results(app.match)[r].drift.includes(i) ? '算变了' : '算没变');
  }
  const relayName = (v, r) => `第 ${r + 1} 条：${relayEnd(v.result, v)}`;
  const literal = v => { const w = relayWords(v).map(J.letters); return w.every(x => x === w[0]); }; // 一个字都没变
  const relayEnd = (x, v) => (x.reason !== 'relay' ? '没传完' : !x.drift.length ? (literal(v) ? '原样传到' : '意思没变') : x.points ? '绕一圈又回来了' : `变了 ${x.drift.length} 次`);
  function relayTitle(v) {
    const words = relayWords(v), last = words[words.length - 1];
    return v.result.reason !== 'relay' ? '这条没传完' : !v.result.points ? `「${v.target}」传成了「${last}」` : v.result.drift.length ? `绕了一圈，又回到「${v.target}」` : literal(v) ? `「${v.target}」原样传到了` : `「${v.target}」的意思没变`;
  }

  function drawDone(v) {
    if (holding(v)) {
      const i = held.step;
      $('done-title').textContent = i ? '接着翻，看看传成了什么' : '传完了，一棒一棒翻开';
      $('done').classList.remove('hit');
      $('burst').replaceChildren();
      $('ledger').replaceChildren(...relayLedger(v, M.round(app.match), i), make('button', { type: 'button', id: 'flip-all', textContent: '直接看全部', onclick: () => flip(true) }));
      if (!i) $('ledger').scrollTop = 0;
      $('go').textContent = `翻开：${NAME[v.relay[2 * i + 1]]}看成了什么？`;
      return;
    }
    const { points, reason } = v.result;
    $('done-title').textContent = v.card ? '谜题做好了' : v.relay ? relayTitle(v) : reason === 'pair' ? ['一个都没对上，得 0 分', '对上 1 个，得 1 分', '对上 2 个，得 2 分', '三个全对上，得 3 分'][points] : v.party && reason === 'hit' ? `${NAME[v.guesses[v.result.attempt - 1].word]}猜中了，和${NAME[M.roles(app.match).author]}各得 ${points} 分` : v.party && reason === 'miss' ? '三版都没人猜中，得 0 分' : v.result.late ? '时间到，得 0 分' : reason === 'hit' ? `${ofAi() ? 'AI ' : ''}猜中了，得 ${points} 分` : reason === 'miss' ? '三次都没猜中，得 0 分' : '已放弃，得 0 分';
    $('done').classList.toggle('hit', points > 0 || !!v.card);
    $('burst').replaceChildren(...(points || v.card ? Array.from({ length: 12 }, (_, i) => { const el = make('i'); el.style.setProperty('--a', i * 30 + 'deg'); return el; }) : []));
    $('ledger').replaceChildren(...ledger(v));
    $('ledger').scrollTop = 0;
    drawGo();
  }
  /* 能不能省掉下一题开头的遮屏页：换由按钮上写明谁接手、谁别看 */
  const skipCover = () => record.quick && isTwo(app.match.mode) && !M.over(app.match);
  function drawGo() {
    if (isCard()) { $('go').textContent = '再出一道'; return; }
    if (!skipCover()) { $('go').textContent = app.match.mode === 'relay' ? (M.over(app.match) ? '看全部接力' : `下一条，由${NAME[M.roles(app.match, M.round(app.match) + 1).author]}起头`) : M.over(app.match) ? '看总成绩' : '下一题'; return; }
    const role = M.roles(app.match, M.round(app.match) + 1);
    $('go').replaceChildren(`我是${NAME[role.author]}，${{ duo: '看下一题谜底', free: '写下一题谜底', pair: '先配下一题' }[app.match.mode]}`, make('small', { textContent: `${NAME[role.guesser]}请先别看屏幕` }));
  }

  return { draw: drawDone, hold, flip, drawGo, skipCover, explain, partText, teachText, ledger, notebook, relayWords, relayName, relayEnd };
  } });
})(globalThis);
