// 第 24 轮以后：想得不一样的词、再配一次、怎么改线索
import assert from 'node:assert/strict';
import { flipAll, M, SEED, PANDAS, sleep, cdp, ev, J, at, tapAt, tap, icon, mash, settle, slot, grid, isOpen, title, toastText, clueIcons, shot, open, load, saved, text, screen, go, publish, giveUp, check, audit, background, type, clue1, lay, done3, A23 } from './kit.mjs';

// —— 第 24 轮：默契挑战里想得最不一样的一题 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${V} 默契挑战：相反的图标当话头，总成绩指出想得最不一样的一题，档案按搭档留着，刷新和清空都对`, async () => {
    const words = M.pairPlan(SEED).map(q => q.target), both = async (a, b) => { await go('#take'); await lay(...a); await done3(); await go('#take'); await lay(...b); await done3(); };
    const ids = () => ev(`[...document.querySelectorAll('#profile .apart li')].map(e=>e.textContent)`);
    await load(SEED, null); await tap('#pair'); await both(['person', 'love'], ['tool', 'red']); assert.match(await text('#ledger .talk'), /^聊一聊：甲为什么选「人物」？乙为什么选「器具」？$/);
    await go('#go'); await both(['feel', 'love', 'hot'], ['feel', 'love', 'cold']); assert.equal(await text('#ledger .talk'), `聊一聊：说到「${words[1]}」，乙想到「火热」，甲想到「寒冷」，正好相反。各是怎么想的？`); await settle(); await audit('相反的话头'); await shot(`${w}-apart-talk`);
    for (let i = 2; i < 6; i++) { await go('#go'); await go('#take'); await giveUp(); }
    await go('#go'); assert.equal(await text('#oops'), `想得最不一样的一题：第 2 题「${words[1]}」，除了一样的，甲选了「寒冷」，乙选了「火热」。「寒冷」和「火热」正好相反，问问对方是怎么想的。`); await ev(`document.getElementById('oops').scrollIntoView({block:'center'})`); await settle(); await audit('总成绩里的话头'); await shot(`${w}-apart-final`);
    assert.deepEqual((await saved('record')).log[0].apart, [[words[1], ['cold'], ['hot']], [words[0], ['person', 'love'], ['tool', 'red']]]); await go('#home-go'); await open(); await go('#profile-go'); assert.deepEqual(await ids(), [`${words[1]}正好相反寒冷↔对面是火热`, `${words[0]}人物爱意↔对面是器具红色`]); await settle(); await audit('档案里的话头');
    // 再多几条，都是旧格式：最多列五个，长词和三个图标也放得下
    const base = (await saved('record')).log[0], more = [['卖火柴的小女孩', ['person', 'colorful', 'electric'], ['feel', 'bw', 'surface']], ['冬天', ['hot'], []], [words[1], ['red'], ['big']], ['迟到', ['fast'], ['slow']]].map((apart, i) => ({ ...base, id: 'm' + i, mate: i ? '小林' : '', apart }));
    await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ log: [base, ...more] }))})`); await open(); await go('#profile-go'); assert.deepEqual((await ids()).map(x => x.slice(0, 2)), ['迟到', words[1].slice(0, 2), '冬天', '卖火', words[0].slice(0, 2)]); await ev(`document.querySelector('.apart').scrollIntoView({block:'center'})`); await settle(); assert.deepEqual(await ev(`[...document.querySelectorAll('#profile *')].filter(e=>{const r=e.getBoundingClientRect();return !e.classList.contains('read')&&(r.left<0||r.right>innerWidth)||e.tagName==='BUTTON'&&(r.width<44||r.height<44)}).map(e=>e.textContent)`), []); await shot(`${w}-apart-profile`);
    await tap('#profile .chips button:last-child'); await settle(); assert.deepEqual((await ids()).map(x => x.slice(0, 2)), ['卖火', words[1].slice(0, 2), words[0].slice(0, 2)]); assert.equal(await ev(`[...document.querySelectorAll('.apart *')].every(e=>{const r=e.getBoundingClientRect();return e.classList.contains('read')||r.left>=0&&r.right<=innerWidth})`), true, '不出屏'); await ev(`document.querySelector('.apart').scrollIntoView({block:'center'})`); await shot(`${w}-apart-mate`);
    await settle(); await tap('#sheet-actions button:first-child'); await tap('#sheet-actions button:last-child'); await go('#profile-go'); assert.deepEqual(await ids(), []);
  });
}
// —— 第 25 轮：再配一次、传得最离谱的一条 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${V} 再配一次：总成绩里点进去，只配想得不一样的词，说明靠近没有；刷新不丢，不进档案，还能接着配`, async () => {
    const words = M.pairPlan(SEED).map(q => q.target), both = async (a, b) => { await go('#take'); await lay(...a); await done3(); await go('#take'); await lay(...b); await done3(); };
    await load(SEED, null); await tap('#pair'); await both(['person', 'love'], ['tool', 'red']); await go('#go'); await both(['feel', 'love', 'hot'], ['feel', 'love', 'cold']);
    for (let i = 2; i < 6; i++) { await go('#go'); await go('#take'); await giveUp(); }
    await go('#go'); assert.equal(await text('#rematch'), '聊过了，把这 2 个词再配一次'); await ev(`document.getElementById('rematch').scrollIntoView({block:'end'})`); await settle(); await audit('再配入口'); await shot(`${w}-redo-door`); const log = (await saved('record')).log, best = (await saved('record')).best, pairs = (await saved('record')).pairs;
    await tap('#rematch'); assert.equal(await screen(), 'cover'); assert.match(await text('#status'), /第 1\/2 题/); assert.match(await text('#cover-text'), new RegExp(`再配一次「${words[1]}」，上次对上 2 个`)); await settle(); await audit('再配交接'); await shot(`${w}-redo-cover`);
    await go('#take'); assert.equal(await text('#target'), words[1]); await lay('feel', 'love', 'hot'); await done3(); assert.doesNotMatch(await text('#cover-text'), /再配一次/); await open(); await go('#take'); await lay('feel', 'love', 'hot'); await done3();
    assert.equal(await text('#ledger .closer'), '上次对上 2 个，这次 3 个，靠近了。'); await settle(); await audit('再配揭晓'); await shot(`${w}-redo-done`); await open(); assert.equal(await screen(), 'done');
    await go('#go'); await both(['person'], ['tool']); assert.equal(await text('#ledger .closer'), '上次对上 0 个，这次 0 个，没有变。'); await go('#go');
    assert.equal(await text('#final-title'), '2 个词，靠近了 1 个'); assert.deepEqual(await ev(`[...document.querySelectorAll('#board .chain small')].map(e=>e.textContent)`), ['上次对上 2 个，这次 3 个，靠近了', '上次对上 0 个，这次 0 个，没有变']); await settle(); await audit('再配结果'); await shot(`${w}-redo-final`);
    const now = await saved('record'); assert.deepEqual([now.log, now.best, now.pairs], [[{ ...log[0], apart: log[0].apart.map((x, i) => [...x, i ? 0 : 3]) }], best, pairs], '不另记一局、不改最好成绩'); assert.match(await text('#final-text'), /靠近没有记在/); await go('#board .chain'); assert.equal(await title(), `「${words[1]}」：靠近了`); assert.match(await text('#sheet .closer'), /靠近了/); await settle(); await audit('再配回看'); await tap('#sheet-actions button');
    await go('#share'); const msg = await ev(`document.querySelector('#sheet textarea').value`); assert.match(msg, /再配一次：2 个词，靠近了 1 个/); assert.ok(!msg.includes('six=') && !words.some(x => msg.includes(x))); await tap('#sheet-actions button');
    await open(); if (await screen() === 'done') await go('#go'); assert.equal(await text('#rematch'), '聊过了，把这 1 个词再配一次'); await go('#rematch'); assert.match(await text('#cover-text'), /上次对上 0 个/); await go('#take'); await giveUp(); await go('#go'); assert.equal(await text('#final-title'), '还是各想各的'); assert.equal(await ev(`!!document.getElementById('rematch')`), false);
    await go('#fresh'); assert.match(await text('#status'), /第 1\/6 题/);
  });
  await check(`${V} 接力翻译：指出传得最离谱的一条，回看里标成意思一样后跟着换`, async () => {
    await load(SEED, null); await tap('#relay'); await go('#sheet-actions button:nth-child(2)');
    const leg = async (word, a, b) => { await go('#take'); await type('#pen', word); await go('#written'); for (const x of [a, b]) { await lay('tool', 'red'); await publish(); await go('#take'); await type('#answer', x); await tap('#confirm'); if (await screen() === 'cover') await go('#take'); } await flipAll(); };
    await leg('脚踏车', '自行车', '自行车'); await go('#go'); await leg('卖火柴的小女孩', '生日蛋糕', '热带雨林里的瀑布'); await go('#go'); await leg('月亮', '灯泡', '月亮'); await go('#go');
    assert.equal(await text('#oops'), '传得最离谱的一条：第 2 条，「卖火柴的小女孩」变了 2 次，成了「热带雨林里的瀑布」。头一次变样时，乙想说「卖火柴的小女孩」，丙看成「生日蛋糕」，问问是哪个图标惹的。'); await ev(`document.getElementById('oops').scrollIntoView({block:'end'})`); await settle(); await audit('最离谱的一条'); await shot(`${w}-wild`);
    await tap('#board .chain:nth-of-type(2)'); await go('#sheet .same-btn[data-leg="0"]'); await go('#sheet .same-btn[data-leg="1"]'); await tap('#sheet-actions button'); assert.match(await text('#oops'), /第 1 条，「脚踏车」变了 1 次，成了「自行车」。变样时，甲/);
  });
}
// —— 第 26 轮：从档案里再配一次、两个图标的说法 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${V} 档案里再配一次：选好搭档才能配，没打完的局先问，结果标在档案里，靠近了的不再列`, async () => {
    const [a, b, c] = M.pairPlan(SEED).map(q => q.target), both = async (x, y) => { await go('#take'); await lay(...x); await done3(); await go('#take'); await lay(...y); await done3(); };
    const one = (id, mate, word, n) => ({ id, mode: 'pair', level: 'normal', day: '2026-12-30', sum: 6, same: [6, 6], mate, said: n ? [[word, ['feel', 'love'].slice(0, n)]] : [], traps: [], best: null, mine: null, theirs: null, apart: [word, ['cold'], ['hot']] });
    const later = () => ev(`[...document.querySelectorAll('.apart li')].map(e=>(e.querySelector('.later')||{}).textContent||'')`), fits = async where => assert.deepEqual(await ev(`[...document.querySelectorAll('#profile *')].filter(e=>{const r=e.getBoundingClientRect();return !e.classList.contains('read')&&(r.left<0||r.right>innerWidth)||e.tagName==='BUTTON'&&(r.width<44||r.height<44)}).map(e=>e.textContent)`), [], where), door = () => ev(`(document.getElementById('rematch')||{}).textContent||''`), see = () => ev(`document.querySelector('.apart').scrollIntoView({block:'start'})`);
    await load(SEED, null); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ log: [one('1', '小林', a, 0), one('2', '小林', b, 2), one('3', '阿明', c, 1)] }))})`); await open(); await tap('#solo'); await go('#menu'); await tap('#sheet-actions button:last-child');
    await go('#profile-go'); assert.equal(await door(), ''); assert.match(await text('#profile'), /想再配一次，先在最上面选好和谁玩/); await see(); await settle(); await fits('没选搭档'); await tap('#profile .chips button:nth-child(3)'); await settle(); assert.equal(await door(), '把这 2 个词再配一次'); await see(); await settle(); await fits('档案里的再配'); await shot(`${w}-again-door`);
    await tap('#rematch'); assert.equal(await title(), '开始新的一局？'); await tap('#sheet-actions button:last-child'); await settle(); assert.match(await text('#cover-title'), /小林|甲/); assert.match(await text('#cover-text'), new RegExp(`再配一次「${b}」，上次对上 2 个`));
    await both(['feel', 'love', 'hot'], ['feel', 'love', 'hot']); await go('#go'); await both(['person'], ['tool']); await go('#go'); assert.match(await text('#final-text'), /靠近没有记在「个人档案」里/); await settle(); await audit('再配总成绩'); await open(); assert.equal(await screen(), 'final');
    const { log, last } = await saved('record'); assert.deepEqual(log.map(x => x.apart[0][3]), [0, 3, undefined]); assert.equal(log.length, 3); assert.equal(last, 'pair');
    await go('#home-go'); await go('#profile-go'); await settle(); await tap('#profile .chips button:nth-child(3)'); await settle(); assert.deepEqual(await later(), ['✓ 当时对上 2 个，再配对上 3 个，靠近了', '当时对上 0 个，再配对上 0 个，没有变']); assert.equal(await door(), `再配一次「${a}」`); await see(); await settle(); await fits('档案里的结果'); await shot(`${w}-again-done`);
    await tap('#rematch'); await settle(); assert.match(await text('#status'), /第 1\/1 题/); await both(['person', 'love'], ['person', 'love']); await go('#go'); await go('#home-go'); await go('#profile-go'); await settle(); await tap('#profile .chips button:nth-child(3)'); await settle(); assert.equal(await door(), ''); assert.match((await later())[1], /^✓ 当时对上 0 个，再配对上 2 个，靠近了$/);
  });
  await check(`${V} 一个图标分不开全部候选时，结算里给出两个一起用的说法，放得下`, async () => {
    const line = ['animal', 'bw', null, null], none = [null, null, null, null], hit = PANDAS.find(s => { const m = M.create({ id: 'x', mode: 'solo', seed: s }), v = M.view(m, 'author'), r = M.act(m, { id: v.id, seq: v.seq, seat: 'author', type: 'publish', groups: [line, none, none] }), g = M.view(r.state, 'author'); return g.guesses.length && g.guesses[0].word !== '熊猫' && A23.part('熊猫', g.guesses[0].word, g.words).both; });
    await load(hit); await tap(icon('animal')); await settle(); await tap(icon('bw')); await publish(); await go('#take'); await giveUp(); assert.match(await text('#ledger .part'), /想和另外五个词都分开，把「[^」]+」「[^」]+」一起用。$/); await ev(`document.querySelector('#ledger .part').scrollIntoView({block:'center'})`); await settle(); await audit('两个一起用'); await shot(`${w}-both`);
  });
}
// —— 第 27 轮：自由出题怎么改线索、一局留三个词 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${V} 自由出题和抢答没猜中后，「怎么改？」给出提示，不写出谜底，切后台收起`, async () => {
    const shown = () => ev(`!!document.getElementById('nudge').offsetParent`), list = () => ev(`[...document.querySelectorAll('#nudges li')].map(e=>e.textContent)`);
    await load(SEED, null); await tap('#free'); await go('#take'); await type('#pen', '火锅'); await go('#written'); assert.equal(await shown(), false, '第一版还没有可改的'); await clue1(); await go('#take'); await type('#answer', '冰淇淋火炬大甜筒呀'); await tap('#confirm'); await go('#take'); await go('#judge-no');
    assert.equal(await shown(), true); await settle(); await audit('有怎么改的编辑页'); await shot(`${w}-nudge-door`); await tap('#nudge'); assert.equal(await title(), '线索可以怎么改'); const tips = await list(); assert.ok(tips.length >= 1 && tips.length <= 3); assert.ok(!tips.join().includes('火锅')); assert.ok(tips.some(x => x.includes('第 2 组'))); await settle(); await audit('怎么改'); await shot(`${w}-nudge`);
    await background(); assert.equal(await isOpen(), false); assert.equal(await screen(), 'cover'); await sleep(200); assert.deepEqual(await list(), []); await go('#take'); assert.equal(await shown(), true); await go('#tabs button:nth-child(4)'); await tap(icon('hot')); await publish(); await go('#take'); await type('#answer', '火锅'); await tap('#confirm'); assert.match(await text('#done-title'), /得 2 分/);
    await load(SEED, null); await tap('#party'); await go('#sheet-actions button:nth-child(2)'); await go('#take'); await type('#pen', '灯塔'); await go('#written'); await lay('tool'); await publish(); await go('#take'); await go('#choices [data-word=none]'); await tap('#confirm'); await go('#take'); await go('#nudge'); assert.match((await list()).join(), /发光/); await settle(); await audit('抢答怎么改');
    await load(SEED); assert.equal(await shown(), false, '有候选词的玩法不出现');
  });
  await check(`${V} 档案：一局留三个想得不一样的词，超过三个没靠近时按钮写明再配哪几个`, async () => {
    const words = M.pairPlan(SEED).map(q => q.target), one = (id, from) => ({ id, mode: 'pair', level: 'normal', day: '2026-12-30', sum: 0, same: [6, 0], mate: '小林', said: [], traps: [], best: null, mine: null, theirs: null, apart: words.slice(from, from + 3).map(x => [x, ['cold'], ['hot']]) });
    await load(SEED, null); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ log: [one('1', 0), one('2', 3)] }))})`); await open(); await go('#profile-go'); assert.deepEqual(await ev(`[...document.querySelectorAll('.apart li b')].map(e=>e.textContent)`), [3, 4, 5, 0, 1].map(i => words[i])); assert.equal(await text('#rematch'), `再配一次：${[3, 4, 5].map(i => `「${words[i]}」`).join('')}`);
    await ev(`document.getElementById('rematch').scrollIntoView({block:'end'})`); await settle(); assert.deepEqual(await ev(`[...document.querySelectorAll('#profile *')].filter(e=>{const r=e.getBoundingClientRect();return !e.classList.contains('read')&&(r.left<0||r.right>innerWidth)||e.tagName==='BUTTON'&&(r.width<44||r.height<44)}).map(e=>e.textContent)`), []); await shot(`${w}-apart-five`); await tap('#rematch'); assert.match(await text('#status'), /第 1\/3 题/); assert.match(await text('#cover-text'), new RegExp(`「${words[3]}」`));
  });
}

// —— 第 28 轮：提示能点一下照做、谜题卡片做好之前也能看 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const fixes = () => ev(`[...document.querySelectorAll('.fixes button')].map(b=>b.textContent)`), fix = async word => { const i = (await fixes()).findIndex(x => x.includes(word)); assert.ok(i >= 0, `没有「${word}」：${await fixes()}`); await settle(); await ev(`document.querySelectorAll('.fixes button').forEach((b,i)=>b.dataset.fix=i)`); return at(`[data-fix="${i}"]`); };
  await check(`${V} 谜题卡片做好之前能看提示，点一下就放进去，可撤销；别的地方不出现`, async () => {
    const door = () => ev(`(e=>e.offsetParent?e.textContent:'')(document.getElementById('nudge'))`);
    await load(SEED, null); await tap('#card'); await settle(); await type('#pen', '火锅'); await go('#written'); await settle(); assert.equal(await door(), '给点提示'); assert.ok(await audit('有提示的卡片') >= 110, '两个按钮并排，不挤图标库'); await tap('#nudge'); assert.equal(await title(), '线索可以怎么配');
    await tapAt(await fix('选物类')); assert.equal(await isOpen(), false); assert.equal(await grid(), ',,,|,,,|,,,', '只是选中空格'); await settle(); await tap(icon('food')); await settle();
    await tap('#nudge'); assert.ok(!(await text('#sheet')).includes('火锅')); await settle(); await audit('卡片提示'); await shot(`${w}-tips-card`); const p = await fix('火热'); await mash(p); assert.equal(await grid(), 'food,hot,,|,,,|,,,', '连点只放一个，也不碰到底下'); assert.match(await toastText(), /「火热」已放进第 1 组，可撤销/); await shot(`${w}-tips-done`);
    await go('#undo'); assert.equal(await grid(), 'food,,,|,,,|,,,'); await go('#redo'); await open(); assert.equal(await grid(), 'food,hot,,|,,,|,,,', '放进去的也存下来'); await go('#nudge'); assert.ok(!(await fixes()).some(x => x.startsWith('火热')), '放过的不再提');
    await tapAt(await fix('第 2 组选物类')); await settle(); await tap(icon('sky')); assert.equal((await grid()).split('|')[1], 'sky,,,'); await go('#nudge'); await tapAt(await fix('关系')); assert.match(await title(), /第 2 组是什么关系/); await go('.rels [data-rel=at]'); assert.match(await text('#check'), /4\/8/); await tap('#check'); await tap('#sheet-actions button:last-child'); assert.equal(await text('#done-title'), '谜题做好了'); assert.equal(await door(), '');
    await load(SEED); assert.equal(await door(), '');
  });
  await check(`${V} 自由出题没猜中后，点提示就去掉惹误会的图标、换上沾边的，换过就能再发布`, async () => {
    await load(SEED, null); await tap('#free'); await go('#take'); await type('#pen', '火锅'); await go('#written'); await lay('food', 'cold'); await publish(); await go('#take'); await type('#answer', '冰淇淋球'); await tap('#confirm'); await go('#take'); await go('#judge-no'); await go('#nudge'); await settle(); await audit('照着改'); await shot(`${w}-tips-free`);
    await tapAt(await fix('寒冷')); assert.equal(await grid(), 'food,,,|,,,|,,,'); await go('#nudge'); assert.ok(!(await fixes()).some(x => x.includes('去掉'))); await tapAt(await fix('火热')); assert.equal(await grid(), 'food,hot,,|,,,|,,,'); await settle(); await publish(); await go('#take'); assert.equal(await clueIcons(), 'food,hot');
  });
  await check(`${V} 极简先只有第 1 组，点开才有下一组，放满就收起入口，撤销后跟着收回；别的难度三组都在`, async () => {
    const rows = () => ev(`[...document.querySelectorAll('#slots .row')].filter(e=>e.offsetParent).length`), more = () => ev(`!!document.getElementById('more-row').offsetParent`);
    await load(SEED, null); await tap('#levels [data-level=mini]'); await tap('#solo'); await settle(); assert.deepEqual([await rows(), await more()], [1, true]); await audit('极简收起'); await shot(`${w}-mini`);
    await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(1)'); await settle(); await tap(icon('plant')); assert.deepEqual([await rows(), await more()], [2, true], '直接点物类也会出现第 2 组'); await tap('#undo'); assert.equal(await rows(), 1);
    await go('#more-row'); assert.equal(await rows(), 2); assert.equal(await ev(`document.activeElement.className.includes('cls')`), true); await settle(); await tap(icon('plant')); await settle(); await tap(slot(0, 1)); await tap(icon('bw')); assert.deepEqual([await rows(), await more()], [2, false], '放满三个'); await audit('极简放满'); assert.equal(await grid(), 'animal,bw,,|plant,,,|,,,'); await open(); assert.equal(await rows(), 2, '刷新后有图标的组还在');
    await load(SEED); assert.deepEqual([await rows(), await more()], [3, false]);
  });
  await check(`${V} 找图标：没写字时按物类列出常用特点，点一下放进这一组`, async () => {
    const fits = () => ev(`[...document.querySelectorAll('[data-fit]')].filter(e=>e.offsetParent).map(b=>b.dataset.fit)`);
    await tap('#find'); assert.deepEqual(await fits(), [], '还没有物类'); await tap('#sheet-actions button'); await tap(icon('animal')); await settle(); await tap('#find'); const list = await fits(); assert.equal(list.length, 10); assert.match(await text('#fits'), /说「动物」常用的特点，放进第 1 组/); await settle(); await audit('常用特点'); await shot(`${w}-fits`);
    await tap(`[data-fit=${list[1]}]`); assert.equal(await grid(), `animal,${list[1]},,|,,,|,,,`); await tap('#find'); assert.ok(!(await fits()).includes(list[1])); await ev(`(()=>{const e=document.getElementById('find-pen');e.value='冰';e.dispatchEvent(new Event('input'))})()`); assert.deepEqual(await fits(), []);
  });
}
