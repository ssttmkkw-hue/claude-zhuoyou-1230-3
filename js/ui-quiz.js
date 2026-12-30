/* 认图标的界面：只看图选意思。出题和记录在 quiz.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { svg }, quiz: Q } = T;
  T.ui = Object.assign(T.ui || {}, { quiz: app => {
  const { $, make, say, button, sheet, openSheet, record, keep, chime, drawHome } = app;

  // —— 认图标：只看图选意思。出题和记录在 quiz.js，这里只画 ——
  function quiz() {
    let q = Q.create(record.seen, Math.random);
    const box = make('div', { id: 'quiz-box' });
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

  return quiz;
  } });
})(globalThis);
