/* 首页的界面：两层入口、难度和各项设置、每日挑战、每周主题、聚会选人数。开局和存档在 app.js。app 是 app.js 交来的公用工具 */
(function (root) {
  'use strict';
  const T = root.TY, { words: { GROUPS, DECKS }, match: M, calendar: C, quiz: Q } = T;
  T.ui = Object.assign(T.ui || {}, { home: app => {
  const { $, make, say, openSheet, sheet, record, keep, begin, start, ask, replay, quickButton, QUICK, MATES, LEVEL, MODE, COUNT, isTwo, plain, unit, deckName, deckTitle, deckFor, bestOf, levelNow, isCard, dayName, streakText } = app;
  const homeText = level => `${COUNT[M.sizeOf(level)]}题合作，满分 ${M.maxOf(level)}，拿到 ${M.passOf(level)} 分过关。`;
  let lobby = null; // 首页第二层：'1' 单人、'2' 双人、'3' 聚会；null 是第一层
  const LOBBY = { 1: '单人游戏', 2: '双人合作', 3: '聚会模式' };
  function enterLobby(who) { lobby = who; drawHome(); $('home').scrollTop = 0; $('home-title').focus(); }
  function drawHome() {
    const few = !!app.invite && app.invite.mode === 'few', front = !app.invite && !lobby, idle = !app.match || M.over(app.match), twin = !!app.invite && app.invite.mode === 'pair';
    const fresh = front && !record.learned && !record.last && !record.log.length && !app.match; // 还没玩过
    $('home').dataset.lobby = app.invite ? 'invite' : lobby || '';
    $('warn').hidden = app.canSave;
    $('back').hidden = !lobby || !!app.invite;
    $('home-title').textContent = lobby && !app.invite ? LOBBY[lobby] : '图标翻译社';
    const asked = app.riddles.waiting(), gift = app.packs.waiting(), sent = asked || gift; // 朋友发来的谜题或词包，还没处理完
    $('riddle').hidden = !asked || !front;
    $('gift').hidden = !gift || !front;
    if (asked) $('riddle').textContent = asked;
    $('bundle').hidden = lobby !== '1' || !!app.invite || !record.bundle.length;
    $('bundle').textContent = `攒着的谜题：${record.bundle.length} 道`;
    $('learn').hidden = !fresh || !!sent;
    $('resume').hidden = !app.match || (!front && !app.invite);
    if (app.match) $('resume').textContent = isCard() ? (M.over(app.match) ? '看做好的谜题' : '继续做谜题卡片') : M.over(app.match) ? (app.match.mode === 'relay' ? '看上一局接力' : '看上一局成绩') + (M.isCrowd(app.match.mode) ? '' : `（${M.total(app.match)} 分）`) : `继续${app.daily ? '每日挑战' : app.weekly ? '每周主题' : MODE[app.match.mode]}${plain(app.match.mode) ? '' : `（${LEVEL[app.match.level][0]}）`}，第 ${M.round(app.match) + 1} ${unit()}`;
    $('resume').classList.toggle('primary', !idle);
    $('last').hidden = !front || !idle || !record.last || !!sent;
    if (record.last) {
      const two = isTwo(record.last), deck = deckFor(record.last);
      $('last').firstElementChild.textContent = `再来一局${{ solo: '人机搭档', duo: '两人猜词' }[record.last] || MODE[record.last]}`;
      $('last').lastElementChild.textContent = [plain(record.last) ? '' : LEVEL[record.level][0], deck === 'all' ? '' : deckName(deck), record.limit && record.last !== 'card' ? `限${record.limit}秒` : '', two && record.mate ? `和${record.mate}` : ''].filter(Boolean).join(' · ') || ({ relay: '看一个词怎么变', card: '出一道发给朋友' }[record.last] || '六个新词');
    }
    $('who').hidden = $('front').hidden = !front;
    document.querySelectorAll('.modes').forEach(el => { el.hidden = !app.invite && el.dataset.who !== lobby; });
    $('solo-text').textContent = '轮流出题，互相猜' + bestOf('solo');
    $('duo-text').textContent = '看图标，从六个词里猜' + bestOf('duo');
    $('free-text').textContent = '自己写谜底' + bestOf('free');
    $('pair-text').textContent = '看想得像不像' + bestOf('pair');
    $('few-text').textContent = '每词只用两个' + bestOf('few');
    $('few').hidden = !!app.invite && !few;
    $('solo').hidden = $('duo').hidden = twin || few; // 朋友发来的题只能用对应的模式玩
    $('pair').hidden = !!app.invite && !twin;
    $('free').hidden = $('party').hidden = $('relay').hidden = $('quiz').hidden = $('card').hidden = !!app.invite;
    $('quiz-text').textContent = Object.keys(record.seen).length ? `只看图 · 认得 ${Q.known(record.seen)}/${Q.TOTAL}` : '只看图，选意思';
    $('mate').hidden = !app.invite && lobby !== '2';
    $('mate').textContent = record.mate ? `和${record.mate}` : '和谁玩';
    $('mate').setAttribute('aria-label', `两人局的搭档：${record.mate || '没记名'}`);
    $('notes').hidden = !!app.invite || lobby !== '1';
    const day = C.dayOf(new Date()), got = record.daily[day];
    $('daily-text').textContent = Number.isInteger(got) ? `今天 ${got} 分` : '人人同样六题';
    const week = C.weekOf(new Date()), score = record.weekly[week];
    $('weekly-text').textContent = C.weekly(week).theme.name + (Number.isInteger(score) ? ` · ${score} 分` : '');
    $('deck').hidden = !!app.invite || lobby === '3';
    $('deck').textContent = `题包：${deckName(record.deck)}`;
    $('packs').hidden = !!app.invite || !['2', '3'].includes(lobby);
    $('packs').textContent = record.packs.length ? `我的词：${record.packs.length} 包` : '我的词';
    $('limit').textContent = record.limit ? `限${record.limit}秒` : '不限时';
    $('limit').setAttribute('aria-label', `出题限时：${record.limit ? record.limit + ' 秒' : '不限时'}`);
    $('home-text').textContent = twin ? '朋友发来了默契挑战的六个词。两个人各配三个图标，看能对上几个，再和朋友比分。' : few ? '朋友发来了最少图标的六个词。每个词只能用两个图标，看你能让 AI 猜中几个。' : app.invite ? `朋友发来了${COUNT[M.sizeOf(app.invite.level)]}题，${LEVEL[app.invite.level][0]}难度${app.invite.deck === 'all' ? '' : `，${deckTitle(app.invite.deck)}`}。选一人或两人开始，看你能拿几分。` : front ? '用图标说出一个词，让搭档猜中你的想法。' : lobby === '3' ? '三到六人，一部手机传着玩。' : homeText(record.level);
    $('setup').hidden = front;
    $('levels').hidden = !!app.invite;
    $('decline').hidden = !app.invite;
    $('level-text').hidden = twin || few;
    $('mate').hidden = $('mate').hidden || few;
    $('level-text').textContent = (lobby === '3' ? '难度只管看图抢答。' : lobby === '1' ? '难度只管人机搭档。' + LEVEL[levelNow()][1] : app.invite ? '' : LEVEL[levelNow()][1]) + LEVEL[levelNow()][2];
    $('levels').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === record.level));
  }
  $('back').onclick = () => { const who = lobby; lobby = null; drawHome(); $('who').querySelector(`[data-who="${who}"]`).focus(); };
  $('last').onclick = () => { if (!M.isCrowd(record.last)) return ask(record.last)(); enterLobby('3'); $(record.last).onclick(); };
  $('levels').querySelectorAll('button').forEach(b => { b.onclick = () => { record.level = b.dataset.level; keep(); drawHome(); }; });
  $('solo').onclick = ask('solo');
  $('few').onclick = ask('few');
  $('card').onclick = ask('card');
  $('duo').onclick = ask('duo');
  $('free').onclick = ask('free');
  $('pair').onclick = ask('pair');
  /* 每日挑战和每周主题：成绩只记第一次。开过一局又丢下的，再玩也不计，免得先看题再重来 */
  const has = (log, key) => Object.prototype.hasOwnProperty.call(log, key);
  const losing = () => (app.match && !M.over(app.match) ? `上一局停在第 ${M.round(app.match) + 1} ${unit()}，开新局后不能再继续。` : '');
  /* 朋友发来的正好是今天或这一周的题时，也算数 */
  function official({ mode, level, bank, seed, deck, close }) {
    if (mode || close || level !== C.DAILY) return null;
    const day = C.dayOf(new Date()), week = C.weekOf(new Date()), w = C.weekly(week);
    if (deck === 'all' && seed === C.dailySeed(day) && bank === C.dailyBank(day)) return { day, known: has(record.daily, day) };
    return deck === w.deck && seed === w.seed && bank === w.bank ? { week, known: has(record.weekly, week) } : null;
  }
  function playDay(day) {
    const set = { level: C.DAILY, bank: C.dailyBank(day) };
    if (has(record.daily, day)) return replay('solo', C.dailySeed(day), set);
    record.daily[day] = null;
    begin('solo', C.dailySeed(day), { ...set, day });
  }
  function playWeek(week) {
    const { seed, level, bank, deck } = C.weekly(week), set = { level, bank, deck };
    if (has(record.weekly, week)) return replay('solo', seed, set);
    record.weekly[week] = null;
    begin('solo', seed, { ...set, week });
  }
  const RULE = 'AI 也不带你教过的联想。成绩只记第一次。';
  $('daily').onclick = () => {
    const day = C.dayOf(new Date()), known = has(record.daily, day), got = record.daily[day];
    if (losing() && app.daily === day) return $('resume').onclick();
    openSheet(`${dayName(day)}的每日挑战`, [
      !known ? `和 AI 搭档玩六题，熟练难度。今天谁打开都是同样的六题，${RULE}`
        : got === null ? '今天的题已经开过一局，没有玩完。可以再玩，不计成绩。' : `今天已经玩过，得 ${got} 分。明天换新题。再玩一次不计成绩。`,
      streakText(day), losing()].filter(Boolean).map(say),
      [['取消', null], [known ? '再玩一次' : '开始', () => playDay(day), true]]);
  };
  /* 每周主题。错过的还能补，最多往回三周 */
  const PAST = 3, weekScore = week => (Number.isInteger(record.weekly[week]) ? `${record.weekly[week]} 分` : has(record.weekly, week) ? '没玩完' : '没玩过');
  $('weekly').onclick = () => weekSheet(C.weekOf(new Date()));
  function weekSheet(week) {
    const now = C.weekOf(new Date()), { theme, feast } = C.weekly(week), known = has(record.weekly, week), got = record.weekly[week], past = C.pastWeeks(now, PAST);
    if (losing() && app.weekly === week) { if (sheet.open) sheet.close(); return $('resume').onclick(); } // 从前几周的列表点进来时，说明还开着
    const old = make('div', { className: 'decks' });
    old.append(...past.map(x => {
      const b = make('button', { type: 'button', onclick: () => weekSheet(x) }, `<strong>${C.weekly(x).theme.name}</strong><small>${dayName(x)}那一周 · ${weekScore(x)}</small>`);
      b.dataset.week = x;
      return b;
    }));
    openSheet(`${week === now ? '本周主题' : `${dayName(week)}那一周`}：${theme.name}`, [
      ...[`${feast ? `${week === now ? '这一周' : '那一周'}有${feast}。` : ''}六题出自${theme.groups.map(g => GROUPS.find(x => x.id === g).name).join('、')}。`,
        !known ? `和 AI 搭档玩，熟练难度。${week === now ? '这一周' : '那一周'}人人同题，${RULE}`
          : got === null ? '这六题已经开过一局，没有玩完。可以再玩，不计成绩。' : `已经玩过，得 ${got} 分。${week === now ? '周一换新主题。' : ''}再玩一次不计成绩。`,
        losing()].filter(Boolean).map(say),
      ...(week === now && past.length ? [make('h3', { textContent: '前几周' }), old] : [])],
      [week === now ? ['取消', null] : ['看本周', () => weekSheet(now)], [known ? '再玩一次' : '开始', () => playWeek(week), true]]);
  }
  /* 聚会模式先问人数，顺便讲清谁是甲、谁是乙 */
  $('party').onclick = () => gather('party');
  $('relay').onclick = () => gather('relay');
  function gather(mode) {
    const lose = app.match && !M.over(app.match) ? `上一局停在第 ${M.round(app.match) + 1} ${unit()}，开新局后不能再继续。` : '';
    const box = make('div', { className: 'names' });
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', '名字，可以不填');
    box.append(...M.callNames([], M.SEATS.length).map((seat, i) => {
      const el = make('input', { type: 'text', value: record.names[i], placeholder: seat, maxLength: 12, autocomplete: 'off', spellcheck: false, oninput: () => { record.names[i] = el.value; keep(); } });
      el.setAttribute('aria-label', `座位${seat}的名字`);
      el.setAttribute('enterkeyhint', 'next');
      el.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; e.preventDefault(); (el.nextElementSibling || $('sheet-title')).focus(); });
      return el;
    }));
    openSheet('几个人玩？', [say('按座位填名字，最多四个字，不填就叫甲、乙、丙。'), box, ...(mode === 'relay' ? [say('起头的人写一个词，配上图标传给下一位。下一位只看图标，写下看到的词，再传下去。一人配图，一人写词，传完揭晓这个词是怎么变的。'),
      say(`不比分，不分难度，每次最多五个图标。每人起头一条，随时可以收场。${lose}`)] : [say('轮流写谜底、配图标，其他人看着图标喊答案。最先喊对的人和出题的人都得分。'),
      say(`「${LEVEL[record.level][0]}」难度，${new Set(M.LEVELS[record.level]).size === 1 ? `每版线索最多 ${M.LEVELS[record.level][0]}` : `三版线索依次最多 ${M.LEVELS[record.level].join('、')}`} 个图标。${lose}`)])],
      [['取消', null], ...M.PLAYERS.map(n => [`${n} 人`, () => start(mode, n), true])]);
    sheet.classList.add('high'); // 靠上放，软键盘弹出时不挡住输入框
  }
  $('limit').onclick = () => openSheet('出题限时', [make('p', { textContent: '每一版线索单独计时，从下一局起生效。时间到就按放好的图标发布；还发布不了，本题记 0 分。' })],
    M.LIMITS.map(n => [(n === record.limit ? '✓ ' : '') + (n ? `${n} 秒` : '不限时'), () => { record.limit = n; keep(); drawHome(); }, n === record.limit]));
  $('who').querySelectorAll('button').forEach(b => { b.onclick = () => enterLobby(b.dataset.who); });
  $('deck').onclick = () => {
    const box = make('div', { className: 'decks' });
    box.append(...['all', ...DECKS.map(d => d.id)].map(id => {
      const d = DECKS.find(x => x.id === id), b = make('button', { type: 'button', onclick: () => { record.deck = id; keep(); sheet.close(); drawHome(); } },
        `<strong>${deckName(id)}</strong><small>${d ? d.groups.map(g => GROUPS.find(x => x.id === g).name).join('、') : `${GROUPS.length} 组题里随机抽`}</small>`);
      b.dataset.deck = id;
      b.setAttribute('aria-pressed', id === record.deck);
      return b;
    }));
    openSheet('选题包', [say('从下一局起生效，只管「人机搭档」和「两人猜词」。其他玩法的词是自己写的，或另有词表。'), box], [['关闭', null, true]]);
  };

  /* 两人局的搭档：记了名字，换手时就叫名字，档案也按人分开 */
  $('mate').onclick = () => {
    const use = name => { record.mate = name; if (name) record.mates = [name, ...record.mates.filter(x => x !== name)].slice(0, MATES); keep(); drawHome(); };
    const box = make('div', { className: 'chips' });
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', '搭档');
    box.append(...['', ...record.mates].map(name => {
      const b = make('button', { type: 'button', textContent: name || '不记名', onclick: () => { sheet.close(); use(name); } });
      b.setAttribute('aria-pressed', name === record.mate);
      return b;
    }));
    const pen = make('input', { type: 'text', id: 'mate-name', placeholder: '新搭档，最多四个字', maxLength: 12, autocomplete: 'off', spellcheck: false });
    pen.setAttribute('aria-label', '新搭档的名字');
    pen.setAttribute('enterkeyhint', 'done');
    const add = () => { const name = M.tidyName(pen.value); if (name) use(name); };
    pen.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; e.preventDefault(); sheet.close(); add(); });
    openSheet('这次和谁玩？', [say('你是甲，先出题。搭档的名字会代替「乙」，战绩档案也按人分开。从下一局起生效。'), box, pen, quickButton(), make('p', { className: 'fine', textContent: QUICK })],
      [...(record.mate ? [[`删去「${record.mate}」`, () => { record.mates = record.mates.filter(x => x !== record.mate); use(''); }]] : [['取消', null]]), ['好', add, true]]);
    sheet.classList.add('high');
  };

  return { draw: drawHome, official, playDay, playWeek, leave: () => { lobby = null; } };
  } });
})(globalThis);
