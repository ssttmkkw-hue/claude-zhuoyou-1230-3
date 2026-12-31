/* 个人档案的界面：战绩表、精炼线索、默契词典，按搭档分开看；每日和每周的成绩按月看。统计在 profile.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { ICONS, svg }, match: M, calendar: C, profile: P } = T;
  T.ui = Object.assign(T.ui || {}, { profile: app => {
  const { $, esc, make, say, clueRow, sheet, openSheet, toast, record, keep, dayName } = app;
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
  /* 想得最不一样的词：上一局聊过没有都行，下次见面有话说。甲乙每局可能换人坐，所以不写谁选了哪个 */
  const APART = 5;
  function apart(log) {
    const rows = P.apart(log), shown = rows.slice(0, APART), redo = P.again(shown), rest = shown.filter(x => !(x.later > x.before)).length, people = [...new Set(log.filter(x => x.mode === 'pair').map(x => x.mate))];
    if (!rows.length) return [];
    const list = make('ul', { className: 'apart' }), side = ids => (ids.length ? ids.map(id => `<span>${svg(id)}${ICONS[id].name}</span>`).join('') : '<em>没有另选</em>');
    list.append(...shown.map(({ word, a, b, clash, before, later }) => make('li', {}, `<b>${esc(word)}</b>${clash ? '<small>正好相反</small>' : ''}<div>${side(a)}<i aria-hidden="true">↔</i><span class="read">对面是</span>${side(b)}</div>${later === null ? '' : `<p class="later">${later > before ? '✓ ' : ''}当时对上 ${before} 个，再配对上 ${later} 个，${later > before ? '靠近了' : later < before ? '更远了' : '没有变'}</p>`}`)));
    const go = make('button', { type: 'button', id: 'rematch', className: 'drill-go', textContent: rest > redo.length ? `再配一次：${redo.map(x => `「${x.word}」`).join('')}` : redo.length > 1 ? `把这 ${redo.length} 个词再配一次` : `再配一次「${(redo[0] || {}).word}」`, onclick: () => { sheet.close(); app.rematch(redo, people[0]); } });
    // 几个搭档混在一起时，不知道这次和谁配
    const door = !redo.length ? [] : people.length > 1 ? [make('p', { className: 'fine', textContent: '想再配一次，先在最上面选好和谁玩。' })] : [go];
    return [make('h3', { textContent: '想得最不一样的词' }), say(`默契挑战里各选各的，下次见面可以问问为什么${rows.length > APART ? `。列出最近 ${APART} 个` : ''}。`), list, ...door];
  }
  /* 容易误会的图标：说哪个词时用了它，被看成了什么，再给一个分得开的说法 */
  const TRAPS = 5, CASES = 2;
  function traps(log, title, ai, back) {
    const rows = P.traps(log, c => ai && app.learnt(c));
    if (!rows.length) return [];
    const list = make('ul', { className: 'traps' });
    list.append(...rows.slice(0, TRAPS).map(({ id, n, cases }) => make('li', {}, `${svg(id)}<div><b>${ICONS[id].name}</b><small>${n} 次</small>${cases.slice(0, CASES).map(c => `<p>说「${c.target}」${c.cls && c.cls !== id ? `的相关${ICONS[c.cls].name}` : ''}时用它，被猜成「${c.wrong}」。${app.result.partText(c.target, c.wrong)}</p>`).join('')}</div>`)));
    return [make('h3', { textContent: title }), say(`猜错时，这些图标按词库更像另一个词${rows.length > TRAPS ? `，列出次数最多的 ${TRAPS} 个` : ''}。${ai ? '教过 AI 的不再列。' : ''}`), list, ...app.drill.door(log, ai, back)];
  }
  /* 每日挑战和每周主题：一个月一页，日历下面列这个月的每周主题 */
  const played = () => Object.keys(record.daily).length + Object.keys(record.weekly).length > 0;
  const mark = n => (n === null ? '没玩完' : `${n} 分，${n >= M.PASS ? '过关' : '没过关'}`);
  function history() {
    const today = C.dayOf(new Date()), list = P.months(record.daily, record.weekly, today), day = P.tally(record.daily), week = P.tally(record.weekly);
    let at = list.length - 1;
    const old = make('button', { type: 'button', textContent: '‹', onclick: () => turn(-1) }), next = make('button', { type: 'button', textContent: '›', onclick: () => turn(1) });
    old.setAttribute('aria-label', '上个月');
    next.setAttribute('aria-label', '下个月');
    const name = make('strong'), nav = make('div', { className: 'month' }), page = make('div', { id: 'month' });
    name.setAttribute('role', 'status');
    nav.append(old, name, next);
    function turn(step) {
      const from = document.activeElement;
      at += step;
      old.disabled = !at;
      next.disabled = at === list.length - 1;
      if (from && from.disabled) (from === old ? next : old).focus(); // 翻到头时按钮停用，焦点别丢
      const { cells, weeks } = P.calendar(list[at], record.daily, record.weekly);
      name.textContent = `${+list[at].slice(0, 4)} 年 ${+list[at].slice(5)} 月`;
      const cell = x => {
        if (!x) return '<td></td>';
        const kind = x.score === undefined ? '' : x.score === null ? 'open' : x.score >= M.PASS ? 'pass' : 'fail';
        return `<td class="${kind}${x.day === today ? ' today' : ''}"${x.day === today ? ' aria-current="date"' : ''}><small>${+x.day.slice(8)}</small>${kind ? `<b aria-hidden="true">${x.score === null ? '–' : x.score}</b><span class="read">${mark(x.score)}</span>` : ''}</td>`;
      };
      page.replaceChildren(make('table', { className: 'cal' }, `<caption class="read">每日挑战</caption><thead><tr>${[...'一二三四五六日'].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: 6 }, (_, r) => `<tr>${cells.slice(r * 7, r * 7 + 7).map(cell).join('')}</tr>`).join('')}</tbody>`),
        make('p', { className: 'fine', textContent: `格子里是当天每日挑战的得分。实线框是过关，虚线框是没过关，「–」是没玩完。` }),
        make('h3', { textContent: '每周主题' }), ...(weeks.length ? [make('ul', { className: 'weeks' }, weeks.map(x => `<li><b>${C.weekly(x.day).theme.name}</b><small>${dayName(x.day)}那一周</small><span>${mark(x.score)}</span></li>`).join(''))] : [say('这个月没有玩过。')]));
    }
    turn(0);
    openSheet('每日和每周的成绩', [say([day ? `每日挑战完成 ${day.done} 天，过关 ${day.pass} 天，平均 ${avg(day.mean)} 分，最长连续 ${P.longest(record.daily)} 天。` : '每日挑战还没有玩完过。', week ? `每周主题完成 ${week.done} 周，平均 ${avg(week.mean)} 分。` : ''].join('')), nav, page], [['看战绩档案', () => profile()], ['关闭', null, true]]);
    sheet.classList.add('high'); // 靠上放，翻月时按钮不会跳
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
    if (pair.games) out.push(make('h3', { textContent: `默契挑战 · ${pair.games} 局` }), say(`平均每题对上 ${avg(pair.each)} 个图标，最好一局 ${pair.best} 分。`), ...apart(some));
    out.push(...bestClues(two.top, '两人最精炼的线索'));
    out.push(...lexicon(some), ...traps(some.filter(x => x.mode === 'duo'), '你们之间容易误会的图标', false, () => profile(who)));
    if (ai.games) out.push(make('h3', { textContent: `和 AI · ${ai.games} 局` }), statTable([['你', ai.mine], ['AI', ai.theirs]]), ...bestClues(ai.top, '你给 AI 最精炼的线索'), ...traps(some.filter(x => x.mode === 'solo'), 'AI 容易误会的图标', true, () => profile(who)));
    const box = make('div', { id: 'profile', className: 'ledger' });
    box.append(...(out.length ? out : [say('打完一局就会记在这里：猜中率、一次就中的比例、平均用几个图标，还有最精炼的线索。')]));
    if (out.length) box.append(make('p', { className: 'fine', textContent: `最近 ${P.KEEP} 局，只保存在当前浏览器里。两人局先在「双人合作」里选好「和谁玩」，就会按人分开。没打完的、重玩的和聚会模式不记。平均图标只算猜中的那一版。` }));
    if (played()) { // 清空战绩后也还在
      const day = P.tally(record.daily), run = C.streak(record.daily, C.dayOf(new Date()));
      box.prepend(make('button', { type: 'button', id: 'history', onclick: history }, `<strong>每日和每周的成绩</strong><small>${day ? `每日挑战完成 ${day.done} 天${run > 1 ? `，正连续 ${run} 天` : ''}` : '按月查看'}</small>`));
    }
    openSheet('战绩档案', [box], [...(out.length ? [['清空', () => openSheet('清空档案？', [say('所有战绩和精炼线索都会删掉，不能恢复。最好成绩、每日挑战和 AI 笔记不受影响。')], [['取消', () => profile(), true], ['清空', () => { record.log = []; record.drilled = []; keep(); toast('档案已清空'); }]])]] : []), ['关闭', null, true]]);
  }

  return () => profile();
  } });
})(globalThis);
