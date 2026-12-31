// 第 15 到 19 轮：首页两层与教学、接力翻译、最少图标、谜题卡片、二维码与词包
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, flipAll, M, target, range, SEED, missSeed, BANK, sleep, BASE, cdp, ev, J, at, down, move, up, tapAt, tap, slot, icon, skipTime, mash, settle, grid, isOpen, title, toastText, shot, open, load, saved, text, screen, go, publish, clueIcons, guess, giveUp, check, audit, type, lay, done3, limit, seconds, pick, ICON17, W17, A17, few, R18, box, actions, picReady, linkIn, use } from './kit.mjs';

for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${V} 不点格子也能放：四下拼好两组；拖动换组、对调，拖出去不动，点按仍是移除`, async () => {
    await tap(icon('animal')); await settle(); await tap(icon('bw')); await tap('#tabs button:nth-child(1)'); await tap(icon('plant')); await settle(); await tap('#tabs button:nth-child(3)'); await tap(icon('slim'));
    assert.equal(await grid(), 'animal,bw,,|plant,slim,,|,,,');
    const drag = async (a, b, hold) => { const p = await at(slot(...a)), q = Array.isArray(b) ? await at(slot(...b)) : b; await down(p); for (let i = 1; i <= 5; i++) await move({ x: p.x + (q.x - p.x) * i / 5, y: p.y + (q.y - p.y) * i / 5 }); if (hold) await hold(); await up(); await sleep(60); };
    await drag([1, 1], [0, 2], async () => { assert.equal(await ev(`document.querySelectorAll('.ghost,.slot.over').length`), 2); await shot(`${w}-drag`); }); assert.equal(await grid(), 'animal,bw,slim,|plant,,,|,,,'); assert.equal(await isOpen(), false);
    await tap('#undo'); assert.equal(await grid(), 'animal,bw,,|plant,slim,,|,,,');
    await drag([0, 1], [1, 1]); assert.equal(await grid(), 'animal,slim,,|plant,bw,,|,,,'); await drag([0, 0], [1, 0]); assert.equal(await grid(), 'plant,slim,,|animal,bw,,|,,,');
    await drag([0, 0], [1, 2]); assert.match(await toastText(), /只能拖到物类格/); await drag([0, 1], { x: w / 2, y: h - 20 }); assert.equal(await grid(), 'plant,slim,,|animal,bw,,|,,,'); assert.equal(await ev(`document.querySelectorAll('.ghost,.slot.over').length`), 0);
    await tap(slot(0, 1)); assert.equal(await grid(), 'plant,,,|animal,bw,,|,,,'); await audit('拖动后');
  });
  await check(`${V} 找图标：按意思查、点一下放进去；没写字时列出最近发布过的；默契挑战不记`, async () => {
    await tap('#find'); await settle(); await audit('找图标空'); assert.match(await text('#sheet .fine'), /下次好找/); const q = async t => { await ev(`(()=>{const e=document.getElementById('find-pen');e.value=${J(t)};e.dispatchEvent(new Event('input'))})()`); return ev(`[...document.querySelectorAll('[data-found]')].map(b=>b.dataset.found).join()`); };
    assert.match(await q('冰'), /cold/); assert.match(await q('开心'), /joy/); assert.match(await q('竹子'), /plant/); assert.equal(await q('呜哩'), ''); assert.match(await text('#sheet .fine'), /没找到/);
    await q('狗'); await tap('[data-found=animal]'); assert.equal(await isOpen(), false); assert.equal(await grid(), 'animal,,,|,,,|,,,'); await settle();
    await tap('#find'); await settle(); await q('闪'); await audit('找图标'); await shot(`${w}-find`); await tap('[data-found=twinkle]'); assert.equal(await grid(), 'animal,twinkle,,|,,,|,,,'); await publish(); if (await screen() === 'cover') { await go('#take'); await settle(); await tap('#find'); assert.equal(await ev(`[...document.querySelectorAll('[data-found]')].map(b=>b.dataset.found).join()`), 'animal,twinkle'); }
    await load(SEED, null); await tap('#pair'); await go('#take'); await settle(); await tap(icon('person')); await done3(); assert.deepEqual((await saved('record')).used, []);
  });
  await check(`${V} 进阶：候选词是相像的六个；猜错指出最容易误会的图标；结算有亮点，进出存档一致`, async () => {
    const seed = range.find(s => M.plan(s)[0].target === '熊猫' && M.plan(s, undefined, 'all', true)[0].words.join() !== M.plan(s)[0].words.join()), q = M.plan(seed, undefined, 'all', true)[0], rival = q.words.find(x => x !== '熊猫');
    await load(seed, null); await tap('#levels [data-level=hard]'); assert.match(await text('#level-text'), /候选词更像.*3、5、8/); await tap('#duo'); await go('#take');
    assert.equal(await ev(`[...document.querySelectorAll('#words li')].map(b=>b.textContent).join()`), q.words.join()); await settle(); await audit('进阶候选'); await shot(`${w}-close`);
    await tap(icon('animal')); await settle(); await tap(icon('bw')); await publish(); await go('#take'); await settle(); await audit('进阶猜词'); await guess(rival); await open(seed); await go('#take'); await settle(); await tap('#tabs button:nth-child(1)'); await tap(icon('plant')); await publish(); await go('#take'); await guess('熊猫');
    for (let i = 1; i < 6; i++) { await go('#go'); await go('#take'); await giveUp(); } await go('#go'); assert.match(await text('#oops'), new RegExp(`第 1 题，「熊猫」被猜成「${rival}」`)); assert.match(await text('.facts'), /11%默契度0\/6一次就中3 个最少图标/); await settle(); await audit('亮点'); await shot(`${w}-facts`);
    await go('#share'); assert.match(await ev(`document.querySelector('#sheet textarea').value`), /six=close-/);
  });
}
await check('最容易误会的图标：AI 局猜错时写在算分表上方', async () => {
  const seed = missSeed([['animal', 'stripe']]); await load(seed); await tap(icon('animal')); await settle(); await tap(icon('stripe')); await publish(); assert.equal(await screen(), 'cover');
  assert.match(await text('.trip'), /最容易误会的是第 1 组「条纹」：「(斑马|老虎)」\+2，「熊猫」−1/); await settle(); await audit('误会'); await shot('320-trip');
});
await check('宽屏 1920×1080：首页三栏、结算放宽，图标有悬停词义', async () => {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  try {
    await load(SEED, null); assert.ok(await ev(`document.getElementById('home').clientWidth>=800`)); await audit('宽屏首页'); await shot('1920-home');
    const click = sel => ev(`document.querySelector(${J(sel)}).click()`); await click('#who [data-who="1"]'); await audit('宽屏单人'); await shot('1920-solo'); await click('#solo'); await audit('宽屏出题'); await shot('1920-edit');
    if (await ev(`matchMedia('(hover: hover)').matches`)) assert.match(await ev(`document.querySelector('#grid button').title`), /生物/); await click('#menu'); await click('#sheet-actions button:nth-child(2)'); await click('#sheet-actions button:last-child'); await audit('宽屏结算'); await shot('1920-done');
  } finally { await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); }
});
await check('快速操作：默契挑战和自由出题也直接接手；关掉后恢复遮屏', async () => {
  const on = () => ev(`(()=>{const r=JSON.parse(localStorage.getItem('tubiao-fanyishe:record'))||{};r.quick=true;localStorage.setItem('tubiao-fanyishe:record',JSON.stringify(r))})()`);
  await load(SEED, null); await on(); await open(); await tap('#pair'); await go('#take'); await settle(); await giveUp(); assert.match(await text('#go'), /^我是乙，先配下一题甲请先别看屏幕$/); await go('#go'); assert.equal(await screen(), 'edit');
  await settle(); await giveUp(); await go('#menu'); await go('#quick'); assert.equal(await text('#go'), '下一题'); await go('#sheet-actions button:first-child'); await go('#go'); assert.equal(await screen(), 'cover');
  await load(SEED, null); await on(); await open(); await tap('#free'); await go('#take'); await giveUp(); assert.match(await text('#go'), /^我是乙，写下一题谜底/); await go('#go'); assert.equal(await screen(), 'write'); await open(); assert.equal(await screen(), 'cover', '刷新后仍要确认接手');
});
await check('原题重玩：谜底不变，AI 的线索换一种，刷新后不变', async () => {
  const seed = range.find(s => { const v = k => { const st = M.create({ id: 'x', mode: 'solo', seed: s, take: k }), a = M.view(st, 'author'), r = M.act(st, { id: a.id, seq: a.seq, seat: 'author', type: 'giveup' }); return JSON.stringify(M.view(M.next(r.state, 0).state, 'guesser').snapshots); }; return v(0) !== v(1); });
  await load(seed); await giveUp(); await go('#go'); const was = await clueIcons(), words = await text('#choices');
  for (let i = 1; i < 6; i++) { await settle(); await giveUp(); await go('#go'); } await go('#again').catch(async () => { await go('#go'); await go('#again'); });
  assert.match(await toastText(), /换一种线索/); await settle(); await giveUp(); await go('#go'); const now = await clueIcons(); assert.equal(await text('#choices'), words); assert.notEqual(now, was);
  await open(seed); assert.equal(await clueIcons(), now);
});
await check('断网后从发布玩到总成绩并重开', async () => {
  await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  try {
    await tap(icon('animal')); await publish(); while (await screen() !== 'done') { await go('#take'); await settle(); await giveUp(); }
    for (let i = 1; i < 6; i++) { await go('#go'); await giveUp(); }
    await go('#go'); assert.equal(await screen(), 'final'); await go('#again'); assert.equal(await text('#target'), '熊猫');
  }
  finally { await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); }
});
// —— 第 16 轮：接力翻译、默契词典 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const V = `${w}×${h}`, html = () => ev(`document.documentElement.outerHTML+[...document.querySelectorAll('input')].map(e=>e.value).join()`);
  await check(`${V} 接力翻译：三人整局，各棒只看得到该看的，揭晓标出变样，刷新不丢，收场后看全部`, async () => {
    await load(SEED, null); await tap('#who [data-who="3"]'); await audit('聚会两种玩法'); await shot(`${w}-relay-home`); await tap('#relay'); await settle(); await audit('接力选人数'); await shot(`${w}-relay-count`);
    await ev(`document.querySelectorAll('.names input')[1].value='<b>花'`); await ev(`document.querySelectorAll('.names input')[1].dispatchEvent(new Event('input'))`); await tap('#sheet-actions button:nth-child(2)');
    assert.match(await text('#cover-title'), /交给甲/); assert.match(await text('#status'), /第 1\/3 条 · 第 1\/4 棒/); await settle(); await audit('接力交接'); await go('#take');
    const first = await ev(`document.getElementById('pen').value`); assert.ok(first, '应先给一个词'); await go('#idea'); assert.notEqual(await ev(`document.getElementById('pen').value`), first); await settle(); await audit('接力起头'); await shot(`${w}-relay-write`);
    await type('#pen', '麻辣火锅'); await go('#written'); assert.equal(await screen(), 'edit'); assert.equal(await text('#target'), '麻辣火锅'); assert.match(await text('#free-hint'), /下一棒<b>花只看得到图标/); await settle(); await audit('接力配图'); await shot(`${w}-relay-edit`);
    await lay('food', 'red', 'hot'); await publish(); assert.match(await text('#cover-title'), /交给<b>花/); assert.ok(!(await html()).includes('火锅'), '交接页残留词'); await open(); assert.equal(await screen(), 'cover'); await go('#take');
    assert.equal(await screen(), 'guess'); assert.equal(await clueIcons(), 'food,red,hot'); assert.ok(!(await html()).includes('火锅'), '写词页残留词'); await settle(); await audit('看图写词'); await shot(`${w}-relay-tell`);
    await tap('#confirm'); assert.match(await toastText(), /先写一个词/); await type('#answer', '辣椒'); assert.match(await text('#confirm'), /传下去/); await tap('#confirm');
    assert.match(await text('#cover-title'), /交给丙/); assert.ok(!(await html()).includes('辣椒')); await go('#take'); assert.equal(await text('#target'), '辣椒'); assert.equal(await grid(), ',,,|,,,|,,,'); assert.ok(!(await html()).includes('火锅'), '后面的棒看得到原词'); assert.equal(await ev(`document.getElementById('rewrite').hidden`), true);
    await lay('plant', 'red'); await publish(); assert.match(await text('#cover-text'), /转了一圈又回到你手里/); await go('#take'); assert.match(await text('#reply-hint'), /最后一棒/); await type('#answer', '辣椒'); assert.match(await text('#confirm'), /揭晓/); await tap('#confirm');
    assert.equal(await screen(), 'done'); const led = () => text('#ledger'); assert.equal(await text('#done-title'), '传完了，一棒一棒翻开'); assert.match(await text('#go'), /翻开：<b>花看成了什么/); assert.match(await led(), /麻辣火锅/); assert.ok(!(await led()).includes('辣椒')); await settle(); await audit('还没翻开'); await shot(`${w}-flip-0`);
    await mash(await at('#go')); assert.match(await led(), /<b>花看成辣椒变了[^]*给「辣椒」配图/); assert.ok(!(await led()).includes('甲看成'), '连点只翻一棒'); assert.match(await text('#go'), /翻开：甲看成了什么/); await settle(); await audit('翻开一棒'); await shot(`${w}-flip-1`); await go('#go'); await settle();
    assert.equal(await text('#done-title'), '「麻辣火锅」传成了「辣椒」'); assert.match(await text('#ledger'), /<b>花看成辣椒变了[^]*甲看成辣椒✓ 没变/); assert.match(await text('#ledger'), /聊一聊/); await settle(); await audit('接力揭晓'); await shot(`${w}-relay-done`);
    assert.match(await text('#go'), /下一条，由<b>花起头/); await go('#go'); await go('#take'); await go('#written'); await go('#menu'); await settle(); await audit('接力菜单'); await tap('#sheet-actions button:nth-child(2)'); assert.equal(await title(), '这条不传了？'); await tap('#sheet-actions button:last-child'); assert.equal(await text('#done-title'), '这条没传完');
    await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); assert.equal(await screen(), 'final'); assert.equal(await ev(`document.querySelectorAll('#board .chain').length`), 2); assert.match(await text('#board'), /麻辣火锅 → 辣椒 → 辣椒/); await settle(); await audit('全部接力'); await shot(`${w}-relay-final`);
    await tap('#board .chain'); await settle(); await audit('回看一条'); await tap('#sheet-actions button'); await go('#share'); const msg = await ev(`document.querySelector('#sheet textarea').value`); assert.match(msg, /^图标翻译社 · 接力翻译\n麻辣火锅 → 辣椒 → 辣椒\n/); assert.ok(!msg.includes('six=')); await settle(); await audit('接力分享'); await tap('#sheet-actions button');
    await go('#home-go'); await settle(); await audit('接力后的首页'); await shot(`${w}-relay-last`); assert.match(await text('#home'), /接力翻译/);
  });
  await check(`${V} 默契词典：两人猜中后列进档案，换图标和词，不溢出`, async () => {
    await load(SEED, 'duo'); await lay('animal', 'bw'); await tap(slot(1, 0)); await lay('plant', 'slim'); await publish(); await go('#take'); await guess('熊猫'); assert.equal(await screen(), 'done');
    for (let i = 1; i < 6; i++) { await go('#go'); await go('#take'); await giveUp(); }
    await go('#go'); assert.equal(await screen(), 'final'); await go('#home-go'); await go('#profile-go'); assert.match(await text('#profile'), /默契词典/); assert.equal(await ev(`[...document.querySelectorAll('.lex li')].map(e=>e.textContent).sort().join('|')`), '细长熊猫|黑白熊猫'); await settle(); await audit('默契词典'); await shot(`${w}-lexicon`);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('接力翻译限时：到点自动传下去，没放图标就收场；宽屏不出屏', async () => {
  await limit(3); await tap('#relay'); await go('#sheet-actions button:nth-child(3)'); await go('#take'); await go('#written'); await lay('food', 'red'); await skipTime(31000); assert.equal(await screen(), 'cover'); assert.match(await toastText(), /已按放好的图标发布/);
  await go('#take'); await type('#answer', '草莓'); await tap('#confirm'); await go('#take'); assert.ok(await seconds() >= 28, '下一棒重新计时'); await skipTime(31000); assert.equal(await screen(), 'done'); assert.match(await text('#ledger'), /没赶上限时/);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  try { await go('#go'); await go('#take'); await settle(); await audit('宽屏起头'); await go('#written'); await lay('food', 'red'); await publish(); await go('#take'); await settle(); await audit('宽屏写词'); await shot('1280-relay-tell'); }
  finally { await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); }
});
// —— 第 17 轮：接力的「意思一样」、最少图标 ——
const duet = i => A17.duets(few[i].target, few[i].words).find(s => !s[1]).at(0).attrs[0]; // 一个属性就说清的图标
const vague = i => { const { target, words } = few[i]; return Object.values(use('icons').ICONS).filter(x => x.kind === 'attr').map(x => x.id).find(id => { const t = A17.guess({ seed: 1, words, guesses: [], snapshots: [[{ no: 1, cls: W17[target].cls, attrs: [id] }]] }).tied; return t.length > 1 && t.length < 6; }); }; // 几个词分不清的
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const V = `${w}×${h}`;
  await check(`${V} 接力揭晓：意思一样的词点一下算没变，能改回，刷新不丢，回看里也能点`, async () => {
    await load(SEED, null); await tap('#relay'); await go('#sheet-actions button:nth-child(2)'); await go('#take'); await type('#pen', '脚踏车'); await go('#written'); await lay('vehicle', 'round'); await publish(); await go('#take'); await type('#answer', '自行车'); await tap('#confirm');
    await go('#take'); await lay('vehicle', 'slow'); await publish(); await go('#take'); await type('#answer', '自行车'); await tap('#confirm'); await flipAll();
    assert.equal(await text('#done-title'), '「脚踏车」传成了「自行车」'); assert.equal(await ev(`document.querySelectorAll('.same-btn').length`), 1, '字面相同的不用标'); await settle(); await tap('.same-btn'); assert.equal(await text('#done-title'), '「脚踏车」的意思没变'); assert.match(await text('#ledger'), /自行车✓ 意思一样/); assert.doesNotMatch(await text('#ledger'), /聊一聊/); assert.equal(await ev(`document.activeElement.dataset.leg`), '0'); await audit('标成意思一样'); await shot(`${w}-same`);
    await open(); assert.equal(await text('#done-title'), '「脚踏车」的意思没变'); await go('.same-btn'); assert.equal(await text('#done-title'), '「脚踏车」传成了「自行车」');
    await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); assert.match(await text('#final-text'), /点一条/); assert.match(await text('#recap'), /0\/1/); await go('#board .chain'); await go('#sheet .same-btn'); assert.equal(await title(), '第 1 条：意思没变'); await audit('回看里标'); await tap('#sheet-actions button'); assert.match(await text('#recap'), /1\/1/); assert.match(await text('#board .chain'), /意思没变/); await open(); assert.equal(await text('#done-title'), '「脚踏车」的意思没变');
  });
  await check(`${V} 最少图标：物类放好，分不清就不猜，说清就一次中，列出别的说法，整局有成绩和链接`, async () => {
    await load(SEED, null); await tap('#who [data-who="1"]'); await settle(); await audit('单人页'); await shot(`${w}-few-home`); await tap('#few'); assert.equal(await screen(), 'edit'); assert.equal(await text('#target'), few[0].target); assert.equal(await grid(), `${W17[few[0].target].cls},,,|,,,|,,,`); await settle(); await audit('最少图标出题'); await shot(`${w}-few-edit`);
    const pick = async id => { await tap(`#tabs button:nth-child(${['class', 'color', 'shape', 'sense', 'move', 'scene'].indexOf(ICON17[id].cat) + 1})`); await settle(); await tap(icon(id)); };
    await pick(vague(0)); assert.match(await text('#check'), /2\/2/); await pick(vague(0) === 'red' ? 'blue' : 'red'); assert.match(await toastText(), /最多/); await publish();
    assert.equal(await screen(), 'cover'); assert.equal(await text('#cover-title'), 'AI 分不清，没有猜'); assert.match(await text('#cover-why'), /同为 \d+ 分，AI 没把握/); assert.ok(!(await ev(`document.body.innerText`)).includes('none')); await settle(); await audit('AI 分不清'); await shot(`${w}-few-unsure`); await open(); assert.equal(await screen(), 'cover'); await go('#take');
    assert.equal(await grid(), `${W17[few[0].target].cls},,,|,,,|,,,`); await settle(); await pick(duet(0)); await publish(); assert.equal(await text('#done-title'), 'AI 猜中了，得 2 分'); assert.match(await text('#ledger'), /AI 分不清，没有猜/); assert.doesNotMatch(await text('#ledger'), /none|教给它/); await settle(); await audit('最少图标结算'); await shot(`${w}-few-done`);
    for (let i = 1; i < 6; i++) { await go('#go'); await settle(); await pick(duet(i)); await publish(); assert.equal(await text('#done-title'), 'AI 猜中了，得 3 分'); }
    await go('#go'); assert.match(await text('#final-title'), /过关：17 \/ 18/); assert.match(await text('#recap'), /5\/6/); assert.match(await text('#recap'), /1 次/); await settle(); await audit('最少图标总成绩'); await shot(`${w}-few-final`);
    await tap('#board > button'); await settle(); await audit('回看最少图标'); await tap('#sheet-actions button'); await go('#share'); const msg = await ev(`document.querySelector('#sheet textarea').value`); assert.match(msg, new RegExp(`six=few-${BANK}-${SEED}`)); assert.doesNotMatch(msg, /标准/); await tap('#sheet-actions button');
    await go('#home-go'); await tap('#who [data-who="1"]'); assert.match(await text('#few-text'), /最好 17 分/); await settle(); await audit('单人页有成绩'); assert.equal(await ev(`JSON.parse(localStorage.getItem('tubiao-fanyishe:record')).log.length`), 0, '不进档案');
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('最少图标：朋友的链接只给这一种玩法，六题相同；宽屏不出屏', async () => {
  await load(SEED, null); await cdp('Page.navigate', { url: `${BASE}?six=few-${BANK}-${SEED}` }); await sleep(1200); await audit('最少图标受邀'); await shot('320-few-invite'); assert.equal(await ev(`[...document.querySelectorAll('.modes button')].filter(b=>b.offsetParent).map(b=>b.id).join()`), 'few'); assert.match(await text('#home-text'), /只能用两个图标/);
  await tapAt(await at('#few')); assert.equal(await text('#target'), few[0].target); await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  try { await settle(); await audit('宽屏最少图标'); await shot('1280-few'); } finally { await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); }
});
// —— 第 18 轮：谜题卡片、我的词 ——
const riddleAt = async code => { await ev('window.__old=1'); await cdp('Page.navigate', { url: `${BASE}?ask=${code}` }); for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`!window.__old&&document.readyState==='complete'&&!!document.querySelector('#grid button')`).catch(() => false)) break; } await settle(); };
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const V = `${w}×${h}`;
  await check(`${V} 谜题卡片：写词配图，做成图片和链接；朋友打开猜错、看谜底、认定同义，回复不含谜底`, async () => {
    await load(SEED, null); await tap('#card'); assert.equal(await screen(), 'write'); await settle(); await audit('卡片写词'); await type('#pen', '糖葫芦串'); await tap('#topics button:nth-child(2)'); await go('#written'); assert.equal(await screen(), 'edit'); assert.match(await text('#free-hint'), /朋友会知道：吃喝，4 个字/); assert.match(await text('#status'), /谜题卡片 · 配图标/);
    await lay('food', 'red', 'round'); await open(); assert.equal(await screen(), 'edit'); assert.equal(await grid(), 'food,red,round,|,,,|,,,'); await settle(); await audit('卡片配图'); await shot(`${w}-card-edit`); await go('#menu'); assert.equal(await actions(), '关闭,回首页'); await tap('#sheet-actions button');
    await tap('#check'); assert.equal(await title(), '做成谜题卡片？'); await tap('#sheet-actions button:last-child'); assert.equal(await text('#done-title'), '谜题做好了'); await settle(); await audit('卡片做好'); await shot(`${w}-card-done`); await open(); assert.equal(await screen(), 'done');
    await go('.ask-btn'); await picReady(); await settle(); await audit('发给朋友猜'); await shot(`${w}-card-share`); const msg = await box(), code = /\?ask=([\w-]+)$/.exec(msg)[1]; assert.ok(!msg.includes('糖葫芦')); assert.match(msg, /食物，红色，圆形\n吃喝，4 个字/); assert.equal(R18.decode(code).target, '糖葫芦串');
    await tap('#sheet-actions button'); await go('#home-go').catch(async () => { await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); }); await settle(); await audit('做完卡片的首页'); assert.match(await text('#resume'), /看做好的谜题/); assert.match(await text('#last'), /谜题卡片/);
    await riddleAt(code); assert.equal(await title(), '朋友出了一道图标谜题'); assert.ok(!(await ev(`document.documentElement.outerHTML`)).includes('糖葫芦')); await audit('收到谜题'); await shot(`${w}-riddle`);
    const say = async t => { await type('#riddle-pen', t); await go('#sheet-actions button:last-child'); }; await go('#sheet-actions button:last-child'); assert.match(await text('#riddle-say'), /先写/); await say('山楂'); assert.match(await text('#riddle-say'), /不是「山楂」.*还能猜 2 次/); await say('冰糖葫芦'); await go('#sheet-actions button:first-child');
    assert.equal(await title(), '谜底是「糖葫芦串」'); assert.ok(!(await ev('location.href')).includes('ask=')); await audit('谜题揭晓'); await shot(`${w}-riddle-open`); await go('.rkeys button:nth-child(2)'); assert.equal(await title(), '猜中了，是「糖葫芦串」'); assert.match(await text('#riddle-say'), /第 2 次/);
    await go('#sheet-actions button:nth-child(2)'); assert.match(await box(), /我第 2 次就猜中了/); assert.ok(!(await box()).includes('糖葫芦')); await tap('#sheet-actions button'); assert.equal(await screen(), 'home'); assert.equal(await ev(`document.getElementById('riddle').hidden`), true);
  });
  await check(`${V} 把打完的一题发给朋友猜：六个候选词，关掉后首页还能接着猜，猜中后自己也出一道`, async () => {
    await load(SEED, 'duo'); await lay('animal', 'bw'); await publish(); await go('#take'); await guess('熊猫'); await settle(); await audit('结算里的发给朋友'); await shot(`${w}-ask`); await go('.ask-btn'); await picReady(); await shot(`${w}-ask-share`); const msg = await box(), code = /ask=([\w-]+)$/.exec(msg)[1]; assert.match(msg, /六个词里.*斑马/); assert.deepEqual(R18.decode(code).words, M.plan(SEED)[0].words);
    await riddleAt(code); await audit('六选一'); await shot(`${w}-riddle-six`); await tap('#riddle-box [data-word=斑马]'); assert.match(await text('#riddle-say'), /不是「斑马」。还能猜 2 次/); await tapAt({ x: w / 2, y: 8 }); assert.equal(await isOpen(), false); await settle(); await audit('有谜题的首页'); await shot(`${w}-riddle-home`); assert.match(await text('#resume'), /继续两人局/);
    await go('#riddle'); assert.equal(await ev(`document.querySelector('#riddle-box [data-word=斑马]').getAttribute('aria-disabled')`), 'true', '重开后接着猜'); await go('#riddle-box [data-word=熊猫]'); assert.equal(await title(), '猜中了，是「熊猫」'); await settle(); await audit('六选一猜中'); await go('#sheet-actions button:last-child'); assert.equal(await title(), '开始新的一局？'); await go('#sheet-actions button:last-child'); assert.equal(await screen(), 'write'); assert.match(await text('#status'), /谜题卡片/);
  });
  await check(`${V} 我的词：写一包，重名和空包有提示，出题时能抽，范围告诉对方，改名删除后不出错`, async () => {
    await load(SEED, null); await tap('#who [data-who="2"]'); await settle(); await audit('双人页带我的词'); await shot(`${w}-packs-home`); await tap('#packs'); await go('#sheet-actions button:last-child'); await settle(); await audit('新写一包'); await go('#pack-save'); assert.match(await text('#sheet .fine'), /起个名字/);
    await type('#pack-name', '<i>'); await type('#pack-words', '老王、小李\n一二三四五六七八九十一'); assert.match(await text('#sheet .fine'), /收下 2 个词，1 个超过 10 个字/); await shot(`${w}-pack-edit`); await go('#pack-save'); assert.equal(await title(), '我的词'); assert.match(await text('#sheet .decks'), /<i>2 个词：老王、小李/); await settle(); await audit('词包列表'); await tap('#sheet-actions button'); assert.match(await text('#packs'), /1 包/);
    for (const n of ['二包名字', '三包名字', '四包名字']) { if (!(await isOpen())) await go('#packs'); await go('#sheet-actions button:last-child'); await type('#pack-name', n); await type('#pack-words', '词'); await go('#pack-save'); } assert.equal(await actions(), '关闭'); await settle(); await audit('四包'); await tap('#sheet-actions button');
    await tap('#free'); await go('#take'); await settle(); await audit('写谜底带词包'); await tap('#topics button:nth-child(9)'); await shot(`${w}-packs-write`); await go('#idea'); assert.match(await ev(`document.getElementById('pen').value`), /^(老王|小李)$/); await go('#written'); assert.match(await text('#free-hint'), /对方会知道：<i>，2 个字/); await lay('person', 'old'); await publish(); await open(); await go('#take'); assert.match(await text('#reply-hint'), /提示：<i>，2 个字/);
    await go('#menu'); await tap('#sheet-actions button:nth-child(3)'); await tap('#who [data-who="2"]'); await go('#packs'); await go('[data-pack="0"]'); await go('#sheet-actions button:nth-child(2)'); await go('#sheet-actions button:last-child'); assert.doesNotMatch(await text('#sheet .decks'), /老王/); await tap('#sheet-actions button'); assert.equal((await saved('record')).packs.length, 3);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('谜题链接不完整时说明；三组八图标的谜题在小屏放得下；每日挑战不给发', async () => {
  await load(SEED, null); await riddleAt('abc'); assert.match(await toastText(), /链接不完整/); assert.equal(await isOpen(), false);
  await riddleAt(R18.encode({ target: '一二三四五六七八九十', topic: '吃喝', words: [], snapshot: [{ no: 1, cls: 'food', attrs: ['red', 'hot', 'round'] }, { no: 2, cls: 'plant', attrs: ['slim'], rel: 'from' }, { no: 3, cls: 'person', attrs: [] }] })); await audit('满图标谜题'); await shot('320-riddle-full');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 300, deviceScaleFactor: 2, mobile: true }); await at('#riddle-pen'); await at('#sheet-actions button:last-child'); await shot('320-riddle-keyboard'); await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
  await load(SEED, null); await tap('#daily'); await go('#sheet-actions button:last-child'); await lay('animal', 'bw').catch(() => {}); await publish(); while (await screen() !== 'done') { await go('#take'); await settle(); await giveUp(); } assert.equal(await ev(`document.querySelectorAll('.ask-btn').length`), 0);
});
// —— 第 19 轮：二维码、谜题连成一组、词包发给朋友 ——
const QR19 = use('qr'), K19 = use('packs');
const giftAt = async code => { await ev('window.__old=1'); await cdp('Page.navigate', { url: `${BASE}?pack=${code}` }); for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`!window.__old&&document.readyState==='complete'&&!!document.querySelector('#grid button')`).catch(() => false)) break; } await settle(); };
/* 从画好的图片里逐格取色，应和链接算出的二维码一模一样；left、fromBottom 是二维码在图里的位置 */
const scan = async (sel, link, px, left, fromBottom, name) => {
  const want = QR19.encode(link); if (!px) px = Math.max(4, Math.floor(300 / QR19.side(want, 1)));
  const got = await ev(`(()=>{const i=document.querySelector(${J(sel)}),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const g=c.getContext('2d');g.drawImage(i,0,0);const n=${want.length},px=${px},top=c.height-${fromBottom}-(n+8)*px;return Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>+(g.getImageData(${left}+(x+4.5)*px,top+(y+4.5)*px,1,1).data[0]<128)).join('')).join()})()`);
  assert.equal(got, want.map(r => r.join('')).join(), '图里的二维码和链接对不上');
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, name + '.txt'), link + '\n' + await ev(`document.querySelector(${J(sel)}).src`));
};
const make19 = async (word, ...ids) => { await settle(); await type('#pen', word); await go('#written'); await lay(...ids); await tap('#check'); await tap('#sheet-actions button:last-child'); assert.equal(await text('#done-title'), '谜题做好了'); };
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const V = `${w}×${h}`;
  await check(`${V} 谜题连成一组：攒三道，重复有提示，拿掉一道，刷新还在，发出去的图带二维码`, async () => {
    await load(SEED, null); await tap('#card'); await make19('糖葫芦', 'food', 'red'); await go('.ask-add'); assert.equal(await title(), '攒着的谜题'); assert.match(await text('#bundle-box p'), /「糖葫芦」放进来了。攒够两道/); await settle(); await audit('攒了一道'); await tap('#sheet-actions button:first-child');
    await go('.ask-add'); assert.match(await text('#bundle-box p'), /已经在里面了/); await go('#sheet-actions button:first-child'); await go('#go'); await make19('老师傅', 'person', 'old'); await settle(); await audit('做好页两个按钮'); await shot(`${w}-ask-pair`); await go('.ask-add'); await go('#sheet-actions button:first-child'); await go('#go'); await make19('冰淇淋', 'food', 'cold'); await go('.ask-add'); await settle(); await audit('攒了三道'); await shot(`${w}-bundle`);
    await open(); await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); await go('#who [data-who="1"]'); await settle(); await audit('单人页有攒着的谜题'); await shot(`${w}-bundle-home`); assert.match(await text('#bundle'), /3 道/); assert.ok(!(await ev(`document.getElementById('home').textContent`)).includes('糖葫芦')); await tap('#bundle');
    await go('.brow:nth-child(3) button:last-child'); assert.match(await text('#bundle-box p'), /「老师傅」拿掉了/); assert.equal(await actions(), '关闭,清空,发这一组'); await go('#sheet-actions button:last-child'); await picReady(); await settle(); await audit('发一组'); await shot(`${w}-bundle-send`); const msg = await box(), link = await linkIn(); assert.match(msg, /2 道谜题，先看第 1 道/); assert.ok(!/糖葫芦|冰淇淋/.test(msg)); assert.deepEqual(R18.decodeSet(link.split('ask=')[1]).map(q => q.target), ['糖葫芦', '冰淇淋']); await scan('.card-pic', link, 0, 36, 24, `${w}-qr-set`);
    await tap('#sheet-actions button'); await go('#bundle'); await go('#sheet-actions button:nth-child(2)'); assert.equal(await title(), '清空这一组？'); await go('#sheet-actions button:last-child'); assert.equal(await ev(`document.getElementById('bundle').hidden`), true); assert.deepEqual((await saved('record')).bundle, []);
  });
  await check(`${V} 猜一组：没玩过的朋友打开，逐道猜，刷新接着猜，认定同义，看总成绩并回复`, async () => {
    const six = M.plan(SEED)[0].words, clue = (cls, ...attrs) => [{ no: 1, cls, attrs }], code = R18.encodeSet([{ target: '糖葫芦', topic: '吃喝', words: [], snapshot: clue('food', 'red') }, { target: '熊猫', topic: '不限', words: six, snapshot: clue('animal', 'bw') }, { target: '<b>师傅', topic: '不限', words: [], snapshot: clue('person', 'old') }]);
    await load(SEED, null); await riddleAt(code); assert.equal(await title(), '朋友的谜题 · 第 1/3 道'); assert.ok(!/糖葫芦|熊猫|师傅/.test(await ev(`document.documentElement.outerHTML`))); await audit('一组第 1 道'); await shot(`${w}-set-1`); await type('#riddle-pen', '山楂'); await go('#sheet-actions button:last-child'); await tapAt({ x: w / 2, y: h - 8 }); assert.equal(await isOpen(), false); await settle(); await audit('猜到一半的首页'); assert.match(await text('#riddle'), /接着猜.*第 1\/3 道/);
    await riddleAt(code); assert.match(await text('#riddle-say'), /不是「山楂」.*还能猜 2 次/); await type('#riddle-pen', '糖葫芦'); await go('#sheet-actions button:last-child'); assert.equal(await title(), '猜中了，是「糖葫芦」'); assert.match(await text('#riddle-say'), /第 1\/3 道。第 2 次猜中，得 2 分/); await settle(); await audit('一组揭晓'); await shot(`${w}-set-hit`);
    const next = await at('#sheet-actions button:last-child'); await mash(next); assert.equal(await title(), '朋友的谜题 · 第 2/3 道', '连点不会翻过去'); await settle(); await audit('一组第 2 道'); assert.ok(!(await ev(`document.documentElement.outerHTML`)).includes('师傅')); await tap('#riddle-box [data-word=熊猫]'); await go('#sheet-actions button:last-child');
    await type('#riddle-pen', '老人'); await go('#sheet-actions button:last-child'); await go('#sheet-actions button:first-child'); assert.equal(await title(), '谜底是「<b>师傅」'); await go('.rkeys button'); assert.match(await text('#riddle-say'), /第 1 次猜中，得 3 分/); await riddleAt(code); assert.match(await text('#riddle-say'), /第 3\/3 道。第 1 次猜中/); await go('#sheet-actions button:last-child');
    assert.equal(await title(), '猜完了：8 / 9 分'); assert.ok(!(await ev('location.href')).includes('ask=')); await settle(); await audit('一组总成绩'); await shot(`${w}-set-total`); assert.equal(await ev(`document.querySelectorAll('#riddle-box .brow').length`), 3); assert.equal(await ev(`localStorage.getItem('tubiao-fanyishe:asked')`), null); await go('#sheet-actions button:nth-child(2)'); assert.match(await box(), /3 道图标谜题，我得了 8\/9 分（2 3 3）/); assert.ok(!/糖葫芦|熊猫|师傅/.test(await box())); await tap('#sheet-actions button'); assert.equal(await ev(`document.getElementById('riddle').hidden`), true);
  });
  await check(`${V} 词包发给朋友：保存后给二维码和链接；朋友收下，重名、存满时换掉一包，收过的说明`, async () => {
    await load(SEED, null); await tap('#packs'); await go('#sheet-actions button:last-child'); assert.equal(await ev(`!!document.getElementById('pack-send')`), false); await type('#pack-name', '同事'); await type('#pack-words', '老王、小李、Tom Cat'); await go('#pack-save'); await go('[data-pack="0"]'); await settle(); await audit('改词包'); await shot(`${w}-pack-edit19`); await type('#pack-words', '老王、小李、Tom Cat、阿强'); await go('#pack-send');
    for (let i = 0; i < 40 && !(await ev(`(document.querySelector('.qr-pic')||{}).naturalWidth>1`)); i++) await sleep(50); await settle(); await audit('发词包'); await shot(`${w}-pack-send`); const link = await linkIn(), code = link.split('pack=')[1], pack = { name: '同事', words: ['老王', '小李', 'Tom Cat', '阿强'] }; assert.deepEqual(K19.decode(code), pack); assert.deepEqual((await saved('record')).packs, [pack]); await scan('.qr-pic', link, 8, 0, 0, `${w}-qr-pack`);
    await giftAt(code); assert.match(await text('#sheet-content'), /已经收过了/); await tap('#sheet-actions button'); assert.ok(!(await ev('location.href')).includes('pack='));
    const other = K19.encode({ name: '同事', words: ['<b>甲', '乙'] }); await giftAt(other); assert.equal(await title(), '朋友发来一包词'); assert.match(await text('#sheet-content'), /2 个词：<b>甲、乙/); await audit('收词包重名'); await shot(`${w}-gift-same`); await go('#pack-take'); assert.match(await text('#sheet-content [role=status]'), /已经有一包叫「同事」/); await go('#sheet-actions button:nth-child(2)'); await settle(); await audit('先放着的首页'); await shot(`${w}-gift-home`); await tap('#gift'); await type('#pack-name', '新同事'); assert.equal(await ev(`document.querySelectorAll('[data-swap]').length`), 0); await go('#pack-take'); assert.equal(await title(), '我的词'); assert.equal((await saved('record')).packs.length, 2);
    await ev(`(()=>{const r=JSON.parse(localStorage.getItem('tubiao-fanyishe:record'));r.packs.push({name:'三',words:['一']},{name:'四',words:['一']});localStorage.setItem('tubiao-fanyishe:record',JSON.stringify(r))})()`); await giftAt(K19.encode({ name: '满包', words: Array.from({ length: 60 }, (_, i) => '第' + i + '个词') })); assert.equal(await actions(), '不要,先放着'); await audit('存满时收词包'); await shot(`${w}-gift-full`); await go('[data-swap="2"]'); assert.deepEqual((await saved('record')).packs.map(p => p.name), ['同事', '新同事', '满包', '四']); await tap('#sheet-actions button');
    await giftAt(other); await go('#sheet-actions button:first-child'); assert.equal(await ev(`document.getElementById('gift').hidden`), true); assert.equal((await saved('record')).packs.length, 4);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('没玩过的朋友猜完一道能回复；词包链接坏了有说明；存不了进度时一组也能猜完；五道满内容放得下', async () => {
  await load(SEED, null); await riddleAt(R18.encode({ target: '热狗', topic: '吃喝', words: [], snapshot: [{ no: 1, cls: 'food', attrs: ['hot'] }] })); await type('#riddle-pen', '热狗'); await go('#sheet-actions button:last-child'); await go('#sheet-actions button:nth-child(2)'); assert.match(await box(), /第 1 次就猜中/); await tap('#sheet-actions button'); assert.equal(await ev(`document.getElementById('learn').hidden`), false, '猜完露出新手教学');
  await giftAt('abc'); assert.match(await toastText(), /词包的链接不完整/); assert.equal(await isOpen(), false);
  const full = i => ({ target: '一二三四五六七八九' + i, topic: '吃喝', words: Array.from({ length: 6 }, (_, k) => k === 2 ? '一二三四五六七八九' + i : `甲乙丙丁戊己庚辛${i}${k}`), snapshot: [{ no: 1, cls: 'food', attrs: ['red', 'hot', 'round'] }, { no: 2, cls: 'plant', attrs: ['slim'], rel: 'from' }, { no: 3, cls: 'person', attrs: [] }] });
  const code = R18.encodeSet([0, 1, 2, 3, 4].map(full)), { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `Storage.prototype.setItem=()=>{throw new Error('满')}` });
  try { await riddleAt(code); for (let i = 0; i < 5; i++) { await audit(`满内容第 ${i + 1} 道`); if (!i) await shot('320-set-full'); await go('#sheet-actions button:first-child'); await go('#sheet-actions button:last-child'); await settle(); } assert.equal(await title(), '猜完了：0 / 15 分'); await audit('五道总成绩'); await shot('320-set-total5'); } finally { await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier }); }
});
