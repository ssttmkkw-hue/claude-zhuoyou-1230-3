/* 写谜底和判定的界面：自由出题、聚会、接力、谜题卡片共用。正在写的词只在这里。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { ideas: I, judge: J, match: M } = T;
  T.ui = Object.assign(T.ui || {}, { write: app => {
  const { $, make, toast, speak, record, keep, ticket, DRAWN } = app;
  let pen = null; // 正在写的谜底，切到后台再回来还在；不放进存档
  const packOf = topic => record.packs.find(p => I.own(p.name) === topic);
  const drawTopics = () => $('topics').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.topic === pen.topic));
  /* 自带的范围在前，自己的词包在后 */
  function fillTopics() {
    $('topics').replaceChildren(...[...I.TOPICS.map(t => t.name), I.ANY, ...record.packs.map(p => I.own(p.name))].map(topic => {
      const b = make('button', { type: 'button', textContent: I.label(topic), className: I.isOwn(topic) ? 'mine' : '', onclick: () => { pen.topic = topic; drawTopics(); } });
      b.dataset.topic = topic;
      if (I.isOwn(topic)) b.setAttribute('aria-label', `我的词：${I.label(topic)}`);
      return b;
    }));
    drawTopics();
  }
  function drawWrite() {
    const v = M.view(app.match, 'author');
    if (!pen) pen = v.relay && !v.target ? idea(I.ANY) : { word: v.target || '', topic: v.topic }; // 接力先给一个词，不想要再换
    $('write-title').textContent = v.relay ? '给大家起个头，先别让人看到' : '写一个谜底，别让对方看到';
    $('write-note').textContent = v.relay ? '用这个词，换一个，或者自己写。选了范围，换词就从里面抽。' : '范围和字数会告诉对方。';
    $('idea').textContent = v.relay ? '换一个词' : '想不出来，给我一个';
    $('written').textContent = v.relay ? '就传这个词' : '用这个词出题';
    $('pen').value = pen.word;
    if (I.isOwn(pen.topic) && !packOf(pen.topic)) pen.topic = I.ANY; // 词包已经删了
    fillTopics();
  }
  $('pen').oninput = () => { pen.word = $('pen').value; };
  const idea = (topic, now = '') => I.pick(topic, [...app.match.games.map((_, r) => M.view(app.match, 'author', r).target), now], Math.random, (packOf(topic) || {}).words, record.drawn);
  $('idea').onclick = () => {
    const x = idea(pen.topic, pen.word);
    if (app.match.mode === 'relay') x.topic = pen.topic; // 范围只管抽词，抽完不用跟着变
    pen.word = $('pen').value = x.word;
    pen.topic = x.topic;
    drawTopics();
    speak(`${x.word}，${I.label(x.topic)}`);
  };
  $('written').onclick = () => {
    const error = J.wordError(pen.word), v = M.view(app.match, 'author');
    if (error) return toast(error);
    const { word, topic } = pen;
    if (v.target && J.letters(v.target) === J.letters(word) && v.topic === topic) return app.show('edit'); // 没改，草稿照留
    record.drawn = [...record.drawn.filter(w => w !== word), word].slice(-DRAWN);
    keep();
    ticket('author')({ type: 'write', word, topic });
  };
  $('rewrite').onclick = () => { pen = null; app.show('write'); };
  /* 输入法选字时的回车不算提交 */
  const onEnter = (id, button) => $(id).addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $(button).click(); } });
  onEnter('pen', 'written');
  onEnter('answer', 'confirm');
  function drawJudge(v) {
    $('judge-title').textContent = `对方的答案：${v.guesses[v.guesses.length - 1].word}`;
    $('judge-target').textContent = `谜底：${M.view(app.match, 'author').target}`;
    $('judge-no').textContent = v.left ? '不对，去改线索' : '不对，本题结束';
  }
  const verdict = ok => () => ticket('author')({ type: 'judge', ok });
  $('judge-yes').onclick = verdict(true);
  $('judge-no').onclick = verdict(false);

  return { draw: drawWrite, judge: drawJudge, forget: () => { pen = null; } };
  } });
})(globalThis);
