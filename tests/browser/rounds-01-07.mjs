// 第 1 到 7 轮：编辑、三猜结算、AI、整局与存档、难度、教 AI、回顾
import assert from 'node:assert/strict';
import { port, M, target, range, SEED, PANDAS, aiClue, BANK, sleep, BASE, cdp, ev, J, at, down, move, up, tapAt, tap, slot, icon, mash, settle, grid, isOpen, title, toastText, shot, open, load, text, screen, go, publish, clueIcons, guess, giveUp, skipToSecond, check, audit, background, visit, type, box } from './kit.mjs';

for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });

  await check(`${V} 布局、热区与各弹层`, async () => {
    for (const i of [1, 2, 3, 4, 5, 6]) { await tap(`#tabs button:nth-child(${i})`); assert.ok(await audit('类别' + i) >= 110, '图标库过矮'); assert.equal(await ev(`(()=>{const g=document.getElementById('grid');return g.scrollHeight<=g.clientHeight})()`), true, '图标库要滚动：类别' + i); await shot(`${w}-tab${i}`); }
    await tap('#help'); await audit('玩法'); await shot(`${w}-help`);
    await tap('#sheet-actions button'); assert.equal(await isOpen(), false);
  });

  await check(`${V} 拼熊猫线索、撤销重做、发布预览`, async () => {
    assert.equal(await ev(`document.getElementById('check').getAttribute('aria-disabled')`), 'true'); await tap('#check'); assert.equal(await isOpen(), false); assert.match(await toastText(), /第 1 组.*物类/);
    await tap(icon('animal')); await settle(); await tap(icon('bw'));
    await tap(slot(1, 0)); await settle(); await tap(icon('plant')); await settle();
    await tap('#tabs button:nth-child(3)'); await tap(icon('slim'));
    const full = 'animal,bw,,|plant,slim,,|,,,';
    assert.equal(await grid(), full); await audit('编辑中'); await shot(`${w}-edit`);
    for (let i = 0; i < 4; i++) await tap('#undo');
    assert.equal(await grid(), ',,,|,,,|,,,');
    await tap('#undo'); assert.match(await toastText(), /没有可撤销/);
    for (let i = 0; i < 4; i++) await tap('#redo');
    assert.equal(await grid(), full);
    await tap('#menu'); await settle(); await audit('菜单里的清空'); await tap('#clear'); assert.equal(await isOpen(), false); assert.equal(await grid(), ',,,|,,,|,,,'); await tap('#undo'); assert.equal(await grid(), full);
    await tap('#check'); assert.match(await title(), /发布这版线索/); await audit('检查'); await shot(`${w}-check`);
    assert.ok(!(await ev(`document.getElementById('sheet').textContent`)).includes('熊猫'), '预览泄露谜底');
    await tap('#sheet-actions button:first-child');
    await tap(slot(1, 0)); await tap('#check'); assert.match(await toastText(), /第 2 组.*缺物类/);
  });

  await check(`${V} 误触：双击、滑离、长按后抬手`, async () => {
    const p = await at(icon('animal'));
    await mash(p);
    assert.equal(await grid(), 'animal,,,|,,,|,,,', '双击物类误放了属性');
    await settle();
    const q = await at(icon('bw'));
    await mash(q);
    assert.equal(await grid(), 'animal,bw,,|,,,|,,,'); assert.match(await toastText(), /已有/);
    await tap(slot(0, 2)); await tap(icon('spot'));
    const s1 = await at(slot(0, 1)); await mash(s1);
    assert.equal(await grid(), 'animal,,spot,|,,,|,,,', '双击误删相邻图标');
    const before = await grid(), r = await at(icon('red'));
    await down(r); await move({ x: r.x, y: r.y - 60 }); await sleep(550); await up(); await sleep(50);
    assert.equal(await grid(), before, '滑离仍触发放置'); assert.equal(await isOpen(), false);
    await down(r); await sleep(550); assert.equal(await title(), '红色'); await up(); await sleep(80);
    assert.equal(await isOpen(), true, '抬手后词义被关掉'); assert.equal(await grid(), before, '长按误放');
    await audit('词义'); await shot(`${w}-meaning`);
    await tapAt({ x: w / 2, y: 20 }); assert.equal(await isOpen(), false, '点遮罩应关闭'); assert.equal(await grid(), before);
  });
}

await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('词义键：看图标、看已放图标、从词义放入', async () => {
  await tap('#info'); await tap(icon('plant'));
  assert.equal(await title(), '植物'); assert.equal(await grid(), ',,,|,,,|,,,');
  await tap('#sheet-actions button:first-child'); assert.equal(await grid(), 'plant,,,|,,,|,,,');
  await tap('#info'); await tap(slot(0, 0));
  assert.equal(await title(), '植物'); assert.equal(await grid(), 'plant,,,|,,,|,,,');
  assert.equal(await ev(`document.querySelectorAll('#sheet-actions button').length`), 1);
});
await check('遮住谜底后页面无谜底标记；下一题草稿清空且不能跨题撤销', async () => {
  await tap(icon('animal')); await tap('#veil'); assert.equal(await ev(`document.querySelector('.target').textContent.includes('熊猫')`), false);
  await tap('#veil'); await giveUp(); await go('#go'); await giveUp(); await go('#go'); await settle();
  assert.equal(await grid(), ',,,|,,,|,,,'); assert.equal(await text('#target'), target(SEED, 2));
  await tap('#undo'); assert.equal(await grid(), ',,,|,,,|,,,', '撤销不应跨题');
});
await check('键盘：回车放置、I 看词义、Esc 关闭、焦点返回', async () => {
  const key = async (k, code, text) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code: k.length > 1 ? k : 'Key' + k.toUpperCase(), windowsVirtualKeyCode: code, ...(type === 'keyDown' && text ? { text } : {}) }); await sleep(40); };
  await ev(`document.querySelector('${icon('animal')}').focus()`);
  await key('i', 73, 'i'); assert.equal(await title(), '动物'); assert.equal(await isOpen(), true);
  await key('Escape', 27); assert.equal(await isOpen(), false);
  assert.equal(await ev(`document.activeElement.dataset.icon`), 'animal');
  await key('Enter', 13, '\r'); assert.equal(await grid(), 'animal,,,|,,,|,,,');
});

// —— 第 2 轮：发布、交接、三猜与结算 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${V} 同伴猜：发布、交接、排错、原样再发被拒、第二次猜中得 2 分`, async () => {
    await load(SEED, 'duo'); await tap(icon('animal')); await settle(); await tap(icon('bw')); await publish();
    assert.equal(await screen(), 'cover'); await audit('交接'); await shot(`${w}-cover`);
    assert.equal(await ev(`document.documentElement.outerHTML.includes('熊猫')||!!document.querySelector('#slots [data-icon],#sheet [class]:not(.sheet-body)')`), false, '交接页残留谜底或草稿');
    await go('#take'); await audit('猜词'); await shot(`${w}-guess1`);
    assert.equal(await ev(`document.getElementById('target').textContent+document.getElementById('words').textContent`), '');
    await guess('斑马'); assert.equal(await screen(), 'cover'); assert.match(await text('#cover-text'), /斑马.*2 次/);
    await go('#take'); assert.equal(await screen(), 'edit'); assert.equal(await text('#target'), '熊猫');
    assert.equal(await text('#words .out'), '斑马'); assert.equal(await grid(), 'animal,bw,,|,,,|,,,'); await audit('回编'); assert.equal(await text('#hint'), '第 1 组也像「斑马」，改一处分开'); assert.equal(await ev(`document.querySelector('#slots [aria-pressed=true]').getAttribute('aria-label')`), '第 1 组属性2，空'); assert.equal(await ev(`document.getElementById('toast').classList.contains('on')`), false); await shot(`${w}-rework`); await settle();
    await tap('#undo'); assert.equal(await grid(), 'animal,bw,,|,,,|,,,', '撤销越过了发布');
    assert.equal(await ev(`document.getElementById('check').getAttribute('aria-disabled')`), 'true'); await tap('#check'); assert.match(await toastText(), /只换顺序不算/);
    await tap(slot(1, 0)); await settle(); await tap(icon('plant')); await settle();
    await tap('#tabs button:nth-child(3)'); await tap(icon('slim')); await publish();
    await go('#take'); assert.equal(await ev(`document.querySelectorAll('#clues i').length`), 2, '新增标记'); await audit('第二猜'); await shot(`${w}-guess2`);
    await go('#choices [data-word=斑马]'); assert.match(await toastText(), /已排除/);
    await guess('熊猫'); assert.equal(await screen(), 'done'); assert.match(await text('#done-title'), /2 分/);
    await audit('结算'); await shot(`${w}-done`);
    await go('#go'); assert.equal(await screen(), 'cover'); assert.match(await text('#cover-title'), /交给乙/);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('满线索（三组八图标）在 320 宽下不挤压', async () => {
  await load(SEED, 'duo');
  for (const [g, s, t, id] of [[0, 0, 1, 'animal'], [0, 1, 2, 'bw'], [0, 2, 2, 'spot'], [0, 3, 2, 'red'], [1, 0, 1, 'plant'], [1, 1, 2, 'green'], [2, 0, 1, 'place'], [2, 1, 2, 'yellow']]) {
    await tap(slot(g, s)); await settle(); await tap(`#tabs button:nth-child(${t})`); await tap(icon(id));
  }
  assert.equal(await text('#check'), '发布 8/8');
  await publish(); await go('#take'); await audit('满线索'); await shot('320-full');
  assert.equal(await ev(`(()=>{const c=document.getElementById('clues');return c.scrollHeight<=c.clientHeight+1})()`), true, '三组线索要一屏看全');
});
await check('单人猜：三错得 0 分，线索逐版增补', async () => {
  await skipToSecond(); await audit('单人猜');
  assert.equal(await ev(`document.querySelectorAll('#clues button').length`), 2);
  assert.equal(await clueIcons(), aiClue(SEED)); await audit('单人猜');
  await guess('面条'); assert.equal(await screen(), 'guess'); assert.equal(await clueIcons(), aiClue(SEED, ['面条']));
  await guess('辣椒'); assert.match(await text('#guess-title'), /第 3 版.*1 次.*1 分/);
  await guess('西瓜'); assert.match(await text('#done-title'), /0 分/); assert.match(await text('#ledger'), /谜底是 香蕉/);
  assert.equal(await ev(`document.querySelectorAll('#ledger section').length`), 3);
  assert.match(await text('#ledger'), /第 1 版：猜「面条」.*「香蕉」.*第 2 组想说的是：/); await audit('误判解释'); await shot('320-human-miss');
});
await check('单人猜：第三次猜中得 1 分；第一次猜中得 3 分', async () => {
  await skipToSecond(); await guess('面条'); await guess('辣椒'); await guess('香蕉'); assert.match(await text('#done-title'), /1 分/);
  await load(); await skipToSecond(); await guess('香蕉'); assert.match(await text('#done-title'), /3 分/);
});
await check('连点：确认猜测只算一次，发布键连点不会直接发布', async () => {
  await skipToSecond(); await go('#choices [data-word=面条]');
  const p = await at('#confirm'); await mash(p, 3);
  assert.match(await text('#guess-title'), /还能猜 2 次/);
  await go('#choices [data-word=香蕉]'); const q = await at('#confirm'); await mash(q);
  assert.equal(await screen(), 'done', '连点跳过了结算');
  await load(); await tap(icon('animal')); await settle();
  const c = await at('#check'); await mash(c);
  assert.equal(await isOpen(), true); assert.equal(await screen(), 'edit');
});
await check('没选词不能确认；猜词页可看词义；放弃可取消，确认后 0 分', async () => {
  await skipToSecond(); await go('#confirm'); assert.match(await toastText(), /先选/); assert.match(await text('#guess-title'), /还能猜 3 次/);
  await tap('#clues button'); assert.equal(await title(), '食物'); assert.equal(await ev(`document.querySelectorAll('#sheet-actions button').length`), 1);
  await tap('#sheet-actions button');
  await tap('#menu'); await audit('菜单'); await shot('320-menu'); await tap('#sheet-actions button:nth-child(2)'); await tap('#sheet-actions button:first-child'); assert.equal(await screen(), 'guess');
  await giveUp(); assert.match(await text('#done-title'), /放弃.*0 分/);
});
// —— 第 3 轮：AI 猜者与误判解释 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 让 AI 猜：平分误判、看解释、补副组后猜中得 2 分`, async () => {
    let word;
    for (const seed of PANDAS.slice(0, 20)) { // 找一个会抽错的种子
      await load(seed); await tap(icon('animal')); await settle(); await tap(icon('bw'));
      await publish();
      if (await screen() === 'cover') break;
    }
    assert.equal(await screen(), 'cover'); word = (await text('#cover-title')).match(/「(.+)」/)[1];
    assert.ok(['斑马', '企鹅'].includes(word)); // 与熊猫并列的词
    assert.match(await text('#cover-why'), /同为 6 分，AI 抽签选了/); assert.equal(await text('#cover-why tfoot'), '合计66');
    await audit('AI 猜错'); await shot(`${w}-ai-miss`);
    await go('#take'); assert.equal(await text('#words .out'), word); await settle();
    await tap(slot(1, 0)); await settle(); await tap(icon('plant')); await settle();
    await tap('#tabs button:nth-child(3)'); await tap(icon('slim')); await publish();
    assert.equal(await screen(), 'done'); assert.match(await text('#done-title'), /AI 猜中了，得 2 分/);
    assert.match(await text('#ledger'), /「熊猫」10 分领先，「(斑马|企鹅)」只有 4 分/);
    await audit('AI 结算'); await shot(`${w}-ai-done`);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('AI 看到满线索仍猜错：八行解释不挤掉按钮；误导三次得 0 分', async () => {
  for (const [g, s, t, id] of [[0, 0, 1, 'animal'], [0, 1, 2, 'stripe'], [0, 2, 2, 'yellow'], [0, 3, 5, 'fast'], [1, 0, 1, 'place'], [1, 1, 2, 'green'], [2, 0, 1, 'sky'], [2, 1, 4, 'cold']]) {
    await tap(slot(g, s)); await settle(); await tap(`#tabs button:nth-child(${t})`); await tap(icon(id));
  }
  await publish(); assert.match(await text('#cover-title'), /老虎/); assert.equal(await ev(`document.querySelectorAll('#cover-why tbody tr').length`), 8);
  await audit('满解释'); await shot('320-ai-full');
  for (const s of [3, 2]) { await go('#take'); await settle(); await tap(slot(0, s)); await publish(); }
  assert.match(await text('#done-title'), /三次都没猜中，得 0 分/);
});
await check('同一种子重开，AI 的选择相同；连点发布确认只算一次', async () => {
  const run = async () => {
    await load(); await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(5)'); await tap(icon('fast'));
    await tap('#check'); await settle(); const p = await at('#sheet-actions button:last-child'); await mash(p, 3);
    assert.match(await text('#cover-text'), /还能再猜 2 次/); return text('#cover-title');
  };
  assert.equal(await run(), await run());
});
// —— 第 4 轮：六题一局、双人私看、存档 ——
const pageHas = w => ev(`document.documentElement.outerHTML.includes(${J(w)})`);
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 单人整局：三次出题三次猜，总分等于各题之和，可回看与重玩`, async () => {
    await load(SEED, null); assert.equal(await screen(), 'home'); await audit('首页'); await shot(`${w}-home`);
    assert.equal(await ev(`getComputedStyle(document.querySelector('#solo small')).color`), 'rgb(255, 255, 255)', '深色按钮上的副标题要看得清');
    await tap('#solo'); let sum = 0; const roles = [];
    for (let i = 0; i < 6; i++) {
      await settle(); const q = M.plan(SEED)[i], at0 = await screen(); roles.push(at0);
      assert.match(await text('#status'), new RegExp(`第 ${i + 1}/6 题.*共 ${sum} 分`)); await audit('第' + (i + 1) + '题');
      if (at0 === 'edit') await giveUp(); else { assert.equal(await text('#target'), ''); await guess(q.target); }
      const got = +(await text('#done-title')).match(/得 (\d) 分/)[1]; sum += got;
      if (at0 === 'guess') assert.equal(got, 3);
      await settle(); assert.equal(await text('#go'), i < 5 ? '下一题' : '看总成绩'); await tap('#go');
    }
    assert.deepEqual(roles, ['edit', 'guess', 'edit', 'guess', 'edit', 'guess']);
    assert.equal(await screen(), 'final'); assert.match(await text('#final-title'), /没过关：9 \/ 18/); assert.match(await text('#final-text'), /差 3 分/);
    assert.equal(await ev(`document.querySelectorAll('#board button').length`), 6); await audit('总成绩'); await shot(`${w}-final`);
    await go('#board button:nth-of-type(2)'); assert.match(await text('#sheet-content'), /谜底是 香蕉.*第 1 次猜中得 3 分/); await audit('回看'); await tap('#sheet-actions button');
    await open(); assert.equal(await screen(), 'final', '刷新后仍是总成绩'); assert.match(await text('#final-title'), /9 \/ 18/);
    await go('#again'); assert.equal(await text('#target'), '熊猫'); assert.match(await text('#status'), /第 1\/6 题.*共 0 分/);
  });
  await check(`${w}×${h} 双人整局：每次换手先遮屏，轮流出题，满分过关`, async () => {
    await load(SEED, null); await tap('#duo');
    for (let i = 0; i < 6; i++) {
      const q = M.plan(SEED)[i], [me, you] = i % 2 ? '乙甲' : '甲乙';
      await settle(); assert.equal(await text('#cover-title'), `请交给${me}`); assert.equal(await pageHas(q.target), false, '接手前露出谜底'); if (!i) { await audit('出题交接'); await shot(`${w}-duo-cover`); }
      await tap('#take'); await settle(); assert.equal(await text('#target'), q.target);
      await tap('#grid button'); await publish(); await settle();
      assert.equal(await text('#cover-title'), `请交给${you}`); assert.equal(await pageHas(q.target), false, '交接页残留谜底');
      await tap('#take'); assert.equal(await text('#target'), ''); await guess(q.target); await go('#go');
    }
    assert.match(await text('#final-title'), /^过关：18 \/ 18/); await audit('双人总成绩');
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('刷新：单人草稿、猜题进度和结算都恢复，不重复计分', async () => {
  await tap(icon('animal')); await settle(); await tap(icon('bw')); await open();
  assert.equal(await screen(), 'edit'); assert.equal(await grid(), 'animal,bw,,|,,,|,,,'); assert.equal(await text('#target'), '熊猫');
  await skipToSecond(); await guess('面条'); await open();
  assert.equal(await screen(), 'guess'); assert.match(await text('#guess-title'), /第 2 版.*还能猜 2 次/); assert.match(await ev(`document.querySelector('#choices [data-word=面条]').getAttribute('aria-label')`), /已排除/);
  await guess('香蕉'); assert.match(await text('#status'), /共 2 分/);
  for (let i = 0; i < 2; i++) { await open(); assert.equal(await screen(), 'done'); assert.match(await text('#status'), /共 2 分/); }
  await go('#go'); await settle(); await open(); assert.match(await text('#status'), /第 3\/6 题.*共 2 分/);
});
await check('刷新：双人局先回遮屏页，接手后草稿还在', async () => {
  await load(SEED, 'duo'); await tap(icon('animal')); await open();
  assert.equal(await screen(), 'cover'); assert.equal(await pageHas('熊猫'), false); assert.match(await text('#cover-title'), /甲/);
  await go('#take'); assert.equal(await grid(), 'animal,,,|,,,|,,,');
});
await check('切到后台：双人局立刻遮屏并收起弹层，草稿保留；单人局不打断', async () => {
  await load(SEED, 'duo'); await tap(icon('animal')); await tap('#check'); assert.equal(await isOpen(), true);
  await background(); await sleep(50); assert.equal(await screen(), 'cover'); assert.equal(await isOpen(), false); assert.equal(await pageHas('熊猫'), false);
  await go('#take'); assert.equal(await grid(), 'animal,,,|,,,|,,,'); await settle(); await publish(); await go('#take'); await background();
  assert.equal(await screen(), 'cover'); assert.match(await text('#take'), /我是乙/);
  await load(); await tap(icon('animal')); await background(); assert.equal(await screen(), 'edit');
});
await check('回首页可继续；有未完的局时开新局要确认', async () => {
  await tap(icon('animal')); await tap('#menu'); await tap('#sheet-actions button:last-child'); assert.equal(await screen(), 'home');
  await settle(); await audit('首页有存档'); await shot('320-resume'); assert.match(await text('#resume'), /继续一人局（标准），第 1 题/);
  await open(); assert.equal(await screen(), 'home', '主动离开后刷新停在首页');
  await tap('#duo'); assert.equal(await title(), '开始新的一局？'); await tap('#sheet-actions button:first-child');
  await tap('#resume'); assert.equal(await screen(), 'edit'); assert.equal(await grid(), 'animal,,,|,,,|,,,');
  await go('#menu'); await tap('#sheet-actions button:last-child'); await go('#duo'); await tap('#sheet-actions button:last-child'); assert.equal(await screen(), 'cover');
});
await check('存档损坏：回到首页并说明，不报错', async () => {
  for (const bad of ['{', '{"v":1}', 'null']) {
    await ev(`localStorage.setItem('tubiao-fanyishe:match',${J(bad)})`); await open();
    assert.equal(await screen(), 'home'); assert.match(await toastText(), /已失效/); assert.equal(await ev(`document.getElementById('resume').hidden`), true);
  }
});
await check('存储不可用：首页提示，仍能玩；中途存满时提示且不留旧档', async () => {
  const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window,'localStorage',{get(){throw new Error('denied')}})` });
  try {
    await open(); assert.equal(await screen(), 'home'); assert.equal(await ev(`document.getElementById('warn').hidden`), false); await audit('存储提示'); await shot('320-nostore');
    await tap('#solo'); await skipToSecond(); await guess('香蕉'); assert.match(await text('#done-title'), /3 分/);
  } finally { await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier }); }
  await open(); await load(); await ev(`Storage.prototype.setItem=()=>{throw new Error('full')}`); await tap(icon('animal'));
  assert.match(await toastText(), /无法续玩/); assert.equal(await grid(), 'animal,,,|,,,|,,,'); assert.equal(await ev(`localStorage.getItem('tubiao-fanyishe:match')`), null);
});
await check('连点「下一题」只前进一题', async () => {
  await giveUp(); await settle(); const p = await at('#go'); await mash(p, 3);
  assert.match(await text('#status'), /第 2\/6 题/); assert.equal(await screen(), 'guess'); assert.match(await text('#guess-title'), /还能猜 3 次/);
});
// —— 第 5 轮：难度、例子、最好成绩与多标签页 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 首页难度与例子：答错也能走完`, async () => {
    await load(SEED, null); await audit('首页'); await shot(`${w}-home`);
    assert.equal(await ev(`(()=>{const h=document.getElementById('home');return h.scrollHeight<=h.clientHeight+1})()`), true, '首页内容溢出');
    await tap('#demo'); await audit('例子一'); await shot(`${w}-demo1`); await tap('#sheet-actions button:nth-child(1)');
    assert.match(await text('#sheet-content'), /「斑马」说得通，可熊猫也/); await audit('例子二'); await shot(`${w}-demo2`);
    await tap('#sheet-actions button:nth-child(1)'); assert.match(await text('#sheet-content'), /不是「斑马」/);
    await tap('#sheet-actions button:nth-child(2)'); assert.equal(await title(), '对，是熊猫'); await audit('例子三');
    await tap('#sheet-actions button:first-child'); assert.equal(await screen(), 'home');
  });
  await check(`${w}×${h} 进阶：首版限三个图标，发布后放宽到五个，刷新后仍然有效`, async () => {
    await load(SEED, null); await tap('#levels [data-level=hard]'); await audit('首页进阶'); assert.match(await text('#level-text'), /3、5、8/);
    await tap('#duo'); await go('#take'); await settle();
    const rival = M.plan(SEED, undefined, 'all', true)[0].words.find(x => x !== '熊猫'); await tap(icon('animal')); await settle(); await tap(icon('bw')); await tap(icon('spot')); await tap(icon('red'));
    assert.match(await toastText(), /这一版最多放 3 个/); assert.equal(await text('#check'), '发布 3/3'); await audit('进阶编辑');
    await open(); await go('#take'); await settle(); assert.equal(await text('#check'), '发布 3/3');
    await publish(); await go('#take'); await guess(rival); await go('#take'); await settle(); assert.equal(await text('#check'), '发布 3/5');
    await tap(icon('red')); assert.equal(await text('#check'), '发布 4/5');
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('最好成绩：打完一局后记下，重玩同一套不计，难度分开记', async () => {
  const whole = async () => { for (let i = 0; i < 6; i++) { await settle(); if (await screen() === 'edit') await giveUp(); else await guess(target(SEED, i)); await go('#go'); } };
  await whole(); assert.match(await text('#final-title'), /9 \/ 18/); await go('#home-go'); assert.match(await text('#solo-text'), /最好 9 分/); assert.doesNotMatch(await text('#duo-text'), /最好/);
  await settle(); await audit('首页有成绩'); await tap('#levels [data-level=hard]'); assert.doesNotMatch(await text('#solo-text'), /最好/); await tap('#levels [data-level=normal]');
  const rec = () => ev(`JSON.parse(localStorage.getItem('tubiao-fanyishe:record'))`);
  assert.deepEqual((await rec()).recent, M.plan(SEED).map(q => q.target));
  await go('#resume'); await go('#again'); // 重玩后把记录改成 0，打完应仍是 0
  await ev(`(()=>{const k='tubiao-fanyishe:record',r=JSON.parse(localStorage.getItem(k));r.best={'solo-normal':0};localStorage.setItem(k,JSON.stringify(r))})()`);
  await open(); await whole(); assert.equal((await rec()).best['solo-normal'], 0);
  await ev(`localStorage.setItem('tubiao-fanyishe:record','[{')`); await open(); assert.equal(await screen(), 'final', '跨局记录损坏不影响对局');
});
await check('两个标签页：旧页立刻停下，不覆盖新进度，接手后续上', async () => {
  await tap(icon('animal')); await settle();
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(BASE)}`, { method: 'PUT' })).json();
  const w2 = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { w2.onopen = r; });
  let n = 0; const ev2 = expression => new Promise(yes => { const id = ++n, f = m => { const d = JSON.parse(m.data); if (d.id === id) { w2.removeEventListener('message', f); yes(d.result.result.value); } }; w2.addEventListener('message', f); w2.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })); });
  const cell = `(document.querySelector('#slots .slot')||{dataset:{}}).dataset.icon`;
  try {
    for (let i = 0; i < 50 && await ev2(cell) !== 'animal'; i++) await sleep(100);
    assert.equal(await ev2(cell), 'animal', '第二页读到同一局'); assert.equal(await screen(), 'edit', '只打开第二页不影响第一页');
    await ev2(`document.querySelector('#grid [data-icon=bw]').click()`);
    for (let i = 0; i < 30 && await ev(`document.getElementById('stale').hidden`); i++) await sleep(100);
    assert.equal(await ev(`document.getElementById('stale').hidden`), false, '第一页应停下'); assert.equal(await pageHas('熊猫'), false);
    await cdp('Page.bringToFront');
    await settle(); await audit('多标签页'); await shot('320-stale');
    await tap('#takeover'); assert.equal(await screen(), 'edit'); assert.equal(await grid(), 'animal,bw,,|,,,|,,,');
    for (let i = 0; i < 30 && await ev2(`document.getElementById('stale').hidden`); i++) await sleep(100);
    assert.equal(await ev2(`document.getElementById('stale').hidden`), false, '第二页随之停下');
    // 事件没送到时，保存前的核对也能挡住覆盖
    const other = await ev(`(()=>{const k='tubiao-fanyishe:match',d=JSON.parse(localStorage.getItem(k));d.tab='x';const s=JSON.stringify(d);localStorage.setItem(k,s);return s})()`);
    await settle(); await tap(slot(0, 1)); assert.equal(await ev(`document.getElementById('stale').hidden`), false); assert.equal(await ev(`localStorage.getItem('tubiao-fanyishe:match')`), other);
  } finally { w2.close(); await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`); }
});
// —— 第 6 轮：教 AI、焦点与播报、旧存档 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 教 AI：结算页教会，笔记可忘掉，下一局生效`, async () => {
    for (const [g, s, t, id] of [[0, 0, 1, 'animal'], [0, 1, 3, 'sharp'], [1, 0, 1, 'vehicle'], [1, 1, 5, 'fast']]) { await tap(slot(g, s)); await settle(); await tap(`#tabs button:nth-child(${t})`); await tap(icon(id)); }
    await publish(); assert.match(await text('#cover-title'), /老虎/); assert.match(await text('#cover-why'), /AI 不知道熊猫可以是「尖锐」，熊猫和「快速」的交通有关/); await audit('没认出'); await shot(`${w}-missed`);
    await go('#take'); await giveUp(); await settle(); await audit('可教'); const b = i => `#ledger .teach button:nth-of-type(${i})`;
    await tap(b(1)); await tap(b(2)); assert.equal(await ev(`document.querySelectorAll('#ledger .teach [aria-pressed=true]').length`), 2); await shot(`${w}-teach`);
    await tap(b(2)); await tap(b(2)); await open(); assert.equal(await ev(`document.querySelectorAll('#ledger .teach [aria-pressed=true]').length`), 2, '刷新后仍记得');
    await go('#menu'); await tap('#sheet-actions button:last-child'); await go('#notes'); assert.match(await text('#sheet-content'), /2 条/); await audit('笔记'); await shot(`${w}-notes`);
    await settle(); await tap('#sheet-content .teach button:nth-child(2)'); assert.match(await text('#sheet-content'), /1 条/); await tap('#sheet-actions button');
    await open(); await tap('#solo'); await tap('#sheet-actions button:last-child'); await settle();
    await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(3)'); await tap(icon('sharp')); await publish();
    assert.match(await text(await screen() === 'cover' ? '#cover-why' : '#ledger'), /「熊猫」「老虎」同为 6 分/);
    assert.doesNotMatch(await text('#app'), /不知道|没认出/);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('读屏：换屏焦点有着落，放置移除有播报，线索按组命名，交接页不留谜底', async () => {
  const focus = () => ev(`document.activeElement.id||document.activeElement.dataset.icon||document.activeElement.tagName`), said = () => text('#speech');
  assert.equal(await focus(), 'edit-title'); assert.equal(await ev(`document.activeElement.getAttribute('aria-label')`), '谜底，熊猫，还能猜 3 次');
  await tap('#veil'); assert.equal(await ev(`document.getElementById('edit-title').getAttribute('aria-label')`), '谜底，已遮住，还能猜 3 次'); await tap('#veil');
  await ev(`(()=>{const b=document.querySelector('${icon('animal')}');b.focus();b.click()})()`); assert.equal(await focus(), 'bw', '换类别后焦点丢失'); assert.equal(await said(), '动物放入第 1 组，共 1 个图标');
  await settle(); await tap(icon('bw')); await tap(slot(0, 1)); assert.equal(await said(), '已从第 1 组移除黑白，共 1 个图标'); await tap('#undo'); assert.equal(await said(), '已撤销，共 2 个图标');
  await tap('#check'); assert.equal(await ev(`document.querySelector('#sheet .clue').getAttribute('aria-label')`), '第 1 组：动物，黑白');
  await load(SEED, 'duo'); await tap(icon('animal')); await publish(); assert.equal(await focus(), 'cover-title'); assert.equal(await said(), ''); assert.equal(await pageHas('熊猫'), false);
  await go('#take'); assert.equal(await focus(), 'guess-title'); assert.equal(await ev(`document.querySelector('#clues .crow').getAttribute('aria-label')`), '第 1 组，谜底本身');
  await go('#confirm'); assert.match(await toastText(), /先选/); await sleep(2300); assert.equal(await toastText(), '', '过时提示要清掉');
  const bare = await ev(`[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!(b.getAttribute('aria-label')||b.textContent).trim()).length`); assert.equal(bare, 0);
});
await check('第 5 轮的旧存档：扩充题库后照常续玩', async () => {
  const q = M.plan(7, 8)[0];
  const old = { v: 1, id: 'old', mode: 'duo', level: 'normal', seed: 7, draft: null, games: [{ target: q.target, versions: [], guesses: [], gaveUp: 'author' }], away: false, rerun: false, tab: 'x' };
  await ev(`localStorage.setItem('tubiao-fanyishe:match',${J(J(old))})`); await open();
  assert.equal(await screen(), 'done'); assert.match(await text('#ledger'), new RegExp(q.target)); await go('#go'); await go('#take'); assert.equal(await text('#target'), M.plan(7, 8)[1].target);
});
// —— 第 7 轮：熟练难度、本局回顾、同题链接 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${w}×${h} 熟练难度整局、回顾、发给朋友，对方打开后同样六题`, async () => {
    await load(SEED, null); await tap('#levels [data-level=mid]'); assert.match(await text('#level-text'), /4、6、8/); await audit('首页熟练');
    await tap('#duo');
    for (let i = 0; i < 6; i++) {
      await go('#take'); await settle(); assert.match(await text('#check'), /\/4$/);
      await tap('#grid button'); if (i !== 2) { await settle(); await tap('#grid button'); } await publish(); await go('#take'); await guess(target(SEED, i)); await go('#go');
    }
    assert.match(await text('#recap'), new RegExp(`甲出题共得 9 分，乙出题共得 9 分。最精炼的线索：第 1 题，2 个图标说出「熊猫」。当时还有 2 个词同样说得通，很有默契`));
    assert.equal(await ev(`document.querySelectorAll('#recap svg').length`), 2); await audit('回顾'); await shot(`${w}-recap`); await go('#board button:nth-of-type(6)'); assert.match(await title(), /第 6 题/); await tap('#sheet-actions button');
    await go('#share'); await audit('发给朋友'); await shot(`${w}-share`);
    const msg = await ev(`document.querySelector('#sheet textarea').value`), link = msg.split('\n').pop();
    assert.match(msg, /两人局 · 熟练\n18\/18 分，过关（3 3 3 3 3 3）/); assert.equal(link, `${BASE}?six=mid-${BANK}-${SEED}`);
    M.plan(SEED).forEach(q => assert.ok(!msg.includes(q.target), '战绩泄露谜底'));
    await go('#copy'); await sleep(200); assert.match(await text('#sheet-content'), /已复制|手动复制/); assert.equal(await isOpen(), true); await tap('#sheet-actions button');
    // 朋友那边：没有存档
    await visit(link); assert.equal(await screen(), 'home'); assert.match(await text('#home-text'), /朋友发来了六题，熟练/); await audit('受邀首页'); await shot(`${w}-invite`);
    await tap('#solo'); assert.equal(await text('#target'), '熊猫'); assert.match(await text('#check'), /\/4$/); assert.equal(await ev('location.search'), '');
    await settle(); await tap(icon('animal')); await visit(BASE, true); assert.equal(await grid(), 'animal,,,|,,,|,,,', '开局后刷新照常续玩');
    // 自己有没玩完的局时收到链接：旧局不丢，确认后才换
    const other = `${BASE}?six=hard-12-${range.find(s => M.plan(s, 12)[0].target === "熊猫")}`;
    await visit(other, true); assert.equal(await screen(), 'home'); assert.equal(await ev(`document.getElementById('resume').hidden`), false); await audit('受邀且有旧局'); await shot(`${w}-invite-resume`);
    assert.equal(await ev(`(()=>{const h=document.getElementById('home');return h.scrollHeight<=h.clientHeight+1})()`), true, '受邀首页溢出');
    await tap('#resume'); assert.equal(await grid(), 'animal,,,|,,,|,,,'); assert.equal(await ev('location.search'), '');
    await visit(other, true); await tap('#decline'); assert.equal(await ev(`document.getElementById('who').hidden`), false); assert.match(await text('#home-text'), /用图标说出/);
    await visit(other, true); await tap('#solo'); await tap('#sheet-actions button:last-child'); assert.equal(await text('#target'), '熊猫'); assert.match(await text('#check'), /\/3$/);
    await visit(BASE + '?six=bad-1-1'); assert.equal(await screen(), 'home'); assert.match(await toastText(), /读不出来/);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('下一步提示随进展变化；音效可关，刷新后仍关着；宽屏左右分栏', async () => {
  assert.match(await text('#hint'), /第 1 组选一个物类/); await tap(icon('animal')); assert.match(await text('#hint'), /什么样/); await settle(); await tap(icon('bw')); assert.match(await text('#hint'), /可以发布了/);
  await go('#menu'); assert.equal(await text('#sound'), '音效：开'); await audit('菜单'); await go('#sound'); assert.equal(await text('#sound'), '音效：关'); await tap('#sheet-actions button');
  await open(); await go('#menu'); assert.equal(await text('#sound'), '音效：关'); await tap('#sheet-actions button');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  try {
    const box = s => ev(`(()=>{const r=document.querySelector(${J(s)}).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()`);
    await audit('宽屏出题'); await shot('1280-edit'); assert.ok((await box('.palette'))[0] >= (await box('#slots'))[2], '图标库应在右侧');
    await load(SEED, 'duo'); await tap(icon('animal')); await publish(); await go('#take'); await audit('宽屏猜题'); await shot('1280-guess'); assert.ok((await box('#choices'))[0] >= (await box('#clues'))[2], '候选词应在右侧');
    assert.equal(await text('#hint'), '');
  } finally { await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); }
});
