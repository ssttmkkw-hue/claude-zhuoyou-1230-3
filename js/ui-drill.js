/* 误会练习的界面：档案和总成绩页都能进。出题和对错在 drill.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { ICONS, svg }, drill: D } = T;
  T.ui = Object.assign(T.ui || {}, { drill: app => {
  const { $, make, say, button, sheet, openSheet, record, keep, chime } = app;
  const plus = n => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
  const how = (q, id) => (q.kind === 'attr' ? `「${ICONS[id].name}」` : `加一组「${ICONS[id].name}」`);

  /* 一组战绩里能练的误会。ai 为真时是和 AI 的，教过的不用练 */
  const cases = (log, ai) => D.collect(log, c => ai && app.learnt(c));
  /* back 是练完回到哪里，没有就只是关掉 */
  function drill(list, ai, back) {
    const taught = ai ? record.taught : {}, fresh = () => D.create(list, record.drilled, taught, Math.random);
    let s = fresh();
    if (!s.list.length) return app.toast('这几处误会暂时出不成题');
    const box = make('div', { id: 'drill' }), quit = () => { sheet.close(); if (back) back(); };
    const act = (next, e) => {
      if (!D.picked(next)) app.holdTaps(); // 换到下一题时防止双击误选；看完说明接着点「下一题」不用等
      s = next;
      draw();
      if (!e.detail) ($('sheet-actions').querySelector('.primary') || box.querySelector('.dkeys button')).focus();
    };
    function verdict(q, id) {
      const x = q.options.find(o => o.id === id), tail = `「${q.target}」${plus(x.mine)}，「${q.wrong}」${plus(x.other)}`;
      if (x.kind === 'right') return `分开了。${how(q, id)}：${tail}。`;
      const why = { both: '两个词都说得通，还是分不开', worse: `反而更像「${q.wrong}」`, none: '词库里两个词都对不上它，帮不上忙' }[x.kind];
      return `${how(q, id)}${why}：${tail}。${how(q, q.right)}才分得开。`;
    }
    const asked = q => `上次用「${ICONS[q.id].name}」说「${q.target}」${q.cls && q.cls !== q.id ? `的相关${ICONS[q.cls].name}` : ''}，被猜成「${q.wrong}」。`;
    function result() {
      const bad = D.missed(s), n = s.list.length;
      $('sheet-title').textContent = bad.length ? `分开 ${n - bad.length} 处，共 ${n} 处` : `${n} 处误会都分开了`;
      box.replaceChildren(say(bad.length ? '这几处下次先练：' : '下次出题就这么换着说。'), ...bad.map(q => {
        const row = make('div', { className: 'qmiss' }, `<figure class="qcard">${svg(q.right)}</figure>`);
        row.append(say(`${asked(q)}可以${q.kind === 'attr' ? '用' : ''}${how(q, q.right)}。`));
        return row;
      }));
      $('sheet-content').scrollTop = 0;
      $('sheet-actions').replaceChildren(button(back ? '回档案' : '关闭', quit, !bad.length), ...(bad.length ? [button('再练一次', e => act(fresh(), e), true)] : []));
    }
    function draw() {
      if (D.over(s)) return result();
      const q = D.now(s), got = D.picked(s);
      $('sheet-title').textContent = `第 ${s.at + 1}/${s.list.length} 题：怎么说「${q.target}」？`;
      const top = make('div', { className: 'dtop' }, `<figure class="qcard">${svg(q.id)}</figure>`);
      top.append(say(`${asked(q)}${q.kind === 'attr' ? '换哪个图标形容它' : '再加哪一样相关事物'}，才分得开？`));
      const keys = make('div', { className: 'qkeys dkeys' });
      keys.append(...q.options.map(({ id }) => {
        const b = make('button', { type: 'button', onclick: e => {
          if (got) return;
          record.drilled = D.note(record.drilled, q, id);
          keep();
          act(D.pick(s, id), e);
          chime(id === q.right ? 'pass' : 'wrong');
        } }, `${svg(id)}<span>${ICONS[id].name}${got && id === q.right ? ' ✓' : got === id ? ' ✕' : ''}</span>`);
        b.dataset.name = id;
        b.setAttribute('aria-disabled', !!got);
        if (got) b.classList.add(id === q.right ? 'right' : got === id ? 'bad' : 'off');
        return b;
      }));
      const tell = say(got ? verdict(q, got) : ai ? '对错按 AI 的算法判。' : '对错按词库判，搭档的想法可能不同。');
      tell.id = 'drill-say';
      tell.setAttribute('role', 'status');
      box.replaceChildren(top, keys, tell);
      $('sheet-actions').replaceChildren(button('不练了', quit), ...(got ? [button(s.at + 1 < s.list.length ? '下一题' : '看结果', e => act(D.next(s), e), true)] : []));
    }
    openSheet('误会练习', [box], []);
    draw();
    $('sheet-title').focus();
  }
  /* 入口按钮，没有可练的就是空 */
  function door(log, ai, back) {
    const list = cases(log, ai), left = list.filter(c => !D.isDone(record.drilled, c)).length;
    if (!list.length) return [];
    const b = button(left ? `练一练：换个图标再说一次（${left} 处）` : '都练会了，再练一遍', () => drill(list, ai, back));
    b.classList.add('drill-go');
    return [b];
  }
  return { door };
  } });
})(globalThis);
