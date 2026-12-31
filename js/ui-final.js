/* 总成绩的界面：过关与名次、逐题回看、几个亮点、发给朋友的战绩。重玩和换题在 app.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { ICONS, svg }, judge: J, match: M, calendar: C, saves: S, profile: P, apart: X } = T;
  T.ui = Object.assign(T.ui || {}, { final: app => {
  const { $, esc, make, say, names, openSheet, record, keep, plain, LEVEL, MODE, COUNT, deckName, deckTitle, dayName, streakText, shareText, NAME, solo, anyName } = app;
  const { ledger, relayWords, relayName, relayEnd } = app.result;
  // —— 总成绩 ——
  /* 默契挑战没有过关线，只给一句评语。分档凭感觉定，待真人试玩后再调 */
  const bond = sum => (sum >= 14 ? '心有灵犀' : sum >= 10 ? '很合拍' : sum >= 6 ? '有点默契' : '各有各的想法');
  /* 聚会模式的名次，高分在前 */
  const ranking = () => Object.entries(M.scores(app.match)).sort((x, y) => y[1] - x[1]);
  const winners = () => { const list = ranking(), top = list[0][1], who = list.filter(x => x[1] === top).map(x => NAME[x[0]]); return !top ? '这一局没人得分' : who.length > 1 ? `${who.join('、')}并列第一，${top} 分` : `${who[0]}赢了，${top} 分`; };
  function drawFinal() {
    $('fresh').textContent = app.match.mode === 'relay' ? '再传一局' : '换新题再来';
    if (app.match.mode === 'relay') return drawRelayFinal();
    const party = app.match.mode === 'party';
    const sum = M.total(app.match), line = M.passOf(app.match.level), pass = sum >= line;
    if (app.match.redo.length) return drawRedoFinal();
    const twin = app.match.mode === 'pair', few = app.match.mode === 'few';
    $('final-title').textContent = party ? winners() : twin ? `${bond(sum)}：${sum} / ${M.MAX} 分` : `${pass ? '过关' : '没过关'}：${sum} / ${M.maxOf(app.match.level)} 分`;
    $('again').hidden = M.ownWord(app.match) || twin; // 谜底是现写的，或已经看过对方怎么配，没有重玩的意义
    const key = app.match.mode + '-' + app.match.level;
    if (!party && !app.rerun && !(record.best[key] >= sum)) { record.best[key] = sum; keep(); }
    if (app.daily && record.daily[app.daily] === null) { record.daily[app.daily] = sum; keep(); }
    if (app.weekly && record.weekly[app.weekly] === null) { record.weekly[app.weekly] = sum; keep(); }
    if (!party && app.match.mode !== 'few' && !app.rerun && !record.log.some(x => x.id === app.match.id)) { record.log = P.add(record.log, P.digest(app.match, C.dayOf(new Date()), app.mate)); keep(); }
    $('final-text').textContent = (app.daily ? `${dayName(app.daily)}的每日挑战。${streakText(app.daily)}` : app.weekly ? `每周主题「${deckName(app.match.deck)}」。` : '') + (party ? '猜中的人和出题的人都得分。点一题可看线索。' : twin ? '每个一样的图标得 1 分。点一题可看两人的配图。' : (pass ? `过关线是 ${line} 分。` : `离过关还差 ${line - sum} 分。`) + '点一题可看依据。');
    const [recap, ...more] = recapBox();
    const mine = record.log.filter(x => x.id === app.match.id); // 重玩的不记档案，也就没有可练的
    $('board').replaceChildren(recap, ...M.results(app.match).map((x, r) => {
      const v = M.view(app.match, 'guesser', r), role = M.roles(app.match, r), name = k => (solo() ? (role[k] === 'ai' ? 'AI ' : '你') : NAME[role[k]]);
      const end = x.late ? '超时' : party && x.reason === 'hit' ? `${NAME[v.guesses[x.attempt - 1].word]}猜中` : party && x.reason === 'miss' ? '没人猜中' : x.reason === 'hit' ? `第 ${x.attempt} 次猜中` : x.reason === 'miss' ? '三次没中' : x.reason === 'pair' ? `一样的 ${x.points} 个` : '放弃';
      return make('button', { type: 'button', onclick: () => {
        const box = make('div', { className: 'ledger' });
        box.append(...ledger(v, r));
        openSheet(`第 ${r + 1} 题：得 ${x.points} 分`, [box], [['关闭', null, true]]);
      } }, `<b>${r + 1}</b><span>${v.target === null ? '（没写）' : esc(v.target)}</span><small>${esc((twin || few ? '' : `${name('author')}出题，`) + end)}</small><i>${x.points} 分</i>`);
    }), ...more, ...app.drill.door(mine, solo()), make('p', { className: 'seed', textContent: twin ? (app.mate ? `和${app.mate} · ` : '') + `本局种子 ${app.match.seed}` : (few ? '最少图标' : `${LEVEL[app.match.level][0]}难度`) + (app.match.deck === 'all' ? '' : ` · ${deckTitle(app.match.deck)}`) + (app.mate ? ` · 和${app.mate}` : '') + (M.ownWord(app.match) ? '' : ` · 本局种子 ${app.match.seed}`) }));
    $('board').scrollTop = 0;
  }
  /* 再配一次的结果：不记成绩，只看靠近了没有 */
  const moved = x => (x.now === null ? '放弃' : x.now > x.before ? '靠近了' : x.now < x.before ? '更远了' : '没有变');
  const redoTitle = () => { const list = X.closer(app.match), n = list.filter(x => x.now > x.before).length; return n ? `${list.length} 个词，靠近了 ${n} 个` : '还是各想各的'; };
  function drawRedoFinal() {
    $('final-title').textContent = redoTitle();
    const log = P.settle(record.log, X.closer(app.match), app.mate), kept = P.apart(P.withMate(log, app.mate)).some(x => x.later !== null && app.match.redo.some(y => y.word === x.word));
    if (log !== record.log) { record.log = log; keep(); }
    $('final-text').textContent = `再配一次不计成绩${kept ? '，靠近没有记在「个人档案」里' : ''}。点一个词可看两人这次的配图。`;
    $('again').hidden = true;
    $('board').replaceChildren(...X.closer(app.match).map((x, r) => {
      const v = M.view(app.match, 'guesser', r);
      return make('button', { type: 'button', className: 'chain', onclick: () => {
        const box = make('div', { className: 'ledger' });
        box.append(...ledger(v, r));
        openSheet(`「${x.word}」：${moved(x)}`, [box], [['关闭', null, true]]);
      } }, `<b>${r + 1}</b><span>${x.word}</span><small>上次对上 ${x.before} 个${x.now === null ? '' : `，这次 ${x.now} 个`}，${moved(x)}</small>`);
    }), ...redoDoor());
    $('board').scrollTop = 0;
  }
  /* 默契挑战里有想得不一样的词，就给一个再配一次的按钮 */
  function redoDoor() {
    const redo = X.again(app.match);
    if (!redo.length) return [];
    const b = make('button', { type: 'button', id: 'rematch', className: 'drill-go', textContent: `聊过了，把这 ${redo.length} 个词再配一次`, onclick: () => app.rematch(redo, app.mate) });
    b.setAttribute('aria-label', `再配一次：${redo.map(x => x.word).join('、')}`);
    return [b];
  }
  function drawRelayFinal() {
    const list = M.results(app.match).map((x, r) => ({ x, r, v: M.view(app.match, 'guesser', r) })).filter(o => o.x), intact = M.total(app.match), turns = list.reduce((n, o) => n + o.x.drift.length, 0);
    $('final-title').textContent = !turns ? intact ? '一个词都没走样' : '这一局没有传完的' : intact === list.length ? '绕来绕去，都回来了' : '看看这些词变成了什么';
    $('final-text').textContent = '点一条，看它是在谁手里变的。';
    $('again').hidden = true;
    const wild = X.wildest(app.match), of = wild && M.view(app.match, 'guesser', wild.round).relay;
    const box = make('div', { id: 'recap' });
    box.append(facts([[`${intact}/${list.length}`, '条传回原词'], [`${turns} 次`, '中途变样']]));
    $('board').replaceChildren(box, ...list.map(({ x, r, v }) => make('button', { type: 'button', className: 'chain', onclick: () => {
      const all = make('div', { className: 'ledger' });
      all.append(...ledger(M.view(app.match, 'guesser', r), r));
      openSheet(relayName(M.view(app.match, 'guesser', r), r), [all], [['关闭', null, true]]);
    } }, `<b>${r + 1}</b><span>${v.target === null ? '（没写）' : relayWords(v).map(esc).join(' → ')}</span><small>${esc(NAME[v.relay[0]])}起头，${relayEnd(x, v)}</small>`)), ...(wild ? [make('div', { id: 'oops', textContent: `传得最离谱的一条：第 ${wild.round + 1} 条，「${wild.target}」变了 ${wild.n} 次，成了「${wild.last}」。${wild.n > 1 ? '头一次' : ''}变样时，${NAME[of[2 * wild.at]]}想说「${wild.from}」，${NAME[of[2 * wild.at + 1]]}看成「${wild.to}」，问问是哪个图标惹的。` })] : []));
    $('board').scrollTop = 0;
  }
  /* 几个一眼能看懂的数 */
  const facts = list => { const ul = make('ul', { className: 'facts' }); ul.append(...list.filter(Boolean).map(([n, t]) => make('li', {}, `<b>${n}</b>${t}`))); return ul; };
  const accord = () => [Math.round(100 * M.total(app.match) / M.maxOf(app.match.level)) + '%', '默契度'];
  function recapBox() {
    if (app.match.mode === 'pair') {
      const { best } = M.recap(app.match), box = make('div', { id: 'recap' }), all = M.results(app.match).filter(x => x.points === 3).length;
      box.append(facts([accord(), [`${all} 题`, '三个全对上']]), say(best ? `最合拍的一题：「${best.target}」，都选了${best.icons.map(id => `「${ICONS[id].name}」`).join('')}。` : '这一局一个都没对上。点开每题，聊聊各自是怎么想的。'));
      return [box, ...apartBox(), ...redoDoor()];
    }
    if (app.match.mode === 'few') {
      const tale = M.story(app.match), missed = app.match.games.reduce((n, g) => n + g.guesses.filter(x => x.word === J.NOBODY).length, 0);
      return [recapOf([facts([accord(), [`${tale.first}/${tale.size}`, '一次就中'], [`${missed} 次`, 'AI 没把握']]), say('点开每题，看还有哪些两图标的说法。')]), ...oopsBox(tale)];
    }
    const { points, best } = M.recap(app.match), tale = M.story(app.match), who = k => (solo() ? (k === 'ai' ? 'AI ' : '你') : NAME[k]);
    const before = app.rerun || app.match.mode === 'party' ? null : P.summary(record.log.filter(x => x.id !== app.match.id))[solo() ? 'solo' : 'two'].top[0];
    const out = [facts([app.match.mode === 'party' ? null : accord(), [`${tale.first}/${tale.size}`, '一次就中'], best && [`${best.icons} 个`, before && best.icons < before.icons ? '最少图标，新纪录' : '最少图标']]), make('div', { textContent: app.match.mode === 'party' ? ranking().map(([k, n]) => `${NAME[k]} ${n} 分`).join('，') + '。' : Object.keys(points).map(k => `${who(k)}出题共得 ${points[k]} 分`).join('，') + '。' })];
    if (best) {
      const row = make('div', { className: 'icons' }, best.snapshot.map(c => `<b>${c.no}</b>` + [...(c.rel ? [c.rel] : []), c.cls, ...c.attrs].map(svg).join('')).join(''));
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', best.snapshot.map(c => `第 ${c.no} 组：${names(c)}`).join('；'));
      out.push(make('div', { textContent: `最精炼的线索：第 ${best.round + 1} 题，${best.icons} 个图标说出「${best.target}」。${best.rivals ? `当时还有 ${best.rivals} 个词同样说得通，${solo() ? '运气不错' : '很有默契'}。` : ''}` }), row);
    }
    return [recapOf(out), ...oopsBox(tale)];
  }
  const recapOf = out => { const box = make('div', { id: 'recap' }); box.append(...out); return box; };
  /* 默契挑战：想得最不一样的一题，留个话头，也放在六题下面 */
  function apartBox() {
    const x = X.farthest(app.match);
    if (!x) return [];
    const list = ids => ids.map(id => `「${ICONS[id].name}」`).join(''), side = i => (x.odd[i].length ? `${NAME[M.SEATS[i]]}选了${list(x.odd[i])}` : `${NAME[M.SEATS[i]]}没有另选`);
    return [make('div', { id: 'oops', textContent: `想得最不一样的一题：第 ${x.round + 1} 题「${x.target}」，除了一样的，${side(0)}，${side(1)}。${x.clash ? `${list([x.clash[0]])}和${list([x.clash[1]])}正好相反，` : ''}问问对方是怎么想的。`.replace(x.points ? '' : '除了一样的，', '') })];
  }
  /* 放在六题下面，小屏先看全六题 */
  function oopsBox({ oops }) {
    if (!oops) return [];
    const { round, target, word, why, clear } = oops;
    return [make('div', { id: 'oops', textContent: `最有趣的误会：第 ${round + 1} 题，「${target}」被猜成「${word}」${why ? `，多半是第 ${why.no} 组「${anyName(why.id)}」惹的` : M.ownWord(app.match) ? '' : clear ? `。其实第 ${clear.no} 组「${anyName(clear.id)}」更像在说「${target}」，当时看漏了` : '。当时线索两边都说得通，也不奇怪'}。` })];
  }
  /* 战绩只有分数和口令，不含谜底 */
  $('share').onclick = () => {
    if (app.match.mode === 'relay') return shareText(['图标翻译社 · 接力翻译', ...M.results(app.match).map((x, r) => x && relayWords(M.view(app.match, 'guesser', r))).filter(w => w && w[0] !== null).map(w => w.join(' → '))], '你也来传一条：', location.origin + location.pathname, '这里有你们写过的词，不想发的可以先删掉。', true);
    if (app.match.redo.length) return shareText(['图标翻译社 · 默契挑战', `想得不一样的词再配一次：${redoTitle()}`], '你们俩也来试试：', location.origin + location.pathname, '不含题目里的词。');
    const sum = M.total(app.match), twin = app.match.mode === 'pair', party = app.match.mode === 'party', own = M.ownWord(app.match), page = location.origin + location.pathname;
    shareText([`图标翻译社 · ${app.daily ? `${dayName(app.daily)}每日挑战` : app.weekly ? '每周主题' : MODE[app.match.mode]}${plain(app.match.mode) ? '' : ` · ${LEVEL[app.match.level][0]}`}${app.match.deck === 'all' ? '' : ` · ${deckTitle(app.match.deck)}`}`,
      party ? `${winners()}（${ranking().map(([k, n]) => `${NAME[k]} ${n}`).join('，')}）` : `${sum}/${M.maxOf(app.match.level)} 分，${twin ? bond(sum) : sum >= M.passOf(app.match.level) ? '过关' : '没过关'}（${M.results(app.match).map(x => x.points).join(' ')}）`], own ? '你也来出题：' : twin ? '同样六个词，你们俩能对上几个：' : `同样${COUNT[M.sizeOf(app.match.level)]}题，换你来：`, own ? page : `${page}?six=${S.code(app.match)}`,
      twin ? '不含题目里的词。朋友两人打开链接，会给同样的六个词配图。' : own ? '不含谜底。谜底是你们自己写的，朋友打开链接后要另写。' : '不含谜底。朋友打开链接会玩到同样的题。');
  };

  return { draw: drawFinal, relay: drawRelayFinal };
  } });
})(globalThis);
