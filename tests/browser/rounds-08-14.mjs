// 第 8 到 14 轮：自由出题、离线、默契挑战、聚会、限时、每日挑战、题包、认图标
import assert from 'node:assert/strict';
import { M, C, S, target, SEED, missSeed, BANK, FILES, sleep, BASE, cdp, ev, J, tapAt, tap, slot, icon, skipTime, settle, grid, isOpen, title, toastText, shot, open, load, saved, text, screen, go, publish, clueIcons, guess, giveUp, check, audit, background, visit, type, clue1, lay, done3, limit, seconds, pick, lesson, few, use, stopServer } from './kit.mjs';

// —— 第 8 轮：自由出题、极简、离线重开 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 自由出题整局：写谜底、判错、判对、直接猜中、放弃，总成绩与战绩`, async () => {
    await load(SEED, null); await tap('#levels [data-level=mini]'); await audit('首页极简'); await shot(`${w}-home8`); await tap('#levels [data-level=normal]'); await tap('#free');
    assert.match(await text('#cover-title'), /交给甲/); await go('#take'); assert.equal(await screen(), 'write'); await audit('写谜底');
    await go('#written'); assert.match(await toastText(), /先写一个词/);
    await tap('#topics button:nth-child(4)'); await tap('#idea'); assert.equal((await ev(`document.getElementById('pen').value`)).length, 4, '成语'); await shot(`${w}-write`);
    await type('#pen', '<b>麻辣火锅'); await tap('#topics button:nth-child(2)'); await go('#written');
    assert.equal(await screen(), 'edit'); assert.equal(await text('#target'), '<b>麻辣火锅'); await audit('自由编辑'); await shot(`${w}-free-edit`);
    await go('#rewrite'); assert.equal(await screen(), 'write'); await type('#pen', '麻辣大火锅加双份肉丸'); await go('#written'); await settle(); await audit('长谜底'); await shot(`${w}-free-long`);
    await go('#rewrite'); await type('#pen', '<i>火锅'); await go('#written');
    await clue1(); assert.equal(await screen(), 'cover'); assert.equal(await ev(`document.documentElement.outerHTML.includes('火锅')||document.getElementById('pen').value!==''`), false, '交接页残留谜底');
    await go('#take'); await settle(); await audit('写答案'); assert.match(await text('#reply-hint'), /吃喝，3 个字/); await shot(`${w}-free-guess`);
    await tap('#confirm'); assert.match(await toastText(), /先写下答案/);
    await type('#answer', '<img src=x onerror=console.error(1)>'); await tap('#confirm'); assert.match(await toastText(), /最多 10 个字/);
    await type('#answer', '<b>烤肉'); await tap('#confirm'); assert.match(await text('#cover-text'), /<b>烤肉.*请甲来判/);
    await open(); assert.equal(await screen(), 'cover'); await go('#take'); assert.equal(await screen(), 'judge'); assert.match(await text('#judge-target'), /<i>火锅/); await settle(); await audit('判定'); await shot(`${w}-judge`);
    await tap('#judge-no'); assert.equal(await screen(), 'edit', '判错后同一人直接改'); await settle(); await audit('自由回编'); assert.match(await text('#free-hint'), /不是：<b>烤肉/); assert.match(await text('#hint'), /和上一版还一样/); assert.equal(await ev(`document.getElementById('rewrite').hidden`), true);
    await tap('#tabs button:nth-child(4)'); await tap(icon('hot')); await publish(); await go('#take'); await type('#answer', '涮锅'); await tap('#confirm'); await go('#take'); await go('#judge-yes');
    assert.match(await text('#done-title'), /得 2 分/); assert.match(await text('#ledger'), /谜底是 <i>火锅.*出题者判对/); await settle(); await audit('自由结算'); await shot(`${w}-free-done`);
    await go('#go'); assert.match(await text('#cover-title'), /交给乙/); await go('#take'); await type('#pen', 'KTV'); await go('#written'); await clue1(); await go('#take'); await type('#answer', 'ktv'); await tap('#confirm'); assert.match(await text('#done-title'), /得 3 分/);
    for (let i = 2; i < 6; i++) { await go('#go'); await go('#take'); await giveUp(); assert.match(await text('#ledger'), /没有写谜底.*[甲乙]放弃/); }
    await go('#go'); assert.match(await text('#final-title'), /没过关：5 \/ 18/); await settle(); await audit('自由总成绩'); await shot(`${w}-free-final`);
    assert.equal(await ev(`document.getElementById('again').hidden`), true); if (h === 568) assert.equal(await ev(`(()=>{const b=document.getElementById('board').getBoundingClientRect(),x=[...document.querySelectorAll('#board button')].pop().getBoundingClientRect();return x.bottom<=b.bottom+1})()`), true, '六题应一屏看全');
    await go('#share'); const msg = await ev(`document.querySelector('#sheet textarea').value`); assert.match(msg, /自由出题 · 标准\n5\/18/); assert.ok(!/six=|火锅|KTV/.test(msg)); await tap('#sheet-actions button');
    await go('#fresh'); await go('#take'); assert.equal(await screen(), 'write');
  });
  await check(`${w}×${h} 极简：四题结束，8 分过关，链接仍是极简`, async () => {
    await load(SEED, null); await tap('#levels [data-level=mini]'); assert.match(await text('#level-text'), /三个图标/); assert.match(await text('#home-text'), /四题.*满分 12，拿到 8 分/); await tap('#solo');
    for (let i = 0; i < 4; i++) { await settle(); assert.match(await text('#status'), new RegExp(`第 ${i + 1}/4 题`)); if (await screen() === 'edit') { assert.match(await text('#check'), /\/3$/); await giveUp(); } else await guess(target(SEED, i)); await go('#go'); }
    assert.match(await text('#final-title'), /没过关：6 \/ 12/); assert.match(await text('#final-text'), /差 2 分/); await settle(); await audit('极简总成绩');
    await go('#share'); assert.match(await ev(`document.querySelector('#sheet textarea').value`), new RegExp(`同样四题[^]*six=mini-${BANK}-`)); await tap('#sheet-actions button');
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('自由出题：切后台遮屏，正在写的谜底还在；没改谜底时草稿保留', async () => {
  await load(SEED, 'free'); await go('#take'); await type('#pen', '灯塔'); await background(); assert.equal(await screen(), 'cover');
  await go('#take'); assert.equal(await ev(`document.getElementById('pen').value`), '灯塔'); await go('#written'); await settle(); await tap(icon('place')); await go('#rewrite'); await go('#written'); assert.equal(await grid(), 'place,,,|,,,|,,,');
  await open(); await go('#take'); assert.equal(await text('#target'), '灯塔'); assert.equal(await grid(), 'place,,,|,,,|,,,');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  try { await audit('宽屏自由出题'); await shot('1280-free-edit'); await settle(); await publish(); await go('#take'); await audit('宽屏自由猜题'); await shot('1280-free-guess'); }
  finally { await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); }
});
// —— 第 9 轮：关系图标、默契挑战、软键盘 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 默契挑战整局：先后配图、互不可见、揭晓对照、总成绩与战绩`, async () => {
    const words = M.pairPlan(SEED).map(q => q.target);
    await load(SEED, null); await audit('首页'); await shot(`${w}-home9`); await tap('#pair'); assert.match(await text('#cover-title'), /交给甲/); await settle(); await audit('默契交接');
    await go('#take'); assert.equal(await text('#target'), words[0]); assert.equal(await ev(`[...document.querySelectorAll('.rel')].every(b=>!b.offsetParent)`), true); await lay('person', 'love', 'secret'); await settle(); await audit('配图'); await shot(`${w}-pair-edit`);
    await tap('#check'); await settle(); await audit('配图预览'); await tap('#sheet-actions button:last-child');
    assert.match(await text('#cover-title'), /交给乙/); assert.equal(await ev(`!!document.querySelector('#slots [data-icon],#sheet figure')||document.getElementById('app').innerHTML.includes('秘密')`), false, '交接页留着先配的图标');
    await open(); assert.equal(await screen(), 'cover'); await go('#take'); assert.equal(await grid(), ',,,|,,,|,,,'); await lay('person'); await background(); await go('#take'); assert.equal(await grid(), 'person,,,|,,,|,,,', '切后台后草稿还在');
    await lay('love', 'red'); await done3(); assert.match(await text('#done-title'), /对上 2 个/); assert.equal(await ev(`document.querySelectorAll('#ledger .same').length`), 4); assert.match(await text('#ledger'), /甲为什么选「秘密」？乙为什么选「红色」？/); await settle(); await audit('揭晓'); await shot(`${w}-pair-done`);
    await go('#go'); assert.match(await text('#cover-title'), /交给乙/); await go('#take'); await lay('person'); await done3(); await go('#take'); await lay('feel'); await done3(); assert.match(await text('#done-title'), /一个都没对上/);
    for (let i = 2; i < 6; i++) { await go('#go'); await go('#take'); await giveUp(); }
    await go('#go'); assert.match(await text('#final-title'), /各有各的想法：2 \/ 18/); await settle(); await audit('默契总成绩'); await shot(`${w}-pair-final`);
    await go('#board button'); await settle(); await audit('默契回看'); await tap('#sheet-actions button');
    await go('#share'); const msg = await ev(`document.querySelector('#sheet textarea').value`); assert.match(msg, /默契挑战\n2\/18/); assert.equal(msg.split('\n').pop(), `${BASE}?six=${S.code(M.create({ id: 'x', mode: 'pair', seed: SEED }))}`); assert.ok(!words.some(x => msg.includes(x))); await tap('#sheet-actions button');
    // 朋友打开链接：只能玩默契挑战，六个词相同
    await visit(msg.split('\n').pop()); assert.equal(await screen(), 'home'); assert.deepEqual(await ev(`['solo','duo','free','party','pair','levels'].filter(i=>document.getElementById(i).offsetParent)`), ['pair']); await audit('默契受邀'); await shot(`${w}-pair-invite`);
    await tap('#pair'); await go('#take'); assert.equal(await text('#target'), words[0]);
  });
  await check(`${w}×${h} 关系图标：选择、撤销、改换、刷新、发布，猜者看得到；一人局也有`, async () => {
    assert.equal(await ev(`[...document.querySelectorAll('#slots .rel')].every(b=>!!b.offsetParent)`), true); await audit('一人局编辑'); await shot(`${w}-solo-rel`);
    await load(SEED, 'free'); await go('#take'); await type('#pen', '雨衣'); await go('#written'); await lay('tool', 'red'); await tap(slot(1, 0)); await lay('person');
    const rel = '#slots .row:nth-child(2) .rel'; await tap(rel); await settle(); await audit('选关系'); await shot(`${w}-rel-sheet`); await tap('#sheet [data-rel=use]');
    assert.match(await text(rel), /用于/); assert.match(await text('#check'), /4\/8/); await tap('#undo'); assert.match(await text(rel), /＋关系/); await tap('#redo'); await settle(); await audit('关系编辑'); await shot(`${w}-rel-edit`);
    await open(); await go('#take'); assert.match(await text(rel), /用于/); await settle(); await publish(); await go('#take'); await settle(); assert.match(await text('#clues .rel'), /用于/); await audit('关系猜题'); await shot(`${w}-rel-guess`);
    await tap('#clues .rel'); assert.match(await title(), /关系：用于/); await tap('#sheet-actions button');
    await type('#answer', '伞'); await tap('#confirm'); await go('#take'); await go('#judge-no'); await settle(); await tap(rel); await go('#sheet [data-rel=not]'); await publish(); await go('#take'); assert.match(await text('#clues .rel'), /不是新/);
    await type('#answer', '雨衣'); await tap('#confirm'); assert.match(await text('#ledger'), /用于[^]*不是/);
  });
  await check(`${w}×${h} 软键盘弹出：写谜底、写答案时输入框和按钮都在可见范围，一次点中`, async () => {
    const room = Math.round(h * 0.45), key = on => ev(`(()=>{${on ? `Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>${room}})` : 'delete visualViewport.height'};visualViewport.dispatchEvent(new Event('resize'))})()`);
    const seen = sel => ev(`(()=>{const r=document.querySelector(${J(sel)}).getBoundingClientRect();return r.height>=44&&r.top>=0&&r.bottom<=${room}})()`);
    await load(SEED, 'free'); await go('#take'); await tap('#pen'); await key(true); await sleep(60); await shot(`${w}-key-write`);
    for (const s of ['#pen', '#written', '#topics button:last-child']) assert.ok(await seen(s), '写谜底被挡：' + s);
    await cdp('Input.insertText', { text: '雨衣' }); await go('#written'); assert.equal(await screen(), 'edit'); assert.equal(await ev(`document.getElementById('app').classList.contains('typing')`), false); await key(false);
    await lay('tool', 'red'); await tap(slot(1, 0)); await lay('person'); await publish(); await go('#take'); await settle(); await tap('#answer'); await key(true); await sleep(60); await shot(`${w}-key-guess`);
    for (const s of ['#answer', '#confirm', '#clues .crow:first-child button']) assert.ok(await seen(s), '写答案被挡：' + s);
    await key(false); assert.equal(await ev(`document.getElementById('app').classList.contains('typing')`), false, '键盘收起后恢复'); await tap('#answer'); await key(true);
    await cdp('Input.insertText', { text: '雨衣' }); await tap('#confirm'); assert.match(await text('#done-title'), /得 3 分/); await key(false);
  });
}
// —— 第 10 轮：聚会模式、限时出题 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 聚会整局：选人数、抢答、补线索、没人猜中、放弃、排名与战绩`, async () => {
    await load(SEED, null); await audit('首页'); await shot(`${w}-home10`); await tap('#party'); await settle(); await audit('选人数'); await shot(`${w}-party-count`); await tap('#sheet-actions button:nth-child(5)');
    assert.match(await text('#cover-title'), /交给甲/); await go('#take'); await type('#pen', '麻辣火锅'); await go('#written'); assert.match(await text('#free-hint'), /大家会知道/); await lay('food', 'red'); await publish();
    assert.match(await text('#cover-title'), /大家中间/); assert.equal(await ev(`document.documentElement.outerHTML.includes('火锅')`), false, '交接页残留谜底'); await settle(); await audit('聚会交接'); await go('#take');
    assert.equal(await ev(`document.documentElement.outerHTML.includes('火锅')`), false, '抢答页残留谜底'); assert.equal(await ev(`[...document.querySelectorAll('#choices button')].map(b=>b.textContent).join()`), '乙,丙,丁,戊,己,没人猜中'); await settle(); await audit('抢答'); await shot(`${w}-party-guess`);
    await tap('#confirm'); assert.match(await toastText(), /先点谁喊对了/); await tap('#choices [data-word=none]'); assert.match(await text('#confirm'), /补线索/); await tap('#confirm'); assert.match(await text('#cover-text'), /还没人猜中.*2 版/);
    await go('#take'); assert.match(await text('#free-hint'), /给过 1 版/); await settle(); await audit('聚会补线索'); await tap('#tabs button:nth-child(4)'); await tap(icon('hot')); await publish(); await open(); await go('#take');
    await go('#choices [data-word=d]'); await tap('#confirm'); assert.match(await text('#done-title'), /丁猜中了，和甲各得 2 分/); assert.match(await text('#ledger'), /第 1 版：没人猜中[^]*第 2 版：丁猜中/); await settle(); await audit('聚会结算'); await shot(`${w}-party-done`);
    await go('#go'); assert.match(await text('#cover-title'), /交给乙/); await go('#take'); await type('#pen', '灯塔'); await go('#written'); await lay('tool'); await publish(); await go('#take'); await go('#choices [data-word=d]'); await tap('#confirm');
    for (let i = 2; i < 6; i++) { await go('#go'); await go('#take'); await giveUp(); }
    await go('#go'); assert.equal(await text('#final-title'), '丁赢了，5 分'); assert.match(await text('#recap'), /丁 5 分，乙 3 分，甲 2 分/); await settle(); await audit('聚会总成绩'); await shot(`${w}-party-final`);
    await go('#share'); const msg = await ev(`document.querySelector('#sheet textarea').value`); assert.match(msg, /看图抢答 · 标准\n丁赢了，5 分（丁 5，/); assert.ok(!/six=|火锅|灯塔/.test(msg)); await tap('#sheet-actions button');
    await open(); assert.equal(await screen(), 'final'); await go('#fresh'); assert.match(await text('#status'), /1\/6/);
  });
  await check(`${w}×${h} 限时：倒计时、到点自动发布、发布不了记 0 分`, async () => {
    await limit(3); assert.equal(await text('#limit'), '限30秒'); await audit('首页限时'); await tap('#duo'); assert.equal(await ev(`document.getElementById('clock').hidden`), true, '交接时不计时'); await go('#take');
    assert.ok(await seconds() >= 28); await settle(); await audit('限时编辑'); await lay('animal', 'bw'); await tap(slot(1, 1)); await tap(icon('red')); await skipTime(20000); assert.equal(await ev(`document.getElementById('clock').classList.contains('low')`), true); await shot(`${w}-clock`);
    await tap('#check'); await skipTime(15000); assert.equal(await isOpen(), false); assert.equal(await screen(), 'cover'); assert.match(await toastText(), /已按放好的图标发布/); await go('#take'); assert.equal(await clueIcons(), 'animal,bw');
    await guess('斑马'); await go('#take'); assert.ok(await seconds() >= 28, '每版重新计时'); await skipTime(31000); assert.equal(await screen(), 'done'); assert.match(await text('#done-title'), /时间到/); assert.match(await text('#ledger'), /没赶上限时/);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('限时：切后台、刷新、看别的标签页时暂停，不会重新计时；一人局也能用；默认不限时', async () => {
  assert.equal(await ev(`document.getElementById('clock').hidden`), true);
  await limit(2); await tap('#solo'); await settle(); await tap(icon('animal')); await skipTime(20000); const a = await seconds(); assert.ok(a <= 40 && a >= 36, String(a));
  await open(); const b = await seconds(); assert.ok(b <= a && b >= a - 3, `刷新后 ${b}`); assert.equal(await grid(), 'animal,,,|,,,|,,,');
  await ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))`); await skipTime(60000); assert.equal(await screen(), 'edit', '后台不走时');
  await ev(`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))`); await sleep(260); assert.ok(await seconds() >= b - 3, '回来接着走');
  // 旧页面离开前的存档晚到：只差计时就接着玩；局面变了或没有离开标记，才算别的标签页在玩
  const late = edit => ev(`(()=>{const k='tubiao-fanyishe:match',d=JSON.parse(localStorage.getItem(k));delete d.leaving;d.tab='old';(${edit})(d);const t=JSON.stringify(d);localStorage.setItem(k,t);dispatchEvent(new StorageEvent('storage',{key:k,newValue:t}))})()`);
  await late('d=>{d.leaving=true;d.clock.left-=5}'); assert.equal(await screen(), 'edit'); await tap('#undo'); assert.equal(await screen(), 'edit'); await tap('#redo'); assert.equal(await grid(), 'animal,,,|,,,|,,,');
  for (const edit of ['d=>{d.leaving=true;d.draft[0][1]="bw"}', 'd=>{}']) { await late(edit); assert.equal(await screen(), 'stale'); await go('#takeover'); await settle(); assert.equal(await screen(), 'edit'); }
  await go('#menu'); await tap('#sheet-actions button:last-child'); await settle(); await skipTime(60000); assert.equal(await screen(), 'home'); await tap('#resume'); assert.ok(await seconds() >= b - 8);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  try { await load(SEED, null); await tap('#party'); await go('#sheet-actions button:nth-child(2)'); await go('#take'); await type('#pen', '雨衣'); await go('#written'); await lay('tool'); await publish(); await go('#take'); await settle(); await audit('宽屏抢答'); await shot('1280-party-guess'); assert.ok(await ev(`document.getElementById('confirm').getBoundingClientRect().left>=document.getElementById('clues').getBoundingClientRect().right`), '确认按钮应在右栏'); }
  finally { await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); }
});
await check('两人局能写关系；打开快速操作后一点就发、点词就猜，刷新后仍然开着', async () => {
  await load(SEED, 'duo'); await go('#menu'); await settle(); await audit('菜单两个开关'); await tap('#quick'); assert.equal(await text('#quick'), '快速操作：开'); await tap('#sheet-actions button');
  await lay('animal', 'bw'); await tap(slot(1, 0)); await lay('plant'); await tap('#slots .row:nth-child(2) .rel'); await go('#sheet [data-rel=use]'); await settle(); await audit('两人局关系'); await shot('320-duo-rel');
  await tap('#check'); assert.equal(await isOpen(), false); assert.equal(await screen(), 'cover'); await go('#take'); assert.match(await text('#clues .rel'), /用于/); await settle(); await audit('两人局关系猜题');
  await go('#choices [data-word=熊猫]'); assert.match(await text('#ledger'), /用于/); await open(); await go('#menu'); assert.equal(await text('#quick'), '快速操作：开');
});
await check('首页最挤的情形：有旧局，各模式都有最好成绩，仍不溢出', async () => {
  await load(SEED, 'solo'); await go('#menu'); await tap('#sheet-actions button:last-child'); await ev(`localStorage.setItem('tubiao-fanyishe:record',JSON.stringify({level:'mini',limit:60,best:{'solo-mini':12,'duo-mini':12,'free-mini':12,'pair-normal':18}}))`); await open();
  assert.equal(await screen(), 'home'); assert.match(await text('#duo-text'), /最好 12/); for (const w of ['', 1, 2, 3]) { if (w) await tap(`#who [data-who="${w}"]`); await audit('最挤首页' + w); await shot('320-home-full' + w); assert.equal(await ev(`(()=>{const h=document.getElementById('home');return h.scrollHeight<=h.clientHeight+1&&[...h.children].find(e=>!e.hidden).getBoundingClientRect().top>=0})()`), true, '首页溢出' + w); if (w) await tap('#back'); }
});
// —— 第 11 轮：练习出题、一人局的关系、去掉的图标、每日挑战 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 练习出题：放错有解释，先猜错，补一组后猜中；接着学关系，学完开始极简局`, async () => {
    await load(SEED, null); await tap('#demo'); await go('#sheet-actions button:nth-child(2)'); await go('#sheet-actions button:nth-child(2)'); await go('#sheet-actions button:nth-child(2)');
    const fits = async where => { await audit(where); assert.equal(await ev(`(()=>{const c=document.getElementById('sheet-content');return c.scrollHeight<=c.clientHeight+1})()`), true, where + '要滚动'); };
    assert.equal(await title(), '新手教学 2/3：你来出题'); await settle(); await fits('练习一'); await shot(`${w}-lesson1`);
    await tap('#sheet-actions button:last-child'); assert.equal(await isOpen(), true, '没放好不能猜'); await pick('food'); assert.match(await lesson(), /企鹅不是食物/); await pick('animal'); await pick('yellow'); assert.match(await lesson(), /说不上「黄色」/);
    await pick('bw'); await pick('soft'); await fits('练习二'); await tap('#sheet-actions button:last-child'); assert.match(await lesson(), /AI 猜「熊猫」，不对/); await fits('练习三'); await shot(`${w}-lesson2`);
    await pick('vehicle'); assert.match(await lesson(), /扯不上关系/); await pick('place'); await pick('hot'); assert.match(await lesson(), /对不上/); await pick('cold'); await fits('练习四');
    await tap('#sheet-actions button:last-child'); assert.match(await lesson(), /对了！第 2 次猜中，得 2 分/); await fits('练习完'); await shot(`${w}-lesson3`);
    await tap('#sheet-actions button:first-child'); assert.match(await lesson(), /谜底是「企鹅」/); assert.equal(await ev(`document.querySelectorAll('#lesson .lrow').length`), 1);
    await tap('#sheet-actions button:first-child'); assert.equal(await isOpen(), false); assert.equal(await screen(), 'home');
    await tap('#demo'); for (let i = 0; i < 3; i++) await go('#sheet-actions button:nth-child(2)'); await settle();
    for (const id of ['animal', 'slow']) await pick(id); await tap('#sheet-actions button:last-child'); for (const id of ['food', 'small']) await pick(id); await tap('#sheet-actions button:last-child'); assert.match(await lesson(), /对了/);
    await tap('#sheet-actions button:last-child'); assert.equal(await title(), '新手教学 3/3：写关系'); await settle(); await fits('关系课'); await shot(`${w}-lesson4`);
    await tap('#sheet-actions button:nth-child(1)'); assert.match(await text('#sheet-content'), /斑马有条纹/); await settle(); await fits('关系课答错'); await tap('#sheet-actions button:nth-child(2)'); assert.equal(await title(), '学会了！'); await settle(); await fits('学会了');
    await tap('#sheet-actions button:last-child'); assert.equal(await isOpen(), false); assert.equal(await screen(), 'edit'); assert.equal(await text('#target'), '熊猫'); assert.match(await text('#check'), /\/3$/); assert.equal((await saved('record')).learned, true);
  });
  await check(`${w}×${h} 一人局写关系：AI 认得，算分表里看得到`, async () => {
    await lay('animal', 'red'); await tap(slot(1, 0)); await lay('plant'); await tap('#slots .row:nth-child(2) .rel'); await settle(); await audit('选关系'); assert.match(await text('#sheet'), /AI 也认/); await go('#sheet [data-rel=need]'); await publish();
    if (await screen() === 'cover') { await settle(); await audit('AI 猜错'); assert.match(await text('#cover-why'), /需要/); await shot(`${w}-ai-rel`); await go('#take'); await giveUp(); }
    assert.match(await text('#ledger'), /需要/); assert.ok(!(await text('.teach').catch(() => '')).includes('需要'));
  });
  await check(`${w}×${h} 改线索：预览说明加减，猜者看得到去掉了什么`, async () => {
    await load(SEED, 'duo'); await lay('animal', 'bw'); await publish(); await go('#take'); await guess('斑马'); await go('#take'); await settle();
    await tap(slot(0, 1)); await tap('#tabs button:nth-child(5)'); await tap(icon('quiet')); await tap('#check'); assert.equal(await text('#change'), '比上一版新增：第 1 组「安静」。去掉：第 1 组「黑白」。'); await go('#sheet-actions button:last-child'); await go('#take');
    assert.equal(await text('#gone'), '这一版去掉了：第 1 组「黑白」'); assert.equal(await ev(`document.querySelectorAll('#clues i').length`), 1); await settle(); await audit('去掉的图标'); await shot(`${w}-gone`);
    await guess('熊猫'); assert.equal(await text('#gone'), '');
  });
  await check(`${w}×${h} 每日挑战：说明、开局、续玩、记分、再玩不计分`, async () => {
    await load(SEED, null); const day = await ev(`TY.calendar.dayOf(new Date())`), six = M.plan(C.dailySeed(day), C.dailyBank(day)), log = () => ev(`JSON.parse(localStorage.getItem('tubiao-fanyishe:record')).daily`);
    await tap('#daily'); await settle(); await audit('每日说明'); await shot(`${w}-daily`); await tap('#sheet-actions button:last-child');
    assert.equal(await text('#target'), six[0].target); assert.deepEqual(await log(), { [day]: null }); await open(); assert.equal(await text('#target'), six[0].target);
    await go('#menu'); await tap('#sheet-actions button:last-child'); assert.match(await text('#resume'), /继续每日挑战，第 1 题|继续每日挑战（熟练），第 1 题/); await go('#daily'); assert.equal(await screen(), 'edit', '没玩完时直接接着玩');
    for (let i = 0; i < 6; i++) { await settle(); if (await screen() === 'edit') await giveUp(); else await guess(six[i].target); await go('#go'); }
    assert.match(await text('#final-text'), /每日挑战/); assert.deepEqual(await log(), { [day]: 9 }); await settle(); await audit('每日成绩'); await shot(`${w}-daily-final`);
    await go('#share'); assert.match(await ev(`document.querySelector('#sheet textarea').value`), /每日挑战 · 熟练/); await tap('#sheet-actions button'); await go('#home-go'); assert.equal(await text('#daily-text'), '今天 9 分');
    await go('#daily'); assert.match(await text('#sheet'), /得 9 分.*不计成绩/); await go('#sheet-actions button:last-child'); for (let i = 0; i < 6; i++) { await settle(); if (await screen() === 'guess') await giveUp(); else if (await screen() === 'edit') await giveUp(); await go('#go'); }
    assert.deepEqual(await log(), { [day]: 9 });
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
// —— 第 12 轮：按人数分页、题包、名字、战绩档案 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const seen = () => ev(`[...document.querySelectorAll('.modes button')].filter(b=>b.offsetParent).map(b=>b.id).join()`);
  await check(`${V} 首页两层：三个大入口，返回接得住焦点，一键再来一局；选题包后六题都出自它，朋友打开链接也一样`, async () => {
    const top = () => ev(`[...document.querySelectorAll('#home button')].filter(b=>b.offsetParent).map(b=>b.id||b.dataset.who).join()`);
    await load(SEED, null); assert.equal(await top(), 'learn,1,2,3,daily,weekly,demo,profile-go,home-help'); await audit('新玩家首页'); await shot(`${w}-home15-new`);
    await tap('#learn'); assert.match(await title(), /新手教学 1\/3/); await tapAt({ x: w / 2, y: 20 }); await settle();
    await tap('#who [data-who="1"]'); assert.equal(await seen(), 'solo,few,quiz,card'); assert.equal(await text('#home-title'), '单人游戏'); assert.equal(await ev('document.activeElement.id'), 'home-title'); await audit('单人'); await shot(`${w}-home15-1`);
    await tap('#back'); assert.equal(await ev('document.activeElement.dataset.who'), '1'); await tap('#who [data-who="2"]'); assert.equal(await seen(), 'duo,free,pair'); await audit('双人'); await shot(`${w}-home15-2`);
    await tap('#back'); await tap('#who [data-who="3"]'); assert.equal(await seen(), 'party,relay'); assert.match(await text('#home-text'), /三到六人/); await audit('聚会'); await shot(`${w}-home15-3`);
    await tap('#deck'); await settle(); await audit('题包'); await shot(`${w}-deck`); await tap('[data-deck=nature]'); assert.equal(await isOpen(), false); assert.equal(await text('#deck'), '题包：自然'); await settle();
    await tap('#levels [data-level=mini]'); await tap('#solo'); assert.equal(await text('#target'), M.plan(SEED, undefined, 'nature')[0].target);
    await open(SEED); assert.equal(await text('#target'), M.plan(SEED, undefined, 'nature')[0].target, '刷新后仍是同一题');
    for (let i = 0; i < 4; i++) { await settle(); await giveUp(); await go('#go'); }
    assert.match(await text('#board .seed'), /「自然」题包/); await go('#home-go'); await settle(); assert.equal(await top(), 'resume,last,1,2,3,daily,weekly,demo,profile-go,home-help'); assert.equal(await text('#last'), '再来一局人机搭档极简 · 自然'); await audit('老玩家首页'); await shot(`${w}-home15-last`); await go('#resume'); await go('#share'); const url = /six=(\S+)/.exec(await ev(`document.querySelector('#sheet textarea').value`))[1]; assert.match(url, /-nature$/);
    await ev(`Storage.prototype.setItem=()=>{};localStorage.clear()`); await cdp('Page.navigate', { url: BASE + '?six=' + url }); await sleep(600);
    assert.match(await text('#home-text'), /「自然」题包/); assert.equal(await seen(), 'solo,duo'); await audit('受邀首页'); await shot(`${w}-invite12`); await tap('#duo'); await go('#take'); assert.equal(await text('#target'), M.plan(SEED, undefined, 'nature')[0].target);
    for (let i = 0; i < 4; i++) { if (i) { await go('#go'); await go('#take'); } await settle(); await giveUp(); } await go('#go'); await go('#home-go'); await go('#last'); assert.equal(await screen(), 'cover', '一键开局');
  });
  await check(`${V} 聚会填名字：交接、抢答、排名都用名字，标记当普通文字，换新题仍保留`, async () => {
    await load(SEED, null); await tap('#party'); await settle(); await audit('填名字'); await shot(`${w}-names`);
    const put = async (i, t) => { await tap(`.names input:nth-child(${i})`); await cdp('Input.insertText', { text: t }); };
    await put(1, '小明'); await put(2, '<i>'); await put(3, '小明'); await tap('#sheet-actions button:nth-child(2)');
    assert.equal(await text('#cover-title'), '请交给小明'); await go('#take'); await tap('#pen'); await cdp('Input.insertText', { text: '雨衣' }); await go('#written'); await settle(); await tap(icon('wear')); await publish(); await go('#take');
    assert.equal(await ev(`[...document.querySelectorAll('#choices button')].map(b=>b.textContent).join()`), '<i>,小明丙,没人猜中'); await settle(); await audit('抢答'); await shot(`${w}-names-guess`);
    await tap('#choices button'); await tap('#confirm'); assert.match(await text('#done-title'), /^<i>猜中了，和小明各得 3 分/); assert.equal(await ev(`document.querySelectorAll('#ledger h3 i').length`), 0); assert.match(await text('#ledger h3'), /<i>猜中/);
    await open(SEED); assert.match(await text('#done-title'), /^<i>猜中了/); await go('#go'); assert.equal(await text('#cover-title'), '请交给<i>');
    for (let i = 1; i < 6; i++) { await go('#take'); await giveUp(); await go('#go'); }
    assert.equal(await text('#final-title'), '小明、<i>并列第一，3 分'); assert.equal(await ev(`document.querySelectorAll('#board small i').length`), 0); await settle(); await audit('排名'); await shot(`${w}-names-final`); await go('#fresh'); assert.equal(await text('#cover-title'), '请交给小明');
  });
  await check(`${V} 战绩档案：空档说明、打完记一条、重看重玩不重复、可清空`, async () => {
    await load(SEED, null); await tap('#profile-go'); assert.match(await text('#sheet-content'), /打完一局/); await tap('#sheet-actions button'); await settle();
    await tap('#levels [data-level=mini]'); await tap('#solo'); await settle(); await tap(icon('animal')); await settle(); await tap(icon('bw')); await tap('#more-row'); await settle(); await tap(icon('plant')); await publish(); assert.equal(await screen(), 'done'); await go('#go');
    for (let i = 1; i < 4; i++) { await settle(); await giveUp(); await go('#go'); }
    await open(SEED); assert.equal(await screen(), 'final'); await go('#home-go'); await go('#profile-go'); await settle();
    const rows = () => ev(`[...document.querySelectorAll('.stats tbody tr')].map(r=>[...r.children].map(c=>c.textContent).join(' ')).join('|')`);
    assert.equal(await rows(), '你 2 50% 50% 3.0|AI 2 0% 0% —'); assert.match(await text('#profile'), /和 AI · 1 局.*熊猫，3 个图标/); await audit('档案'); await shot(`${w}-profile`);
    await tap('#sheet-actions button:last-child'); await go('#resume'); await go('#again'); for (let i = 0; i < 4; i++) { await settle(); await giveUp(); await go('#go'); } await go('#home-go'); await go('#profile-go'); assert.match(await rows(), /^你 2 50%/, '重玩不记');
    await tap('#sheet-actions button:first-child'); assert.equal(await title(), '清空档案？'); await tap('#sheet-actions button:last-child'); await go('#profile-go'); assert.match(await text('#sheet-content'), /打完一局/);
  });
}
// —— 第 13 轮：意思相近的图标、改线索的位置、每日题库版本、默契挑战词表 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} AI 认相近的图标，算分表写明；猜错后提示从哪组改，动手后换回普通提示`, async () => {
    await load(missSeed([['animal'], ['place', 'big']])); await tap(icon('animal')); await settle(); await tap(slot(1, 0)); await settle(); await tap(icon('place')); await settle(); await tap('#tabs button:nth-child(3)'); await tap(icon('big')); await publish();
    const wrong = await screen() === 'cover'; if (!wrong) return assert.fail('这个种子应先猜错');
    const word = /「(.+)」/.exec(await text('#cover-title'))[1]; await go('#take'); await settle(); const tip = await text('#hint'); assert.match(tip, new RegExp(`^第 1(、2)? 组也像「${word}」，改一处分开$`)); await audit('改线索提示'); await shot(`${w}-blur`);
    assert.equal(await ev(`(()=>{const e=document.getElementById('hint'),r=document.createRange();r.selectNodeContents(e);return r.getClientRects().length})()`), 1, '提示只占一行');
    await tap(slot(0, 1)); await settle(); await tap('#tabs button:nth-child(6)'); await tap(icon('party')); assert.doesNotMatch(await text('#hint'), /也像/); await giveUp();
    await load(missSeed([['animal', 'music']])); await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(6)'); await tap(icon('music')); await publish();
    await settle(); assert.match(await text('#cover-why'), /意思相近的图标.*不扣分/); await audit('相近说明'); await shot(`${w}-near`);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('每日挑战用按日期定的题库；默契挑战记词另放一份，旧链接仍是旧词表的六个词', async () => {
  await load(SEED, null); await tap('#daily'); await tap('#sheet-actions button:last-child'); const m = await saved('match'), day = m.daily; assert.equal(m.bank, C.dailyBank(day)); assert.equal(await text('#target'), M.plan(C.dailySeed(day), m.bank)[0].target);
  await load(SEED, 'pair'); assert.deepEqual((await saved('record')).pairs, M.pairPlan(SEED).map(q => q.target)); assert.deepEqual((await saved('record')).recent, []);
  await ev(`Storage.prototype.setItem=()=>{};localStorage.clear()`); await cdp('Page.navigate', { url: BASE + '?six=pair-727635-77' }); await sleep(800); await tap('#pair'); await go('#take');
  assert.equal(await text('#target'), M.pairPlan(77, 12)[0].target); await open(77); await go('#take'); assert.equal(await text('#target'), M.pairPlan(77, 12)[0].target, '刷新后不换词');
});
// —— 第 14 轮：认图标、按搭档分开的档案、首页写明各人数的玩法 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const V = `${w}×${h}`;
  await check(`${V} 认图标：不露名字，认错当场对照，十个后列出没认出的，记录刷新还在`, async () => {
    await load(SEED, null); assert.match(await text('#who'), /猜词、自由出题、默契挑战/); await audit('首页一个人'); await shot(`${w}-home1`);
    await tap('#quiz'); await settle(); await audit('认图标'); await shot(`${w}-quiz`);
    const Q = use('quiz'), art = await ev(`(()=>{const o={};for(const [id,x] of Object.entries(TY.quiz.ALL)){const d=document.createElement('div');d.innerHTML=TY.icons.svg(id);o[d.innerHTML]=id}return o})()`);
    let lost = [];
    for (let i = 0; i < Q.SIZE; i++) {
      const id = art[await ev(`document.querySelector('.qcard').innerHTML`)], opts = await ev(`[...document.querySelectorAll('.qkeys button')].map(b=>b.dataset.name)`); assert.ok(opts.includes(id));
      assert.doesNotMatch(await ev(`document.querySelector('.qpics').outerHTML`), new RegExp(Q.ALL[id].name), '图上不能写名字');
      const x = i < 2 ? opts.find(o => o !== id) : id; if (i < 2) lost.push(id);
      assert.equal(await ev(`document.querySelectorAll('#sheet-actions button').length`), 1, '没选不能往下走');
      await tap(`.qkeys [data-name=${x}]`); assert.match(await text('#quiz-say'), new RegExp(i < 2 ? `^这是「${Q.ALL[id].name}」.*「${Q.ALL[x].name}」` : `^对。${Q.ALL[id].name}`)); await tap(`.qkeys [data-name=${opts.find(o => o !== x)}]`);
      if (!i) { await audit('认错对照'); await shot(`${w}-quiz-wrong`); }
      await tap('#sheet-actions button:last-child');
    }
    assert.equal(await title(), '认出 8 个，共 10 个'); assert.equal(await ev(`document.querySelectorAll('.qmiss').length`), 2); await audit('认图标结果'); await shot(`${w}-quiz-end`);
    const seen = (await saved('record')).seen; assert.equal(Object.keys(seen).length, 10); lost.forEach(id => assert.ok(seen[id][0] === 1 && seen[id][2]));
    await tap('#sheet-actions button:first-child'); assert.match(await text('#quiz-text'), /认得 8\//); await open(); assert.match(await text('#quiz-text'), /认得 8\//); assert.equal(await saved('match'), null, '不影响对局');
  });
  await check(`${V} 和谁玩：换手叫名字，尖括号当文字，刷新不丢，档案按人分开，可删去`, async () => {
    await load(SEED, null); await tap('#mate'); await settle(); await audit('和谁玩'); await ev(`document.getElementById('mate-name').value='<b>林'`); await shot(`${w}-mate`); await tap('#sheet-actions button:last-child');
    assert.equal(await text('#mate'), '和<b>林'); await audit('首页两个人'); await shot(`${w}-home2`);
    await tap('#duo'); await go('#take'); await settle(); await tap(icon('animal')); await tap('#check'); assert.match(await text('#sheet-content'), /<b>林只看得到/); await tap('#sheet-actions button:last-child'); assert.equal(await text('#cover-title'), '请交给<b>林');
    await open(); assert.equal(await text('#cover-title'), '请交给<b>林', '刷新后仍叫名字'); await go('#take'); await guess('熊猫'); assert.equal(await screen(), 'done');
    for (let i = 1; i < 6; i++) { await go('#go'); await go('#take'); await settle(); await giveUp(); } await go('#go'); assert.match(await text('#board .seed'), /和<b>林/);
    await go('#home-go'); await go('#mate'); await settle(); await tap('.chips button:first-child'); assert.equal(await text('#mate'), '和谁玩');
    await tap('#pair'); await go('#take'); for (let i = 0; i < 6; i++) { if (i) { await go('#go'); await go('#take'); } await settle(); await giveUp(); } assert.match(await text('#ledger'), /乙|甲/); await go('#go'); await go('#home-go');
    await go('#profile-go'); await settle(); await audit('分人档案'); await shot(`${w}-mates`); assert.equal(await ev(`[...document.querySelectorAll('#profile .chips button')].map(b=>b.textContent).join('|')`), '全部搭档|<b>林|没记名'); assert.match(await text('#profile'), /两个人 · 1 局.*默契挑战 · 1 局/);
    await tap('#profile .chips button:nth-child(2)'); assert.match(await text('#profile'), /两个人 · 1 局/); assert.doesNotMatch(await text('#profile'), /默契挑战 · /); await settle(); await tap('#profile .chips button:nth-child(3)'); assert.doesNotMatch(await text('#profile'), /两个人 · /); assert.match(await text('#profile'), /默契挑战 · 1 局/);
    assert.equal(await ev(`document.querySelectorAll('#sheet b b').length`), 0); await go('#sheet-actions button:last-child');
    await go('#mate'); await settle(); await tap('.chips button:nth-child(2)'); await go('#mate'); await settle(); await tap('#sheet-actions button:first-child'); assert.deepEqual([(await saved('record')).mate, (await saved('record')).mates], ['', []]);
  });
  await check(`${V} 快速操作：整局两人猜词数点击，比平时少；下一位直接接手，谜底不提前露出`, async () => {
    const play = async quick => { // 六题都一次猜中，只数图标以外的点击
      let n = 0; const hit = async sel => { n++; await go(sel); };
      await load(SEED, null); await tap('#mate'); await settle(); if (quick) { await tap('#quick'); await audit('和谁玩'); await shot(`${w}-quick-mate`); assert.equal(await text('#quick'), '快速操作：开'); } await tap('#sheet-actions button:last-child');
      await tap('#duo');
      for (let i = 0; i < 6; i++) {
        if (await screen() === 'cover') await hit('#take');
        assert.equal(await screen(), 'edit'); const t = await text('#target'); await settle(); await tap('#grid button'); await settle();
        await hit('#check'); if (!quick) await hit('#sheet-actions button:last-child');
        assert.equal(await screen(), 'cover'); await hit('#take');
        if (quick && !i) { assert.equal(await text('#confirm'), '点一个词就猜'); await audit('快速猜词'); }
        await hit(`#choices [data-word=${t}]`); if (!quick) await hit('#confirm');
        assert.equal(await screen(), 'done');
        if (i < 5) { const next = M.plan(SEED)[i + 1].target; assert.equal(await ev(`document.body.innerText.includes(${J(next)})`), false, '结算页不能露出下一题'); if (quick) { assert.equal(await text('#go'), i % 2 ? '我是甲，看下一题谜底乙请先别看屏幕' : '我是乙，看下一题谜底甲请先别看屏幕'); if (!i) { await audit('快速结算'); await shot(`${w}-quick-done`); } } }
        await hit('#go');
      }
      assert.equal(await screen(), 'final'); assert.match(await text('#final-title'), /18 \/ 18/); return n;
    };
    const slow = await play(false), fast = await play(true); assert.deepEqual([slow, fast], [42, 25]);
  });
  await check(`${V} 认错过的图标：图标库标「？」，词义和发布预览写明像谁；认对后消失；AI 局预览不提`, async () => {
    const mark = as => ev(`(()=>{const r=JSON.parse(localStorage.getItem('tubiao-fanyishe:record'))||{};r.seen={animal:[1,${as ? 0 : 1},${as ? J(as) : null}],bw:[1,0,"spot"]};localStorage.setItem('tubiao-fanyishe:record',JSON.stringify(r))})()`);
    await mark('plant'); await open(); await go('#take').catch(() => {}); await settle();
    assert.equal(await ev(`[...document.querySelectorAll('#grid button')].filter(b=>b.querySelector('i')).map(b=>b.dataset.icon).join()`), 'animal'); await audit('带问号的图标库'); await shot(`${w}-mixed`);
    await tap('#info'); await tap(icon('animal')); assert.match(await text('#sheet-content .mixed'), /被看成过「植物」/); await go('#sheet-actions button:last-child');
    await tap(icon('animal')); await settle(); await tap('#check'); assert.equal(await ev(`document.querySelectorAll('#sheet .mixed').length`), 0, 'AI 不会看错：' + await text('#sheet')); await go('#sheet-actions button:first-child');
    await load(SEED, null); await mark('plant'); await open(); await tap('#duo'); await go('#take'); await settle(); await tap(icon('animal')); await settle(); await tap(icon('bw')); await tap('#check'); assert.match(await text('#sheet .mixed'), /「动物」被看成过「植物」，「黑白」被看成过「斑点」/); await audit('发布预览提醒'); await shot(`${w}-mixed-preview`);
    await go('#sheet-actions button:first-child'); await mark(null); await open(); await go('#take'); await settle(); await tap('#tabs button:first-child'); assert.equal(await ev(`document.querySelectorAll('#grid i').length`), 0, await text('#grid'));
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
if (!process.env.SITE) await check('服务器停掉后仍能重新打开并续玩，带参数的网址也行；恢复后换上新版', async () => {
  await ev(`navigator.serviceWorker.ready.then(()=>1)`); for (let i = 0; i < 50 && !(await ev(`!!navigator.serviceWorker.controller`)); i++) await sleep(100);
  await tap(icon('animal'));
  stopServer(true); await cdp('Network.clearBrowserCache');
  try {
    await open(); assert.equal(await grid(), 'animal,,,|,,,|,,,'); assert.equal(await ev(`getComputedStyle(document.getElementById('home')).flexDirection`), 'column', '样式也要在');
    await open(SEED + 1); assert.equal(await screen(), 'edit');
  } finally { stopServer(false); }
  await ev(`caches.open('tubiao-fanyishe').then(c=>c.put(new URL('js/old.js?v=1',location.href).href,new Response('x')))`);
  await open(); await sleep(500);
  const list = await ev(`caches.open('tubiao-fanyishe').then(c=>c.keys()).then(k=>k.map(q=>q.url))`); assert.ok(!list.some(u => u.includes('old.js')), '旧文件应清掉'); assert.equal(list.length, FILES + 1);
});
