/* 个人档案的界面：战绩表、精炼线索、默契词典，按搭档分开看。统计在 profile.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { ICONS, svg }, profile: P } = T;
  T.ui = Object.assign(T.ui || {}, { profile: app => {
  const { $, esc, make, say, clueRow, openSheet, toast, record, keep, dayName } = app;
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

  return () => profile();
  } });
})(globalThis);
