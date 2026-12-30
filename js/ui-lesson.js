/* 新手教学的界面：三课，先猜，再出题，最后学关系。练习的规则在 lesson.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { icons: { ICONS, svg }, lesson: L } = T;
  T.ui = Object.assign(T.ui || {}, { lesson: app => {
  const { $, make, say, button, sheet, openSheet, record, keep, chime, clueRow } = app;

  // —— 新手教学：三课。先猜，再出题，最后学关系 ——
  const DEMO = [{ no: 1, cls: 'animal', attrs: ['bw'] }, { no: 2, cls: 'plant', attrs: ['slim'] }], NOT = { no: 2, rel: 'not', cls: 'animal', attrs: ['stripe'] };
  const pick = fn => ['斑马', '熊猫', '老虎'].map(w => [w, () => fn(w)]);
  function demo(step, note) {
    if (step === 1) openSheet('新手教学 1/3：猜一猜', [clueRow(DEMO[0]), say('搭档只能用图标告诉你答案。第 1 组说的是谜底本身：动物，黑白。你觉得是哪个？')],
      pick(w => demo(2, w === '老虎' ? '老虎不是黑白的。熊猫和斑马才说得通，可到底是哪个？' : `「${w}」说得通，可${w === '熊猫' ? '斑马' : '熊猫'}也黑白相间，还分不清。`)));
    else if (step === 2) openSheet('新手教学 1/3：猜一猜', [say(note), ...DEMO.map(clueRow), say('搭档补了第 2 组，说的是相关事物：细长的植物。现在是哪个？')],
      pick(w => (w === '熊猫' ? demo(3) : demo(2, `不是「${w}」。想想谁离不开细长的植物？`))));
    else openSheet('对，是熊猫', [...DEMO.map(clueRow), say('细长的植物是竹子。「细长」只形容同组的植物，不是说熊猫细长。'), say('下一课换你出题：先说它是什么、什么样，猜错了再补相关事物。')], [['先学到这', null], ['下一课', practice, true]]);
  }
  function relLesson(note) {
    openSheet('新手教学 3/3：写关系', [say(note || '相关事物还能写上关系，少走弯路。还是黑白的动物，这次第 2 组前面多了「不是」：'), clueRow(DEMO[0]), clueRow(NOT), say('黑白的动物，不带条纹。是哪个？')],
      pick(w => (w === '熊猫' ? learned() : relLesson(w === '斑马' ? '斑马有条纹，「不是」正好排除了它。再看看：' : '老虎不是黑白的，也有条纹。再看看：'))));
  }
  function learned() {
    record.learned = true;
    keep();
    openSheet('学会了！', [make('ul', {}, ['第 1 组说谜底本身，第 2、3 组说相关事物。', '猜错不要紧，改一处线索再来，最多三次。', '关系可写可不写。有七种，例如「需要」「常在」「不是」。'].map(x => `<li>${x}</li>`).join('')), say('先玩一局极简：四题，每版最多三个图标。')], [['回首页', () => { app.goneHome(); }],
      ['开始极简局', () => { app.playMini(); }, true]]);
  }
  // —— 练习出题：亲手放图标，看 AI 猜。规则在 lesson.js，这里只画 ——
  function practice() {
    let s = L.create();
    const box = make('div', { id: 'lesson' }), line = make('p', { id: 'lesson-say' }), body = make('div');
    line.setAttribute('role', 'status');
    box.append(line, body);
    const row = g => {
      const r = s.groups[g], live = !L.over(s) && L.group(s) === g, el = make('div', { className: 'lrow' + (live ? ' live' : '') }, `<b>${g + 1}<small>${g ? '相关' : '谜底'}</small></b>` +
        r.slice(0, 3).map((id, i) => (id ? `<figure>${svg(id)}<figcaption>${ICONS[id].name}</figcaption></figure>` : `<figure class="empty">${i ? '属性' : '物类'}</figure>`)).join(''));
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', `第 ${g + 1} 组：${r.filter(Boolean).map(id => ICONS[id].name).join('，') || '还空着'}`);
      return el;
    };
    const act = (next, e) => {
      s = next;
      draw();
      if (e.detail) return; // 键盘操作时，换掉的按钮要接住焦点
      ($('sheet-actions').querySelector('.primary:not([aria-disabled="true"])') || body.querySelector('button') || $('sheet-title')).focus();
    };
    function draw() {
      const x = L.step(s), done = L.over(s);
      line.textContent = s.say;
      const words = make('ul', { className: 'lwords' }, L.WORDS.map(w => `<li class="${s.guesses.includes(w) && w !== L.TARGET ? 'out' : w === L.TARGET ? 'aim' : ''}">${w}</li>`).join(''));
      words.setAttribute('aria-label', '六个候选词');
      const keys = make('div', { className: 'lkeys' });
      if (x) keys.append(...x.show.map(id => { const b = make('button', { type: 'button', onclick: e => act(L.tap(s, id), e) }, `${svg(id)}<span>${ICONS[id].name}</span>`); b.dataset.pick = id; return b; }));
      body.replaceChildren(words, row(0), ...(s.guesses.length ? [row(1)] : []), keys);
      const ask = button('让 AI 猜', e => { if (!L.ready(s)) return; act(L.guess(s), e); chime(L.over(s) ? 'win' : 'wrong'); }, true);
      ask.setAttribute('aria-disabled', !L.ready(s));
      $('sheet-actions').replaceChildren(...(done ? [button('再练一次', e => act(L.create(), e)), button('最后一课', () => relLesson(), true)] : [button('不练了', () => sheet.close()), ask]));
    }
    openSheet('新手教学 2/3：你来出题', [box], []);
    draw();
  }

  return () => demo(1);
  } });
})(globalThis);
