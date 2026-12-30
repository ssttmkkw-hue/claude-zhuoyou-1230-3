/* 界面的总管：弹层、对局流程、存档、换屏、交接、限时、菜单。各画面在 ui-*.js，从这里拿公用工具 */
(function () {
  'use strict';
  const { icons: { ICONS, RELS, svg }, words: { DECKS }, ideas: I, judge: J, ai: A, match: M, profile: P, quiz: Q, packs: K, riddle: R } = globalThis.TY;
  const $ = id => document.getElementById(id);
  const SWITCH_GUARD = 350, USED = 12; // USED：记住最近用过的几个图标

  // 首局种子：网址加 ?seed=数字 可重现；其余随机。?six=口令 是朋友发来的同一套六题
  const query = new URLSearchParams(location.search), asked = query.get('seed');
  let invite = M.decode(query.get('six'));
  let nextSeed = /^\d{1,9}$/.test(asked || '') ? +asked : null;
  const deckFor = mode => (mode === 'solo' || mode === 'duo' ? record.deck : 'all'); // 题包只管从题库选词的模式
  const PAIRS = 8 * M.SIZE, usedFor = mode => (mode === 'pair' ? record.pairs : record.recent);
  const newSeed = mode => { const s = nextSeed === null ? M.fresh(usedFor(mode), Math.random, 60, mode, deckFor(mode)) : nextSeed; nextSeed = null; return s; };

  let match = null; // 含谜底，只交给 M 的函数；界面一律经 M.view 取数
  let screen = 'home';
  let screenGuard = 0; // 换屏或弹层刚出现时忽略按钮点击，防止双击穿透到新按钮

  const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`); // 玩家自己写的词拼进 HTML 前先转义
  const make = (tag, props, html) => {
    const el = Object.assign(document.createElement(tag), props);
    if (html !== undefined) el.innerHTML = html;
    return el;
  };

  const button = (textContent, onclick, primary) => make('button', { type: 'button', textContent, onclick, className: primary ? 'primary' : '' });
  const say = t => make('p', { textContent: t });

  // —— 提示与弹层 ——
  let toastTimer;
  function toast(msg) {
    $('toast').textContent = msg;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2200);
  }
  // 收起时清掉文字，免得读屏软件浏览到过时的提示
  function hideToast() { clearTimeout(toastTimer); $('toast').classList.remove('on'); $('toast').textContent = ''; }
  const speak = msg => { $('speech').textContent = msg; }; // 只念给读屏软件听，画面上已经看得到
  const names = c => [...(c.rel ? [RELS[c.rel].name] : []), ...[c.cls, ...c.attrs].map(id => ICONS[id].name)].join('，');

  const sheet = $('sheet');
  function openSheet(title, content, actions) {
    sheet.classList.remove('high');
    $('sheet-title').textContent = title;
    $('sheet-content').replaceChildren(...content);
    $('sheet-actions').replaceChildren(...actions.map(([label, fn, primary]) =>
      make('button', { type: 'button', textContent: label, className: primary ? 'primary' : '', onclick: () => { sheet.close(); if (fn) fn(); } })));
    if (!sheet.open) sheet.showModal();
    screenGuard = performance.now() + SWITCH_GUARD;
    $('sheet-title').focus();
  }
  const holdTaps = () => { screenGuard = performance.now() + SWITCH_GUARD; }; // 弹层里整页换内容时用，防止双击点到下一页
  // 关闭后清空内容，避免上一位的线索留在页面里
  sheet.addEventListener('close', () => { if (!sheet.open) ['sheet-title', 'sheet-content', 'sheet-actions'].forEach(id => $(id).replaceChildren()); });
  let downOnBackdrop = false;
  sheet.addEventListener('pointerdown', e => { downOnBackdrop = e.target === sheet; });
  sheet.addEventListener('click', e => { if (e.target === sheet && downOnBackdrop) sheet.close(); });

  /* 电脑上鼠标停在图标上就显示词义；手机用长按 */
  const canHover = matchMedia('(hover: hover)').matches, tip = (el, id) => { if (canHover) el.title = id ? ICONS[id].mean.join('；') : ''; };

  /* same：要标出来的图标，默契挑战用来显示两人选得一样的 */
  function clueRow(c, same) {
    const hit = id => Array.isArray(same) && same.includes(`${c.no}:${id}`);
    const row = make('div', { className: 'clue' },
      `<b>${c.no}</b>` + (c.rel ? `<figure class="rel">${svg(c.rel)}<figcaption>${RELS[c.rel].name}</figcaption></figure>` : '') +
      [c.cls, ...c.attrs].map(id => `<figure class="${hit(id) ? 'same' : ''}">${svg(id)}<figcaption>${hit(id) ? '✓' : ''}${ICONS[id].name}</figcaption></figure>`).join(''));
    row.setAttribute('role', 'img'); // 整组念成一句，不逐个停顿
    row.setAttribute('aria-label', `第 ${c.no} 组：${names(c)}` + ([c.cls, ...c.attrs].some(hit) ? `，其中一样的是${[c.cls, ...c.attrs].filter(hit).map(id => ICONS[id].name).join('、')}` : ''));
    return row;
  }

  const anyName = id => (ICONS[id] || RELS[id]).name;
  /* 比上一版加了什么、去掉什么，一句话；没有就返回空串 */
  const changeText = (list, word) => (list.length ? `${word}：${list.map(x => `第 ${x.no} 组「${anyName(x.id)}」`).join('、')}` : '');

  // —— 限时出题：每版线索单独计时。切后台、换手、去写谜底时暂停；时间到就用现有图标发布 ——
  let clock = null; // { key: 哪一版, left: 剩余毫秒, since: 本段从何时开始, null 为暂停 }
  let clockTimer = null;
  const clockKey = () => { const v = M.view(match, M.seat(match)); return `${v.id}/${v.phase}/${v.relay ? v.step : v.guesses.length}`; };
  const clockLeft = () => (clock.since === null ? clock.left : clock.left - (performance.now() - clock.since));
  function pauseClock() {
    clearInterval(clockTimer);
    if (clock && clock.since !== null) Object.assign(clock, { left: clockLeft(), since: null });
  }
  function runClock() {
    pauseClock();
    const on = screen === 'edit' && !!match.limit;
    $('clock').hidden = !on;
    if (!on || document.hidden) return;
    const key = clockKey();
    if (!clock || clock.key !== key) clock = { key, left: match.limit * 1000 };
    clock.since = performance.now();
    clockTimer = setInterval(tick, 200);
    tick();
  }
  function tick() {
    const left = Math.max(0, Math.ceil(clockLeft() / 1000)), low = left <= 10;
    if ($('clock').textContent !== `${left} 秒`) {
      $('clock').textContent = `${left} 秒`;
      if (left === 10) { speak('还剩 10 秒'); chime('pass'); }
    }
    $('clock').classList.toggle('low', low);
    if (!left) timeUp();
  }
  function timeUp() {
    pauseClock();
    edit.endPress();
    if (sheet.open) sheet.close();
    const v = M.view(match, 'author'), groups = J.salvage(edit.groups, v.lastGroups, v.cap, M.hasRel(match));
    ticket(M.seat(match))(groups ? { type: 'publish', groups } : { type: 'giveup', late: true });
    toast(groups ? '时间到，已按放好的图标发布' : v.lastGroups ? '时间到，线索没有改动，本题结束' : '时间到，谜底那组还没有物类，本题结束');
  }

  // —— 存档 ——
  const KEY = 'tubiao-fanyishe:match', RECORD = 'tubiao-fanyishe:record';
  const TAB = Math.random().toString(36).slice(2); // 本标签页的记号，用来认出别的标签页写的存档
  let daily = null, weekly = null; // 正在玩的是哪一天的每日挑战、哪一周的每周主题（记周一），形如 2026-12-30；不是则为 null
  let mate = ''; // 这一局两人搭档的名字，没记名为空；只用来称呼和归档，不进口令和战绩文字
  const isTwo = mode => ['duo', 'free', 'pair'].includes(mode);
  let canSave = true, away = false, rerun = false; // away：玩家主动回了首页；rerun：重玩过的题，不计最好成绩
  let lastText = null; // 本页最后读到或写下的存档
  const store = fn => { try { return fn(localStorage); } catch (e) { return undefined; } };
  /* 刷新时，旧页面离开前补记的计时可能晚于新页面启动才写入。局面没变就只是计时，不算别的标签页在玩 */
  function onlyClock(text) {
    const [now, old] = [text, lastText].map(t => store(() => JSON.parse(t)));
    const core = x => JSON.stringify([x.id, x.games, x.draft]);
    return !!(now && old && now.leaving && core(now) === core(old));
  }
  function save(leaving) {
    if (!match || !canSave) return;
    const now = store(s => s.getItem(KEY));
    if (now && now !== lastText && !onlyClock(now)) return show('stale'); // 别的标签页走得更新，不覆盖它
    const text = JSON.stringify(Object.assign(M.pack(match, edit.groups), { clock: clock && { key: clock.key, left: clockLeft() }, away, rerun, daily, weekly, mate, tab: TAB, ...(leaving === true ? { leaving } : {}) }));
    if (store(s => { s.setItem(KEY, text); return true; })) { lastText = text; return; }
    canSave = false;
    store(s => s.removeItem(KEY)); // 旧进度已过时，不留着误导
    toast('存不下进度，本局无法续玩，可以继续玩');
  }

  /* 读出最近的存档，成功返回 true */
  function restore() {
    lastText = store(s => s.getItem(KEY)) || null;
    const data = lastText && store(() => JSON.parse(lastText)), saved = data && M.unpack(data);
    if (!saved) return false;
    match = saved.match;
    mate = isTwo(match.mode) ? M.tidyName(data.mate) : '';
    callSeats();
    away = !!data.away;
    rerun = !!data.rerun;
    daily = M.isDay(data.daily) ? data.daily : null;
    weekly = M.isWeek(data.weekly) ? data.weekly : null;
    pauseClock();
    const c = data.clock;
    clock = c && typeof c.key === 'string' && c.left >= 0 && c.left <= match.limit * 1000 ? { key: c.key, left: c.left, since: null } : null;
    draft(saved.draft);
    return true;
  }
  /* 别的标签页存了新进度：首页直接换成新的，其余画面停下，由玩家决定在哪边继续 */
  window.addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue || !canSave || screen === 'stale') return;
    if (screen !== 'home' && onlyClock(e.newValue)) { lastText = e.newValue; return; }
    if (sheet.open) sheet.close();
    if (screen !== 'home') return show('stale');
    restore();
    show('home');
  });
  $('takeover').onclick = () => {
    if (!restore()) { match = null; return show('home'); }
    away = false;
    if (M.over(match)) wrapUp(); else enter();
    save();
  };

  /* 跨局记录：上次的难度、题包、人数、近期谜底、各模式最好成绩、教过 AI 的联想、聚会的名字、战绩档案。读不到或损坏时从空白开始 */
  /* 名称、玩起来怎样、图标上限 */
  const LEVEL = { mini: ['极简', '适合第一次玩，几分钟一局。', '四题，每版线索最多三个图标。'], normal: ['标准', '自由组合，轻松合作。', '每版线索最多八个图标。'], mid: ['熟练', '线索有限，AI 的首版更含蓄。', '三版线索最多 4、6、8 个图标。'], hard: ['进阶', '六个候选词更像，AI 更含蓄。', '三版线索最多 3、5、8 个图标。'] };
  const MODE = { solo: '一人局', duo: '两人局', free: '自由出题', pair: '默契挑战', party: '看图抢答', relay: '接力翻译', few: '最少图标', card: '谜题卡片' }, COUNT = { 4: '四', 6: '六' };
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), isDeck = x => x === 'all' || DECKS.some(d => d.id === x), deckName = x => (x === 'all' ? '全部' : M.deckOf(x).name), deckTitle = x => (DECKS.some(d => d.id === x) ? `「${deckName(x)}」题包` : `主题「${deckName(x)}」`);
  const MATES = 6; // 搭档名单最多记几个
  const DRAWN = 60; // 记住最近写过的谜底，抽词时避开
  const words = x => (Array.isArray(x) ? x.filter(w => typeof w === 'string') : []);
  /* 每日、每周的成绩：{ 日期: 得分，null 为没玩完 }，只留最近的 max 条 */
  const readLog = (x, ok, max) => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([k, n]) => ok(k) && (n === null || Number.isInteger(n))).sort().slice(-max));
  const readRecord = () => {
    const r = store(s => JSON.parse(s.getItem(RECORD))) || {};
    return { mute: r.mute === true, quick: r.quick === true, learned: r.learned === true, last: own(MODE, r.last) ? r.last : null, used: [...new Set(words(r.used))].filter(id => own(ICONS, id)).slice(0, USED), limit: M.LIMITS.includes(r.limit) ? r.limit : 0, seen: Q.tidy(r.seen), mate: M.tidyName(r.mate), mates: [...new Set(words(r.mates).map(M.tidyName).filter(Boolean))].slice(0, MATES), deck: isDeck(r.deck) ? r.deck : 'all', names: Array.from({ length: M.SEATS.length }, (_, i) => (Array.isArray(r.names) && typeof r.names[i] === 'string' ? r.names[i].slice(0, 12) : '')), log: P.tidy(r.log), packs: K.tidy(r.packs), bundle: R.tidy(r.bundle), taught: A.tidy(r.taught), level: M.isLevel(r.level) ? r.level : 'normal', recent: words(r.recent), pairs: words(r.pairs), best: r.best && typeof r.best === 'object' ? r.best : {}, drawn: words(r.drawn).slice(-DRAWN), daily: readLog(r.daily, M.isDay, 400), weekly: readLog(r.weekly, M.isWeek, 60) };
  };
  const record = readRecord();
  // 别的标签页改了跨局记录，跟着更新，免得之后用旧内容盖掉
  window.addEventListener('storage', e => { if (e.key === RECORD) { Object.assign(record, readRecord()); if (screen === 'home' && !sheet.open) drawHome(); } });
  const keep = () => store(s => { s.setItem(RECORD, JSON.stringify(record)); return true; });
  const levelNow = () => (invite ? invite.level : record.level);
  const bestOf = mode => { const n = record.best[mode + '-' + (plain(mode) ? 'normal' : levelNow())]; return Number.isInteger(n) ? ` · 最好 ${n} 分` : ''; };

  // —— 音效：现场合成，不用音频文件。放不出声时安静地略过 ——
  const TUNES = { win: [523, 659, 784], lose: [330, 262], wrong: [294, 262], pass: [440] };
  let audio = null;
  function chime(name) {
    if (record.mute) return;
    try {
      audio = audio || new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      TUNES[name].forEach((hz, i) => {
        const t = audio.currentTime + i * 0.11, o = audio.createOscillator(), g = audio.createGain();
        o.type = 'triangle';
        o.frequency.value = hz;
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 0.24);
      });
    } catch (e) { /* 浏览器不支持 */ }
  }
  const soundButton = () => {
    const b = make('button', { type: 'button', id: 'sound', onclick: () => { record.mute = !record.mute; keep(); draw(); chime('pass'); } });
    const draw = () => { b.textContent = `音效：${record.mute ? '关' : '开'}`; b.setAttribute('aria-pressed', !record.mute); };
    draw();
    return b;
  };

  /* 快速操作：发布和选候选词都点一下就算；两人局看完结算，下一位直接接着出题，不再单独停一屏 */
  const QUICK = '快速操作：发布、选词点一下就算，不再确认；两人局看完结算，下一位直接接着出题。';
  const quickButton = () => {
    const b = make('button', { type: 'button', id: 'quick', onclick: () => { record.quick = !record.quick; keep(); draw(); if (screen === 'guess') guess.drawChoice(); if (screen === 'done') result.drawGo(); } });
    const draw = () => { b.textContent = `快速操作：${record.quick ? '开' : '关'}`; b.setAttribute('aria-pressed', record.quick); };
    draw();
    return b;
  };

  // —— 对局流程 ——
  const NAME = { all: '大家', ai: 'AI ', friend: '朋友' }; // 各座位的称呼随当前这一局变，聚会里可能是玩家自己填的，拼进 HTML 前要转义
  const callSeats = () => { const list = M.callNames(['', mate], M.SEATS.length); M.SEATS.forEach((k, i) => { NAME[k] = (match && match.names[i]) || list[i]; }); };
  callSeats();
  const isSolo = mode => mode === 'solo' || mode === 'few', solo = () => isSolo(match.mode); // 一个人和 AI 玩
  const isCard = () => match.mode === 'card', alone = () => solo() || isCard(); // 手机一直在同一个人手里，不用遮屏交接
  const byAi = r => M.roles(match, r).author === 'ai';
  const ofAi = r => M.roles(match, r).guesser === 'ai';

  /* 记下此刻的局号与序号，连点或过期的动作由裁判拒绝 */
  function ticket(seat) {
    const { id, seq } = M.view(match, seat);
    return action => play(Object.assign({ id, seq, seat }, action));
  }
  function play(action) {
    const r = M.act(match, action);
    if (r.error) return toast(r.error);
    match = r.state;
    if (action.type === 'publish' && !['pair', 'relay'].includes(match.mode)) { // 默契挑战和接力不记，免得后配的人看到前面的人用了什么
      record.used = [...new Set([...action.groups.flat().filter(id => id && ICONS[id]), ...record.used])].slice(0, USED);
      keep();
    }
    draft();
    const v = M.view(match, 'guesser');
    if (v.phase === 'edit' && (action.type === 'write' || action.type === 'judge')) show('edit'); // 还是同一个人拿着手机，不用交接
    else enter();
    if (action.type !== 'write') chime(v.phase === 'done' ? (v.result.points || v.card ? 'win' : 'lose') : match.mode === 'relay' || v.phase === 'judge' || v.phase === 'echo' ? 'pass' : action.type !== 'publish' || solo() ? 'wrong' : 'pass');
    if (solo() && byAi() && action.type === 'guess' && v.phase === 'guess') toast(`不是「${action.word}」，线索已增补`);
    save();
  }
  const draft = groups => { edit.draft(groups); guess.forget(); };
  /* 按局面决定画面。两人局换手前一律先遮屏 */
  function enter() {
    const v = M.view(match, 'guesser');
    if (v.phase === 'done') return show('done');
    if (v.card) return show(v.phase);
    if (!solo()) return show('cover');
    show(v.phase === 'guess' ? 'guess' : v.guesses.length ? 'cover' : 'edit');
  }

  const wrapUp = () => show(isCard() ? 'done' : 'final'); // 整局打完后停在哪一页
  const phaseScreen = phase => ({ echo: 'edit', tell: 'guess' }[phase] || phase); // 各阶段用哪个画面
  const SCREENS = ['home', 'write', 'edit', 'cover', 'guess', 'judge', 'done', 'final', 'stale'];
  function show(name) {
    screen = name;
    if (name === 'edit') edit.drawGrid(); // 认图标的结果可能变了，「？」要跟上
    hideToast();
    speak('');
    screenGuard = performance.now() + SWITCH_GUARD;
    edit.reset();
    $('app').dataset.screen = name;
    SCREENS.forEach(s => document.querySelectorAll('.v-' + s).forEach(el => { el.hidden = s !== name; }));
    ['clues', 'choices', 'ledger', 'cover-why', 'board', 'judge-title', 'judge-target', 'reply-hint', 'gone'].forEach(id => $(id).replaceChildren());
    $('pen').value = $('answer').value = ''; // 写过的词不留在换手后的页面里
    $('bar').hidden = name === 'home' || name === 'stale';
    edit.render();
    if (name === 'home') drawHome();
    else if (name !== 'stale') {
      const v = M.view(match, 'guesser'); // 公开信息；编辑画面的谜底由 render 另取
      const what = { write: v.relay ? '起头' : '写谜底', judge: '判定', edit: ['pair', 'relay'].includes(match.mode) ? '配图' : '出题', cover: solo() ? (v.guesses.length && v.guesses[v.guesses.length - 1].word === J.NOBODY ? 'AI 没把握' : 'AI 猜错了') : '换人', guess: v.relay ? '看图写词' : '猜题', done: v.relay ? '揭晓' : '结算' }[name];
      $('status').textContent = v.card ? `谜题卡片 · ${{ write: '写谜底', edit: '配图标' }[name] || '做好了'}` : name === 'final' ? (v.relay ? '全部接力' : '总成绩') : v.relay ? `第 ${M.round(match) + 1}/${M.size(match)} 条${name === 'done' ? '' : ` · 第 ${v.step + 1}/${v.relay.length} 棒`} · ${what}` : `第 ${M.round(match) + 1}/${M.size(match)} 题 · ${what}` + (match.mode === 'party' ? '' : ` · 共 ${M.total(match)} 分`);
      if (name === 'cover') drawCover(v);
      if (name === 'write') drawWrite();
      if (name === 'judge') drawJudge(v);
      if (name === 'guess') guess.draw(v);
      if (name === 'done') result.draw(v);
      if (name === 'final') final.draw();
    }
    fitKeyboard();
    $(name + '-title').focus();
    runClock();
  }

  // —— 首页 ——
  /* 口令用过就从网址里拿掉，之后刷新照常续玩 */
  const dropCode = () => { if (['six', 'ask', 'pack'].some(k => query.has(k))) try { history.replaceState(null, '', location.pathname); } catch (e) { /* 本地文件打开时可能不允许 */ } };
  const plain = mode => ['pair', 'relay', 'few', 'card'].includes(mode), unit = () => (match.mode === 'relay' ? '条' : '题'); // plain：不分难度的玩法
  const drawHome = () => home.draw();
  const dayName = day => `${+day.slice(5, 7)} 月 ${+day.slice(8)} 日`;
  const streakText = day => { const n = M.streak(record.daily, day); return n > 1 ? `已经连续完成 ${n} 天。` : ''; };
  function begin(mode, seed, { level = record.level, again = false, take = 0, bank, deck = 'all', close, deal, players, names, day = null, week = null, partner = record.mate } = {}) {
    match = M.create({ id: Date.now().toString(36), mode, seed, take, level, bank, deck, close, deal, players, names, limit: record.limit, taught: day || week ? {} : record.taught }); // 每日、每周的题人人同一个 AI，不带教过的联想
    mate = isTwo(mode) ? partner : '';
    callSeats();
    daily = day;
    weekly = week;
    clock = null;
    away = false;
    rerun = again;
    pen = null;
    if (!day && !week) record.last = mode;
    // 近几局的谜底，下次选题避开。默契挑战另有词表，分开记，免得被别的模式挤掉
    if (mode === 'pair') record.pairs = [...record.pairs, ...M.pairPlan(seed, match.deal).map(q => q.target)].slice(-PAIRS);
    else if (!M.ownWord(match)) record.recent = [...record.recent, ...(mode === 'few' ? M.fewPlan(seed, bank) : M.plan(seed, bank, deck)).slice(0, M.sizeOf(level)).map(q => q.target)].slice(-3 * M.SIZE);
    keep();
    draft();
    enter();
    save();
  }
  const start = (mode, players) => {
    const x = invite, set = x && mode === 'solo' && home.official(x);
    invite = null;
    dropCode();
    if (set) { // 朋友发来的正好是今天或这一周的题
      if (set.day) home.playDay(set.day); else home.playWeek(set.week);
      return set.known ? toast('这六题你开过一局，这次不计成绩') : undefined;
    }
    if (x) begin(mode, x.seed, { level: x.level, bank: x.bank, deck: x.deck, close: !!x.close, deal: x.deal }); else begin(mode, newSeed(mode), { deck: deckFor(mode), players, names: record.names });
  };
  $('decline').onclick = () => { invite = null; home.leave(); dropCode(); drawHome(); $('home-title').focus(); };
  const ask = mode => () => {
    if (!match || M.over(match)) return start(mode);
    openSheet('开始新的一局？', [make('p', { textContent: `上一局停在第 ${M.round(match) + 1} ${unit()}，开新局后不能再继续。` })],
      [['取消', null, true], ['开新局', () => start(mode)]]);
  };
  $('resume').onclick = () => { away = false; dropCode(); if (M.over(match)) wrapUp(); else enter(); save(); };
  const goHome = () => { away = true; home.leave(); save(); show('home'); };
  $('home-go').onclick = goHome;


  function drawCover(v) {
    const wrong = v.guesses[v.guesses.length - 1], role = M.roles(match);
    if (solo()) {
      // 仍是出题者本人在看，不用交接；谜底由出题者副本取
      $('cover-title').textContent = wrong.word === J.NOBODY ? 'AI 分不清，没有猜' : `AI 猜「${wrong.word}」，不对`;
      $('cover-text').textContent = `还能再猜 ${v.left} 次。看看它是怎么算的，再${v.few ? '换图标' : '改线索'}。`;
      const { target } = M.view(match, 'author'), lost = A.missed(target, v.snapshots.slice(-1), match.taught);
      $('cover-why').replaceChildren(...(lost.length ? [make('p', { textContent: `AI 不知道${lost.map(x => result.teachText(target, x)).join('，')}，所以少算了分。${v.few ? '换个更直接的说法。' : '本题结束后可以教它。'}` })] : []),
        ...result.explain(v, v.guesses.length - 1, target));
      $('cover-why').scrollTop = 0;
      $('take').textContent = v.few ? '换图标' : '改线索';
      return;
    }
    const who = NAME[role[M.seat(match)]], other = NAME[role[M.seat(match) === 'guesser' ? 'author' : 'guesser']];
    $('cover-title').textContent = `请交给${who}`;
    if (v.pair) {
      $('cover-text').textContent = v.phase === 'echo' ? `${other}配好了，图标已经收起。${who}会看到同一个词，也配三个图标，配完一起揭晓。`
        : `两人会给同一个词各配三个图标，选得一样的越多越好。这一题${who}先配，请${other}先别看屏幕，也别商量。`;
      $('take').textContent = `我是${who}，开始配图`;
      return;
    }
    if (v.relay) {
      const { step, relay } = v, prev = NAME[relay[step - 1]], round = relay.length > M.size(match) && step === relay.length - 1; // 人数是单数，最后一棒回到起头的人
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
  $('take').onclick = () => { const { phase } = M.view(match, 'guesser'); show(phaseScreen(phase)); };

  // 切到后台时两人局立刻遮屏，回来须重新确认接手。单人局没有要防的人，不打断
  function cover() {
    if (!match || alone() || !['write', 'edit', 'guess', 'judge'].includes(screen)) return;
    if (sheet.open) sheet.close();
    show('cover');
  }
  /* 限时出题随之暂停，剩余时间记进存档，刷新不会重新计时 */
  const leave = () => { const ran = clock && clock.since !== null; cover(); pauseClock(); if (ran && screen !== 'stale') save(true); }; // 没在计时的标签页不写存档，免得打断别的标签页
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else if (match) runClock(); });
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', () => { if (match) runClock(); });

  // —— 自由出题：写谜底、判定 ——
  const hintOf = v => `${v.topic === I.ANY ? '范围不限' : I.label(v.topic)}，${v.length} 个字`;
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
    const v = M.view(match, 'author');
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
  const idea = (topic, now = '') => I.pick(topic, [...match.games.map((_, r) => M.view(match, 'author', r).target), now], Math.random, (packOf(topic) || {}).words, record.drawn);
  $('idea').onclick = () => {
    const x = idea(pen.topic, pen.word);
    if (match.mode === 'relay') x.topic = pen.topic; // 范围只管抽词，抽完不用跟着变
    pen.word = $('pen').value = x.word;
    pen.topic = x.topic;
    drawTopics();
    speak(`${x.word}，${I.label(x.topic)}`);
  };
  $('written').onclick = () => {
    const error = J.wordError(pen.word), v = M.view(match, 'author');
    if (error) return toast(error);
    const { word, topic } = pen;
    if (v.target && J.letters(v.target) === J.letters(word) && v.topic === topic) return show('edit'); // 没改，草稿照留
    record.drawn = [...record.drawn.filter(w => w !== word), word].slice(-DRAWN);
    keep();
    ticket('author')({ type: 'write', word, topic });
  };
  $('rewrite').onclick = () => { pen = null; show('write'); };
  /* 输入法选字时的回车不算提交 */
  const onEnter = (id, button) => $(id).addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $(button).click(); } });
  onEnter('pen', 'written');
  onEnter('answer', 'confirm');
  function drawJudge(v) {
    $('judge-title').textContent = `对方的答案：${v.guesses[v.guesses.length - 1].word}`;
    $('judge-target').textContent = `谜底：${M.view(match, 'author').target}`;
    $('judge-no').textContent = v.left ? '不对，去改线索' : '不对，本题结束';
  }
  const verdict = ok => () => ticket('author')({ type: 'judge', ok });
  $('judge-yes').onclick = verdict(true);
  $('judge-no').onclick = verdict(false);

  // —— 软键盘弹出时，把画面压到剩下的高度里，按钮不被挡住 ——
  const vp = window.visualViewport;
  /* 只在可视高度变化或换屏时收起紧凑布局：若随失焦收起，点按钮的瞬间版面会跳走 */
  function fitKeyboard(e) {
    const app = $('app'), low = vp ? vp.height < 480 : false, on = low && ((document.activeElement || {}).tagName === 'INPUT' && ['write', 'guess'].includes(screen) || (!!e && app.classList.contains('typing')));
    app.classList.toggle('typing', on);
    document.body.classList.toggle('typing', on);
    if (on) { app.style.setProperty('--vh', vp.height + 'px'); app.style.setProperty('--vt', vp.offsetTop + 'px'); }
    if (screen === 'guess') guess.drawChoice();
  }
  if (vp) ['resize', 'scroll'].forEach(t => vp.addEventListener(t, fitKeyboard));
  ['pen', 'answer'].forEach(id => $(id).addEventListener('focus', fitKeyboard));

  /* 接力里把一处改动标成意思一样，或取消 */
  function mark(r, i) {
    const x = M.mark(match, r, i);
    if (x.error) return toast(x.error);
    match = x.state;
    save();
    return true;
  }
  $('go').onclick = () => {
    if (isCard()) return start('card');
    if (M.over(match)) return show('final');
    const skip = result.skipCover(), r = M.next(match, M.round(match));
    if (r.error) return toast(r.error);
    match = r.state;
    pen = null;
    draft();
    if (skip) show(phaseScreen(M.view(match, 'guesser').phase)); else enter();
    save();
  };

  // —— 发给朋友、重玩、换题 ——
  /* lines 是战绩，call 和 link 是邀请的话和网址，tip 说明里面有什么。朋友刚打开链接时还没有对局，这里不能用 match */
  function shareText(lines, call, link, tip, canEdit = false) {
    const web = /^https?:$/.test(location.protocol);
    const box = make('textarea', { readOnly: !canEdit, value: [...lines, ...(web ? [call, link] : [])].join('\n') });
    box.setAttribute('aria-label', '要发送的文字');
    const copy = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(box.value); ok = true; } catch (e) {
        box.focus(); box.select();
        try { ok = document.execCommand('copy'); } catch (x) { /* 留给玩家手动复制 */ }
      }
      note.textContent = ok ? '已复制，去粘贴给朋友吧。' : '没能自动复制，请长按上面的文字手动复制。';
    };
    const note = make('p', { textContent: tip });
    note.setAttribute('role', 'status');
    if (!web) note.textContent += '现在是从本地文件打开的，没有可以发送的链接。';
    openSheet('发给朋友', [box, note], [['关闭', null]]);
    $('sheet-actions').append(make('button', { type: 'button', className: 'primary', id: 'copy', textContent: '复制', onclick: copy })); // 复制后不关闭，好看到结果
  }
  /* 把 SVG 画成 PNG，返回 canvas */
  async function paint({ width, height, svg }) {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width, height });
    c.getContext('2d').drawImage(img, 0, 0, width, height);
    return c;
  }
  $('again').onclick = () => replay(match.mode, match.seed, { level: match.level, bank: match.bank, deck: match.deck, close: match.close, partner: mate });
  /* 同样的六题再玩一次：AI 出题换一条线索路径，不计最好成绩 */
  function replay(mode, seed, more) {
    begin(mode, seed, { ...more, again: true, take: match && match.seed === seed ? (match.take + 1) % 1000 : 1 });
    if (match.mode === 'solo') toast('谜底不变，AI 会尽量换一种线索');
  }
  $('fresh').onclick = () => { // 换题不换规则：难度、题包、人数、名字和搭档都照旧
    const { mode, level, deck, players, names } = match, seed = nextSeed === null ? M.fresh(usedFor(mode), Math.random, 60, mode, deck) : newSeed(mode);
    begin(mode, seed, { level, deck, players, names, partner: mate });
  };

  // —— 菜单与玩法 ——
  $('menu').onclick = () => {
    const actions = [['关闭', null, true], ['回首页', goHome]];
    if (['write', 'edit', 'guess'].includes(screen) && !isCard()) {
      const send = ticket(M.seat(match)), relay = match.mode === 'relay';
      actions.splice(1, 0, [relay ? '不传了' : '放弃本题', () => openSheet(relay ? '这条不传了？' : '放弃这一题？', [make('p', { textContent: relay ? '这一条到此为止，直接揭晓前面几棒。' : match.mode === 'pair' ? '本题记 0 分，直接看结果。' : '本题记 0 分，并公布谜底。' })],
        [['取消', null, true], [relay ? '揭晓' : '放弃', () => send({ type: 'giveup' })]])]);
    }
    if (screen === 'done' && match.mode === 'relay' && !M.over(match)) actions.splice(1, 0, ['就到这，看全部', () => show('final')]);
    openSheet('菜单', [make('p', { textContent: canSave ? '进度已自动保存，回首页后可以继续。' : '这个浏览器不能保存进度。回首页后可以继续，关闭或刷新网页就不行了。' }), ...(screen === 'edit' && edit.count ? [edit.clearButton()] : []), soundButton(), quickButton(), make('p', { className: 'fine', textContent: QUICK })], actions);
  };

  $('help').onclick = () => help(daily || weekly ? 'daily' : match.mode);
  $('home-help').onclick = () => help();

  // —— 分到别的文件里的界面：出题、猜题、首页、结算、总成绩、玩法说明、档案、教学、认图标、谜题、词包 ——
  const app = {
    $, esc, make, say, button, names, clueRow, sheet, openSheet, toast, chime, record, keep, store, query, canHover, paint, hintOf, drawHome, dropCode, shareText, holdTaps,
    begin, start, ask, replay, quickButton, QUICK, MATES, LEVEL, MODE, COUNT, isTwo, plain, unit, deckName, deckTitle, deckFor, bestOf, levelNow, isCard, dayName, streakText,
    get invite() { return invite; }, get canSave() { return canSave; }, get riddles() { return riddles; }, get packs() { return packs; },
    get daily() { return daily; }, get weekly() { return weekly; }, get shared() { return daily || weekly; }, // shared：人人同题的，不能漏题
    get match() { return match; }, get screen() { return screen; }, get rerun() { return rerun; }, get mate() { return mate; }, get result() { return result; }, get final() { return final; },
    NAME, solo, byAi, ofAi, anyName, changeText, tip, speak, mark, ticket, save,
    learnt: c => A.isTaught(record.taught, c.target, { cls: c.cls || null, attrs: c.id === c.cls ? [] : [c.id] }), // 一次误会里的联想是不是已经教给 AI 了
    get holding() { return performance.now() < screenGuard; }, get edit() { return edit; },
    goneHome: () => { if (screen === 'home') drawHome(); },
    playMini: () => { invite = null; dropCode(); record.level = 'mini'; keep(); $('solo').onclick(); }
  };
  const UI = globalThis.TY.ui, edit = UI.edit(app), guess = UI.guess(app), home = UI.home(app), result = UI.result(app), final = UI.final(app), help = UI.help(app), lesson = UI.lesson(app), quiz = UI.quiz(app), riddles = UI.riddle(app), packs = UI.packs(app);
  $('profile-go').onclick = UI.profile(app);
  $('notes').onclick = result.notebook;
  $('demo').onclick = $('learn').onclick = lesson;
  $('quiz').onclick = quiz;
  $('riddle').onclick = riddles.solve;
  $('bundle').onclick = () => riddles.bundle();
  $('packs').onclick = packs.list;
  $('gift').onclick = packs.receive;

  // —— 启动：有没玩完的局就接着玩，主动回过首页的停在首页 ——
  canSave = !!store(s => { s.setItem(KEY + ':t', '1'); s.removeItem(KEY + ':t'); return true; });
  const saved = restore();
  if (!saved) edit.drawGrid();
  if (invite && saved && M.code(match) === M.code(invite)) invite = null; // 这六题已经在玩或玩过
  if (!saved || away || invite || riddles.waiting() || packs.waiting()) show('home');
  else if (M.over(match)) wrapUp();
  else enter();
  if (lastText && !saved) toast('上一局的存档已失效，请开新局');
  else if (query.has('six') && !M.decode(query.get('six'))) toast('这条链接里的题目读不出来，可以随机开局');
  else if (query.has('ask') && !riddles.waiting()) toast('这道谜题的链接不完整，请朋友重新发一次');
  else if (query.has('pack') && !packs.waiting()) toast('这个词包的链接不完整，请朋友重新发一次');
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {}); // 断网也能重新打开；装不上不影响玩
  if (riddles.waiting()) riddles.solve();
  else if (packs.waiting()) packs.receive();
  screenGuard = 0; // 首屏前面没有画面，不必防穿透
})();
