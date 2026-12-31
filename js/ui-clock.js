/* 限时出题的读秒：每版线索单独计时。切后台、换手、去写谜底时暂停；时间到就用现有图标发布。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { judge: J, match: M } = T;
  T.ui = Object.assign(T.ui || {}, { clock: app => {
  const { $, sheet, toast, speak, chime } = app;
  let clock = null; // { key: 哪一版, left: 剩余毫秒, since: 本段从何时开始, null 为暂停 }
  let timer = null;
  const keyNow = () => { const v = M.view(app.match, M.seat(app.match)); return `${v.id}/${v.phase}/${v.relay ? v.step : v.guesses.length}`; };
  const left = () => (clock.since === null ? clock.left : clock.left - (performance.now() - clock.since));
  function pause() {
    clearInterval(timer);
    if (clock && clock.since !== null) Object.assign(clock, { left: left(), since: null });
  }
  function run() {
    pause();
    const on = app.screen === 'edit' && !!app.match.limit;
    $('clock').hidden = !on;
    if (!on || document.hidden) return;
    const key = keyNow();
    if (!clock || clock.key !== key) clock = { key, left: app.match.limit * 1000 };
    clock.since = performance.now();
    timer = setInterval(tick, 200);
    tick();
  }
  function tick() {
    const s = Math.max(0, Math.ceil(left() / 1000)), low = s <= 10;
    if ($('clock').textContent !== `${s} 秒`) {
      $('clock').textContent = `${s} 秒`;
      if (s === 10) { speak('还剩 10 秒'); chime('pass'); }
    }
    $('clock').classList.toggle('low', low);
    if (!s) timeUp();
  }
  function timeUp() {
    pause();
    app.edit.endPress();
    if (sheet.open) sheet.close();
    const v = M.view(app.match, 'author'), groups = J.salvage(app.edit.groups, v.lastGroups, v.cap, M.hasRel(app.match));
    app.ticket(M.seat(app.match))(groups ? { type: 'publish', groups } : { type: 'giveup', late: true });
    toast(groups ? '时间到，已按放好的图标发布' : v.lastGroups ? '时间到，线索没有改动，本题结束' : '时间到，谜底那组还没有物类，本题结束');
  }

  return {
    run, pause,
    get running() { return !!clock && clock.since !== null; },
    reset: () => { clock = null; }, // 开新局时用
    /* 随存档存取，刷新后接着读，不重新计时 */
    pack: () => clock && { key: clock.key, left: left() },
    unpack: c => { pause(); clock = c && typeof c.key === 'string' && c.left >= 0 && c.left <= app.match.limit * 1000 ? { key: c.key, left: c.left, since: null } : null; }
  };
  } });
})(globalThis);
