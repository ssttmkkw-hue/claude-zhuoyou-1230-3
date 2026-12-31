/* 界面的总管：弹层、对局流程、换屏、交接、菜单。各画面在 ui-*.js，读秒在 ui-clock.js，浏览器里的存取在 store.js，从这里拿公用工具 */
(function () {
  'use strict';
  const { icons: { ICONS, RELS, svg }, words: { DECKS }, ideas: I, judge: J, ai: A, match: M, calendar: C, saves: S, store: L } = globalThis.TY;
  const { store, record, keep, USED, MATES, DRAWN } = L;
  const $ = id => document.getElementById(id);
  const SWITCH_GUARD = 350;

  // 首局种子：网址加 ?seed=数字 可重现；其余随机。?six=口令 是朋友发来的同一套六题
  const query = new URLSearchParams(location.search), asked = query.get('seed');
  let invite = S.decode(query.get('six'));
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

  // —— 存档 ——
  let daily = null, weekly = null; // 正在玩的是哪一天的每日挑战、哪一周的每周主题（记周一），形如 2026-12-30；不是则为 null
  let mate = ''; // 这一局两人搭档的名字，没记名为空；只用来称呼和归档，不进口令和战绩文字
  const isTwo = mode => ['duo', 'free', 'pair'].includes(mode);
  let away = false, rerun = false; // away：玩家主动回了首页；rerun：重玩过的题，不计最好成绩
  function save(leaving) {
    if (!match || !L.canSave) return;
    const r = L.saveGame(Object.assign(S.pack(match, edit.groups), { clock: clock.pack(), away, rerun, daily, weekly, mate, ...(leaving === true ? { leaving } : {}) }));
    if (r === 'stale') return show('stale');
    if (r === 'full') toast('存不下进度，本局无法续玩，可以继续玩');
  }

  /* 读出最近的存档，成功返回 true */
  function restore() {
    const data = L.loadGame(), saved = data && S.unpack(data);
    if (!saved) return false;
    match = saved.match;
    mate = isTwo(match.mode) ? M.tidyName(data.mate) : '';
    callSeats();
    away = !!data.away;
    rerun = !!data.rerun;
    daily = C.isDay(data.daily) ? data.daily : null;
    weekly = C.isWeek(data.weekly) ? data.weekly : null;
    clock.unpack(data.clock);
    draft(saved.draft);
    return true;
  }
  /* 别的标签页存了新进度：首页直接换成新的，其余画面停下，由玩家决定在哪边继续 */
  L.watch((onlyClock, accept) => {
    if (screen === 'stale') return;
    if (screen !== 'home' && onlyClock) return accept();
    if (sheet.open) sheet.close();
    if (screen !== 'home') return show('stale');
    restore();
    show('home');
  }, () => { if (screen === 'home' && !sheet.open) drawHome(); });
  $('takeover').onclick = () => {
    if (!restore()) { match = null; return show('home'); }
    away = false;
    if (M.over(match)) wrapUp(); else enter();
    save();
  };

  /* 名称、玩起来怎样、图标上限 */
  const LEVEL = { mini: ['极简', '适合第一次玩，几分钟一局。', '四题，每版线索最多三个图标。'], normal: ['标准', '自由组合，轻松合作。', '每版线索最多八个图标。'], mid: ['熟练', '线索有限，AI 的首版更含蓄。', '三版线索最多 4、6、8 个图标。'], hard: ['进阶', '六个候选词更像，AI 更含蓄。', '三版线索最多 3、5、8 个图标。'] };
  const MODE = { solo: '一人局', duo: '两人局', free: '自由出题', pair: '默契挑战', party: '看图抢答', relay: '接力翻译', few: '最少图标', card: '谜题卡片' }, COUNT = { 4: '四', 6: '六' };
  const deckName = x => (x === 'all' ? '全部' : M.deckOf(x).name), deckTitle = x => (DECKS.some(d => d.id === x) ? `「${deckName(x)}」题包` : `主题「${deckName(x)}」`);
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
    const v = M.view(match, 'guesser'), reveal = !!v.relay && v.phase === 'done' && v.result.reason === 'relay';
    if (reveal) result.hold(v.id);
    if (v.phase === 'edit' && (action.type === 'write' || action.type === 'judge')) show('edit'); // 还是同一个人拿着手机，不用交接
    else enter();
    if (action.type !== 'write') chime(reveal ? 'pass' : v.phase === 'done' ? (v.result.points || v.card ? 'win' : 'lose') : match.mode === 'relay' || v.phase === 'judge' || v.phase === 'echo' ? 'pass' : action.type !== 'publish' || solo() ? 'wrong' : 'pass');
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
      if (name === 'cover') cover(v);
      if (name === 'write') write.draw();
      if (name === 'judge') write.judge(v);
      if (name === 'guess') guess.draw(v);
      if (name === 'done') result.draw(v);
      if (name === 'final') final.draw();
    }
    fitKeyboard();
    $(name + '-title').focus();
    clock.run();
  }

  // —— 首页 ——
  /* 口令用过就从网址里拿掉，之后刷新照常续玩 */
  const dropCode = () => { if (['six', 'ask', 'pack'].some(k => query.has(k))) try { history.replaceState(null, '', location.pathname); } catch (e) { /* 本地文件打开时可能不允许 */ } };
  const plain = mode => ['pair', 'relay', 'few', 'card'].includes(mode), unit = () => (match.mode === 'relay' ? '条' : '题'); // plain：不分难度的玩法
  const drawHome = () => home.draw();
  const dayName = day => `${+day.slice(5, 7)} 月 ${+day.slice(8)} 日`;
  const streakText = day => { const n = C.streak(record.daily, day); return n > 1 ? `已经连续完成 ${n} 天。` : ''; };
  function begin(mode, seed, { level = record.level, again = false, take = 0, bank, deck = 'all', close, deal, players, names, day = null, week = null, partner = record.mate, redo } = {}) {
    match = M.create({ id: Date.now().toString(36), mode, seed, take, level, bank, deck, close, deal, players, names, redo, limit: record.limit, taught: day || week ? {} : record.taught }); // 每日、每周的题人人同一个 AI，不带教过的联想
    mate = isTwo(mode) ? partner : '';
    callSeats();
    daily = day;
    weekly = week;
    clock.reset();
    away = false;
    rerun = again;
    write.forget();
    if (!day && !week) record.last = mode;
    // 近几局的谜底，下次选题避开。默契挑战另有词表，分开记，免得被别的模式挤掉
    if (match.redo.length) { /* 词是刚配过的，已经记过 */ }
    else if (mode === 'pair') record.pairs = [...record.pairs, ...M.pairPlan(seed, match.deal).map(q => q.target)].slice(-PAIRS);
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
  const ask = mode => () => freshen(() => start(mode));
  /* 上一局没打完时先问一句 */
  function freshen(go) {
    if (!match || M.over(match)) return go();
    openSheet('开始新的一局？', [make('p', { textContent: `上一局停在第 ${M.round(match) + 1} ${unit()}，开新局后不能再继续。` })],
      [['取消', null, true], ['开新局', go]]);
  }
  /* 把想得不一样的几个词再配一次，redo 见 match.js。总成绩和档案都从这里进 */
  const rematch = (redo, partner) => freshen(() => { invite = null; dropCode(); begin('pair', Math.floor(Math.random() * 1e9), { redo, partner, again: true }); });
  $('resume').onclick = () => { away = false; dropCode(); if (M.over(match)) wrapUp(); else enter(); save(); };
  const goHome = () => { away = true; home.leave(); save(); show('home'); };
  $('home-go').onclick = goHome;


  $('take').onclick = () => { const { phase } = M.view(match, 'guesser'); show(phaseScreen(phase)); };

  // 切到后台时两人局立刻遮屏，回来须重新确认接手。单人局没有要防的人，不打断
  function hide() {
    if (!match || alone() || !['write', 'edit', 'guess', 'judge'].includes(screen)) return;
    if (sheet.open) sheet.close();
    show('cover');
  }
  /* 限时出题随之暂停，剩余时间记进存档，刷新不会重新计时 */
  const leave = () => { const ran = clock.running; hide(); clock.pause(); if (ran && screen !== 'stale') save(true); }; // 没在计时的标签页不写存档，免得打断别的标签页
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else if (match) clock.run(); });
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', () => { if (match) clock.run(); });

  const hintOf = v => `${v.topic === I.ANY ? '范围不限' : I.label(v.topic)}，${v.length} 个字`;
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
    if (result.flip()) return;
    if (isCard()) return start('card');
    if (M.over(match)) return show('final');
    const skip = result.skipCover(), r = M.next(match, M.round(match));
    if (r.error) return toast(r.error);
    match = r.state;
    write.forget();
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
    openSheet('菜单', [make('p', { textContent: L.canSave ? '进度已自动保存，回首页后可以继续。' : '这个浏览器不能保存进度。回首页后可以继续，关闭或刷新网页就不行了。' }), ...(screen === 'edit' && edit.count ? [edit.clearButton()] : []), soundButton(), quickButton(), make('p', { className: 'fine', textContent: QUICK })], actions);
  };

  $('help').onclick = () => help(daily || weekly ? 'daily' : match.mode);
  $('home-help').onclick = () => help();

  // —— 分到别的文件里的界面：出题、猜题、首页、结算、总成绩、玩法说明、档案、教学、认图标、谜题、词包 ——
  const app = {
    $, esc, make, say, button, names, clueRow, sheet, openSheet, toast, chime, record, keep, store, query, canHover, paint, hintOf, drawHome, dropCode, shareText, holdTaps,
    begin, start, ask, rematch, replay, quickButton, QUICK, MATES, LEVEL, MODE, COUNT, isTwo, plain, unit, deckName, deckTitle, deckFor, bestOf, levelNow, isCard, dayName, streakText,
    get invite() { return invite; }, get canSave() { return L.canSave; }, get riddles() { return riddles; }, get packs() { return packs; },
    get daily() { return daily; }, get weekly() { return weekly; }, get shared() { return daily || weekly; }, // shared：人人同题的，不能漏题
    get match() { return match; }, get screen() { return screen; }, get rerun() { return rerun; }, get mate() { return mate; }, get result() { return result; }, get final() { return final; }, get drill() { return drill; },
    NAME, solo, byAi, ofAi, anyName, changeText, tip, speak, mark, ticket, save, show, DRAWN,
    learnt: c => A.isTaught(record.taught, c.target, { cls: c.cls || null, attrs: c.id === c.cls ? [] : [c.id] }), // 一次误会里的联想是不是已经教给 AI 了
    get holding() { return performance.now() < screenGuard; }, get edit() { return edit; },
    goneHome: () => { if (screen === 'home') drawHome(); },
    playMini: () => { invite = null; dropCode(); record.level = 'mini'; keep(); $('solo').onclick(); }
  };
  const UI = globalThis.TY.ui, clock = UI.clock(app), edit = UI.edit(app), guess = UI.guess(app), home = UI.home(app), result = UI.result(app), cover = UI.cover(app), write = UI.write(app), drill = UI.drill(app), final = UI.final(app), help = UI.help(app), lesson = UI.lesson(app), quiz = UI.quiz(app), riddles = UI.riddle(app), packs = UI.packs(app);
  $('profile-go').onclick = UI.profile(app);
  $('notes').onclick = result.notebook;
  $('demo').onclick = $('learn').onclick = lesson;
  $('quiz').onclick = quiz;
  $('riddle').onclick = riddles.solve;
  $('bundle').onclick = () => riddles.bundle();
  $('packs').onclick = packs.list;
  $('gift').onclick = packs.receive;

  // —— 启动：有没玩完的局就接着玩，主动回过首页的停在首页 ——
  const saved = restore();
  if (!saved) edit.drawGrid();
  if (invite && saved && S.code(match) === S.code(invite)) invite = null; // 这六题已经在玩或玩过
  if (!saved || away || invite || riddles.waiting() || packs.waiting()) show('home');
  else if (M.over(match)) wrapUp();
  else enter();
  if (L.broken && !saved) toast('上一局的存档已失效，请开新局');
  else if (query.has('six') && !S.decode(query.get('six'))) toast('这条链接里的题目读不出来，可以随机开局');
  else if (query.has('ask') && !riddles.waiting()) toast('这道谜题的链接不完整，请朋友重新发一次');
  else if (query.has('pack') && !packs.waiting()) toast('这个词包的链接不完整，请朋友重新发一次');
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {}); // 断网也能重新打开；装不上不影响玩
  if (riddles.waiting()) riddles.solve();
  else if (packs.waiting()) packs.receive();
  screenGuard = 0; // 首屏前面没有画面，不必防穿透
  globalThis.TY.started = true; // 首页据此判断文件有没有加载齐
})();
