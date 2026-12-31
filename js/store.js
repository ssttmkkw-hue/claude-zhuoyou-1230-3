/* 浏览器里的存取：正在玩的一局、跨局记录。几个标签页同时开着时，认得出谁写得更新。只管读写，画面和局面归 app.js */
(function (root) {
  'use strict';
  const { icons: { ICONS }, words: { DECKS }, ai: A, match: M, calendar: C, profile: P, quiz: Q, packs: K, riddle: R, drill: D } = root.TY;
  const KEY = 'tubiao-fanyishe:match', RECORD = 'tubiao-fanyishe:record';
  const TAB = Math.random().toString(36).slice(2); // 本标签页的记号，用来认出别的标签页写的存档
  const store = fn => { try { return fn(localStorage); } catch (e) { return undefined; } };

  // —— 正在玩的一局 ——
  let canSave = !!store(s => { s.setItem(KEY + ':t', '1'); s.removeItem(KEY + ':t'); return true; });
  let lastText = null; // 本页最后读到或写下的存档
  /* 刷新时，旧页面离开前补记的计时可能晚于新页面启动才写入。局面没变就只是计时，不算别的标签页在玩 */
  function onlyClock(text) {
    const [now, old] = [text, lastText].map(t => store(() => JSON.parse(t)));
    const core = x => JSON.stringify([x.id, x.games, x.draft]);
    return !!(now && old && now.leaving && core(now) === core(old));
  }
  /* 返回 'ok'；别的标签页走得更新时为 'stale'，不覆盖它；存不下时为 'full'，此后不再存 */
  function saveGame(data) {
    const now = store(s => s.getItem(KEY));
    if (now && now !== lastText && !onlyClock(now)) return 'stale';
    const text = JSON.stringify(Object.assign(data, { tab: TAB }));
    if (store(s => { s.setItem(KEY, text); return true; })) { lastText = text; return 'ok'; }
    canSave = false;
    store(s => s.removeItem(KEY)); // 旧进度已过时，不留着误导
    return 'full';
  }
  function loadGame() {
    lastText = store(s => s.getItem(KEY)) || null;
    return (lastText && store(() => JSON.parse(lastText))) || null;
  }

  // —— 跨局记录：上次的难度、题包、人数、近期谜底、各模式最好成绩、教过 AI 的联想、聚会的名字、战绩档案。读不到或损坏时从空白开始 ——
  const USED = 12, MATES = 6, DRAWN = 60; // 最近用过的几个图标；搭档名单最多几人；最近写过的谜底，抽词时避开
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), isDeck = x => x === 'all' || DECKS.some(d => d.id === x);
  const words = x => (Array.isArray(x) ? x.filter(w => typeof w === 'string') : []), uniq = list => [...new Set(list)];
  /* 每日、每周的成绩：{ 日期: 得分，null 为没玩完 }，只留最近的 max 条 */
  const readLog = (x, ok, max) => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([k, n]) => ok(k) && (n === null || Number.isInteger(n))).sort().slice(-max));
  function readRecord() {
    const r = store(s => JSON.parse(s.getItem(RECORD))) || {}, log = P.tidy(r.log);
    return {
      mute: r.mute === true, quick: r.quick === true, learned: r.learned === true,
      last: M.MODES.includes(r.last) ? r.last : null, level: M.isLevel(r.level) ? r.level : 'normal', limit: M.LIMITS.includes(r.limit) ? r.limit : 0, deck: isDeck(r.deck) ? r.deck : 'all',
      mate: M.tidyName(r.mate), mates: uniq(words(r.mates).map(M.tidyName).filter(Boolean)).slice(0, MATES),
      names: Array.from({ length: M.SEATS.length }, (_, i) => (Array.isArray(r.names) && typeof r.names[i] === 'string' ? r.names[i].slice(0, 12) : '')),
      log, drilled: D.tidy(r.drilled, log), best: r.best && typeof r.best === 'object' ? r.best : {},
      daily: readLog(r.daily, C.isDay, 400), weekly: readLog(r.weekly, C.isWeek, 60),
      taught: A.tidy(r.taught), seen: Q.tidy(r.seen), packs: K.tidy(r.packs), bundle: R.tidy(r.bundle),
      used: uniq(words(r.used)).filter(id => own(ICONS, id)).slice(0, USED), recent: words(r.recent), pairs: words(r.pairs), drawn: words(r.drawn).slice(-DRAWN)
    };
  }
  const record = readRecord();
  const keep = () => store(s => { s.setItem(RECORD, JSON.stringify(record)); return true; });

  /* 别的标签页存了新内容。onGame 收到「只是计时」与否；跨局记录跟着更新，免得之后用旧内容盖掉 */
  const watch = (onGame, onRecord) => root.addEventListener('storage', e => {
    if (e.key === RECORD) { Object.assign(record, readRecord()); onRecord(); }
    if (e.key === KEY && e.newValue && canSave) onGame(onlyClock(e.newValue), () => { lastText = e.newValue; });
  });

  root.TY.store = { store, record, keep, saveGame, loadGame, watch, USED, MATES, DRAWN, get canSave() { return canSave; }, get broken() { return !!lastText; } };
})(globalThis);
