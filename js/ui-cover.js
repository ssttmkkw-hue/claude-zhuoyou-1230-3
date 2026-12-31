/* 交接页的界面：换谁接手、AI 猜错后怎么改。只画，不改局面；遮屏和换屏在 app.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { judge: J, ai: A, match: M } = T;
  T.ui = Object.assign(T.ui || {}, { cover: app => {
  const { $, make, solo, NAME, result } = app;
  function drawCover(v) {
    const wrong = v.guesses[v.guesses.length - 1], role = M.roles(app.match);
    if (solo()) {
      // 仍是出题者本人在看，不用交接；谜底由出题者副本取
      $('cover-title').textContent = wrong.word === J.NOBODY ? 'AI 分不清，没有猜' : `AI 猜「${wrong.word}」，不对`;
      $('cover-text').textContent = `还能再猜 ${v.left} 次。看看它是怎么算的，再${v.few ? '换图标' : '改线索'}。`;
      const { target } = M.view(app.match, 'author'), lost = A.missed(target, v.snapshots.slice(-1), app.match.taught);
      $('cover-why').replaceChildren(...(lost.length ? [make('p', { textContent: `AI 不知道${lost.map(x => result.teachText(target, x)).join('，')}，所以少算了分。${v.few ? '换个更直接的说法。' : '本题结束后可以教它。'}` })] : []),
        ...result.explain(v, v.guesses.length - 1, target));
      $('cover-why').scrollTop = 0;
      $('take').textContent = v.few ? '换图标' : '改线索';
      return;
    }
    const who = NAME[role[M.seat(app.match)]], other = NAME[role[M.seat(app.match) === 'guesser' ? 'author' : 'guesser']];
    $('cover-title').textContent = `请交给${who}`;
    if (v.pair) {
      $('cover-text').textContent = v.phase === 'echo' ? `${other}配好了，图标已经收起。${who}会看到同一个词，也配三个图标，配完一起揭晓。`
        : `两人会给同一个词各配三个图标，选得一样的越多越好。这一题${who}先配，请${other}先别看屏幕，也别商量。`;
      $('take').textContent = `我是${who}，开始配图`;
      const redo = app.match.redo[M.round(app.match)];
      if (redo && v.phase === 'edit') $('cover-text').textContent = `再配一次「${redo.word}」，上次对上 ${redo.before} 个。聊过了，看这次会不会靠近。这一题${who}先配，请${other}先别看屏幕。`;
      return;
    }
    if (v.relay) {
      const { step, relay } = v, prev = NAME[relay[step - 1]], round = relay.length > M.size(app.match) && step === relay.length - 1; // 人数是单数，最后一棒回到起头的人
      $('cover-text').textContent = v.phase === 'write' ? `这一条由${who}起头：写一个词，再配图标。请大家先别看屏幕。`
        : v.phase === 'edit' ? step ? `${prev}写好了，已经收起。${who}接手后会看到一个词，请给它配图标。` : `${who}已经写好词，接着配图标。请大家先别看屏幕。`
        : `${prev}配好了图标。${who}接手后只看得到图标，写下它说的是什么。${round ? '转了一圈又回到你手里：只看图标，别管你起头的词。' : ''}`;
      $('take').textContent = `我是${who}，${{ write: '来起头', edit: step ? '看词配图' : '接着配图', tell: '看图写词' }[v.phase]}`;
      return;
    }
    if (v.party && v.phase === 'guess') {
      $('cover-title').textContent = '把手机放到大家中间';
      $('cover-text').textContent = `谜底已经收起。看到图标后直接喊答案，${NAME[role.author]}来听谁最先喊对。`;
      $('take').textContent = '都准备好了，看线索';
      return;
    }
    if (v.party && v.phase === 'edit' && wrong) {
      $('cover-text').textContent = `还没人猜中，再补一次线索。还剩 ${v.left} 版，请大家先别看屏幕。`;
      $('take').textContent = `我是${who}，改线索`;
      return;
    }
    if (v.free && v.phase !== 'edit') {
      $('cover-text').textContent = { write: `这一题由${who}出题。接手后自己写一个谜底，请${other}先别看屏幕。`, guess: `谜底已经收起。${who}接手后会看到图标线索，再写下答案。`, judge: `${other}的答案是「${wrong && wrong.word}」，请${who}来判对不对。` }[v.phase];
      $('take').textContent = `我是${who}，${{ write: '写谜底', guess: '看线索', judge: '来判定' }[v.phase]}`;
      return;
    }
    $('cover-text').textContent = v.phase === 'guess' ? `谜底已经收起。${who}接手后会看到图标线索和六个候选词。`
      : wrong ? `${other}猜的是「${wrong.word}」，不对。还能再猜 ${v.left} 次，请${who}修改线索。`
      : `这一题由${who}出题。接手后会看到谜底，请${other}先别看屏幕。`;
    $('take').textContent = v.phase === 'guess' ? `我是${who}，看线索` : wrong ? `我是${who}，改线索` : `我是${who}，看谜底`;
  }

  return drawCover;
  } });
})(globalThis);
