// 第 20 到 23 轮：每周主题、成绩回看、误会提醒与练习
import assert from 'node:assert/strict';
import { M, C, S, target, SEED, PANDAS, sleep, BASE, cdp, ev, J, at, down, up, tap, slot, icon, settle, isOpen, title, toastText, shot, open, load, saved, text, screen, go, publish, guess, giveUp, check, audit, type, pick, R18, picReady, linkIn, D23, A23, ICON23, BOOK23 } from './kit.mjs';

// —— 第 20 轮：每周主题、调换攒着的谜题、抽词避开近几局写过的 ——
const goto20 = async url => { await ev('window.__old=1'); await cdp('Page.navigate', { url }); for (let i = 0; i < 80; i++) { await sleep(60); if (await Promise.race([ev(`!window.__old&&document.readyState==='complete'&&!!document.querySelector('#grid button')`).catch(() => false), sleep(3000)])) return settle(); } throw new Error('页面未就绪'); };
/* 把浏览器里的日期拨到某一天中午，跑完还原 */
const onDay = async (day, fn) => {
  const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,o=new D('${day}T12:00:00')-D.now();globalThis.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(D.now()+o)}}}` });
  try { return await fn(); } finally { await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier }); }
};
const playOut = async six => { for (let i = 0; i < 6; i++) { await settle(); if (await screen() === 'edit') await giveUp(); else await guess(six[i].target); await go('#go'); } };
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await check(`${V} 每周主题：开局、刷新续玩、记分、再玩不计；补上一周的；换周后换主题`, async () => {
    const W1 = '2027-01-11', W0 = '2027-01-04', set = C.weekly(W1), six = M.plan(set.seed, set.bank, set.deck), log = () => ev(`JSON.parse(localStorage.getItem('tubiao-fanyishe:record')).weekly`);
    await onDay('2027-01-17', async () => { // 周日，仍算前一个周一的那一周
      await load(SEED, null); assert.equal(await text('#weekly'), '每周主题' + set.theme.name); await audit('首页'); await shot(`${w}-weekly-home`);
      await tap('#weekly'); assert.equal(await title(), '本周主题：海边假日'); assert.equal(await ev(`document.querySelectorAll('[data-week]').length`), 2, '上线以前的不列'); await settle(); await audit('主题说明'); await shot(`${w}-weekly`);
      await tap('#sheet-actions button:last-child'); assert.equal(await text('#target'), six[0].target); assert.deepEqual(await log(), { [W1]: null }); await open(); assert.equal(await text('#target'), six[0].target);
      await go('#menu'); await tap('#sheet-actions button:last-child'); assert.equal(await text('#resume'), '继续每周主题（熟练），第 1 题'); await go('#weekly'); assert.equal(await screen(), 'edit', '没玩完时直接接着玩');
      await settle(); await giveUp(); assert.equal(await ev(`document.querySelectorAll('.asks').length`), 0, '人人同题，不给发谜题'); await go('#go'); for (let i = 1; i < 6; i++) { await settle(); if (await screen() === 'edit') await giveUp(); else await guess(six[i].target); await go('#go'); }
      assert.deepEqual(await log(), { [W1]: 9 }); assert.match(await text('#final-text'), /^每周主题「海边假日」。/); assert.match(await text('#board .seed'), /熟练难度 · 主题「海边假日」/); await settle(); await audit('主题成绩'); await shot(`${w}-weekly-final`);
      await go('#share'); assert.match(await ev(`document.querySelector('#sheet textarea').value`), /每周主题 · 熟练 · 主题「海边假日」[\s\S]*six=mid-28-\d+-seaside$/); await tap('#sheet-actions button'); await go('#home-go'); assert.equal(await text('#weekly-text'), '海边假日 · 9 分'); await settle(); await audit('有成绩的首页');
      await go('#weekly'); assert.match(await text('#sheet'), /得 9 分.*不计成绩/); await go(`[data-week="${W0}"]`); assert.equal(await title(), '1 月 4 日那一周：上班的日子'); await settle(); await audit('前一周'); await tap('#sheet-actions button:last-child');
      const old = C.weekly(W0), before = M.plan(old.seed, old.bank, old.deck); assert.equal(await text('#target'), before[0].target); await playOut(before); assert.deepEqual(await log(), { [W0]: 9, [W1]: 9 });
      await go('#home-go'); await go('#weekly'); await go('#sheet-actions button:last-child'); await playOut(six.map(q => ({ target: q.target }))); assert.deepEqual(await log(), { [W0]: 9, [W1]: 9 });
    });
    await onDay('2027-01-18', async () => { await open(); if (await screen() !== 'home') await go('#home-go'); assert.equal(await text('#weekly-text'), '童年'); await go('#weekly'); assert.match(await text(`[data-week="${W1}"]`), /海边假日.*9 分/); });
  });
  await check(`${V} 攒着的谜题往前挪：连着点到第一道，次序存下来，发出去也是这个次序`, async () => {
    const list = ['火锅', '寿司', '一二三四五六七八九十'].map(target => ({ target, topic: '不限', words: [], snapshot: [{ no: 1, cls: 'food', attrs: ['red', 'hot', 'round'] }] })), names20 = () => ev(`[...document.querySelectorAll('#bundle-box strong')].map(b=>b.textContent).join()`);
    await load(SEED, null); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ bundle: list.map(R18.encode) }))})`); await open(); await tap('#bundle'); await settle(); await audit('攒着的三道'); await shot(`${w}-bundle-move`);
    assert.equal(await ev(`document.querySelectorAll('.brow:nth-child(2) .up').length`), 0, '第一道没有往前'); await tap('.brow:nth-child(4) .up'); assert.equal(await names20(), '火锅,一二三四五六七八九十,寿司'); assert.equal(await ev(`document.activeElement.getAttribute('aria-label')`), '「一二三四五六七八九十」往前挪一道'); await tap('.brow:nth-child(3) .up'); assert.equal(await names20(), '一二三四五六七八九十,火锅,寿司'); assert.match(await text('#bundle-box p'), /现在是第 1 道/); assert.equal(await isOpen(), true);
    await open(); await tap('#bundle'); assert.equal(await names20(), '一二三四五六七八九十,火锅,寿司'); await go('.brow:nth-child(3) button:last-child'); assert.equal(await names20(), '一二三四五六七八九十,寿司', '拿掉的是火锅'); await go('#sheet-actions button:last-child'); await picReady(); assert.deepEqual(R18.decodeSet((await linkIn()).split('ask=')[1]).map(q => q.target), ['一二三四五六七八九十', '寿司']);
  });
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await check('朋友发来的正好是本周主题或今天的题：算数，第二次不算；两人玩不算；教过的联想不带进去', async () => {
  const set = C.weekly('2027-01-11'), link = `${BASE}?six=mid-${set.bank}-${set.seed}-${set.deck}`, taught = { 天鹅: { attrs: ['hot'], links: {} } };
  await onDay('2027-01-13', async () => {
    await load(SEED, null); await goto20(link); assert.match(await text('#home-text'), /熟练难度，主题「海边假日」/); await audit('受邀玩主题'); await tap('#duo'); await sleep(100); let m = await saved('match'); assert.deepEqual([m.mode, m.weekly], ['duo', null]); assert.deepEqual((await saved('record')).weekly, {});
    await ev(`localStorage.clear();Storage.prototype.setItem=()=>{}`); await goto20(link); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ taught }))})`); await goto20(link); await tap('#solo'); m = await saved('match'); assert.deepEqual([m.weekly, m.daily, m.taught], ['2027-01-11', null, {}]); assert.deepEqual((await saved('record')).weekly, { '2027-01-11': null }); assert.equal((await saved('record')).last, null);
    await go('#menu'); await tap('#sheet-actions button:last-child'); await go('#card'); await go('#sheet-actions button:last-child'); await goto20(link); await tap('#solo'); if (await isOpen()) await go('#sheet-actions button:last-child'); assert.match(await toastText(), /不计成绩/); assert.equal((await saved('match')).weekly, null);
    await ev(`localStorage.clear();Storage.prototype.setItem=()=>{}`); await goto20(`${BASE}?six=mid-${C.dailyBank('2027-01-13')}-${C.dailySeed('2027-01-13')}`); await tap('#solo'); assert.equal((await saved('match')).daily, '2027-01-13');
  });
});
await check('抽谜底会避开近几局写过的；全写过时照样抽得出', async () => {
  const all = await ev(`TY.ideas.TOPICS.find(t=>t.name==='吃喝').words`), left = all.slice(0, 2);
  await load(SEED, null); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ drawn: all.slice(2) }))})`); await open(); await tap('#card'); await go('#topics [data-topic=吃喝]'); const got = new Set(); for (let i = 0; i < 8; i++) { await tap('#idea'); got.add(await ev(`document.getElementById('pen').value`)); }
  assert.deepEqual([...got].sort(), [...left].sort()); const last = await ev(`document.getElementById('pen').value`); await tap('#written'); assert.equal((await saved('record')).drawn.at(-1), last);
  await ev(`localStorage.clear();localStorage.setItem('tubiao-fanyishe:record',${J(J({ drawn: all }))});Storage.prototype.setItem=()=>{}`); await open(); await tap('#card'); await go('#topics [data-topic=吃喝]'); await tap('#idea'); assert.ok(all.includes(await ev(`document.getElementById('pen').value`)));
});
// —— 第 21 轮：玩法说明分段、逢节的主题、每日和每周的成绩 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const opened = () => ev(`[...document.querySelectorAll('.folds details')].filter(d=>d.open).map(d=>d.dataset.part).join()`), first = () => ev(`document.querySelector('.folds details').dataset.part`), inside = sel => ev(`(()=>{const a=document.querySelector(${J(sel)}).getBoundingClientRect(),b=document.getElementById('sheet-content').getBoundingClientRect();return a.top>=b.top-1&&(a.bottom<=b.bottom+1||a.height>b.height)})()`);
  await check(`${V} 玩法说明：分段折叠，点开看得到；对局中先列正在玩的那一种`, async () => {
    await load(SEED, null); await go('#home-help'); await settle(); assert.equal(await opened(), 'base'); await audit('玩法'); await shot(`${w}-help21`);
    assert.equal(await ev(`document.querySelectorAll('.folds details').length`), 16); assert.equal(await ev(`(()=>{const s=document.getElementById('sheet-content');return s.scrollWidth<=s.clientWidth})()`), true);
    await tap('[data-part=base] summary'); assert.equal(await opened(), ''); await tap('[data-part=quick] summary'); await sleep(100); assert.equal(await opened(), 'quick'); assert.ok(await inside('[data-part=quick]'), '靠下的一段展开后要滚进来');
    await ev(`document.querySelector('[data-part=relay] summary').focus()`); for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); assert.equal(await opened(), 'relay,quick', '键盘也能展开'); await go('#sheet-actions button');
    for (const mode of ['solo', 'few', 'card', 'free', 'pair']) { await load(SEED, mode); if (await screen() === 'cover') await go('#take'); await go('#help'); assert.deepEqual([await first(), await opened()], [mode, mode]); if (mode === 'free') { await settle(); await audit('对局中的玩法'); await shot(`${w}-help21-free`); } }
    await onDay('2027-01-13', async () => { await load(SEED, null); await tap('#daily'); await go('#sheet-actions button:last-child'); await go('#help'); assert.deepEqual([await first(), await opened()], ['daily', 'daily']); });
  });
  await check(`${V} 逢节的主题：春节那一周换成过年过节，说明里写明；六题和口令一致`, async () => {
    const set = C.weekly('2027-02-01'), six = M.plan(set.seed, set.bank, set.deck); assert.equal(set.deck, 'festive');
    await onDay('2027-02-07', async () => {
      await load(SEED, null); assert.equal(await text('#weekly-text'), '过年过节'); await tap('#weekly'); assert.match(await text('#sheet-content'), /^这一周有春节。六题出自/); await settle(); await audit('春节那一周'); await shot(`${w}-feast`);
      await tap('#sheet-actions button:last-child'); await sleep(100); assert.equal(await text('#target'), six[0].target); assert.equal((await saved('match')).deck, 'festive');
    });
    await onDay('2027-02-08', async () => { await open(); await go('#menu'); await tap('#sheet-actions button:last-child'); assert.equal(await text('#weekly-text'), '宅在家'); await go('#weekly'); await go('[data-week="2027-02-01"]'); assert.deepEqual([await isOpen(), await screen(), await text('#target')], [false, 'edit', six[0].target], '那一周没玩完，点了直接接着玩'); await giveUp(); for (let i = 1; i < 6; i++) { await go('#go'); if (await screen() === 'edit') await giveUp(); else { await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); await tap('#sheet-actions button:last-child'); } } await go('#go'); await go('#home-go'); await go('#weekly'); await go('[data-week="2027-02-01"]'); assert.match(await text('#sheet-content'), /^那一周有春节。/); });
  });
  await check(`${V} 每日和每周的成绩：没玩过不显示；按月翻看，翻到头停住；清空战绩后还在；玩完一局就更新`, async () => {
    await load(SEED, null); await go('#profile-go'); assert.equal(await ev(`!!document.getElementById('history')`), false);
    const daily = { '2026-12-30': 9, '2026-12-31': 12, '2027-01-01': 18, '2027-01-02': null, '2027-01-11': 14, '2027-01-12': 15 }, weekly = { '2026-12-28': 16, '2027-01-04': null };
    await onDay('2027-01-13', async () => {
      await load(SEED, null); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ daily, weekly }))})`); await open(); await go('#profile-go'); assert.equal(await text('#history'), '每日和每周的成绩每日挑战完成 5 天，正连续 2 天'); assert.equal(await ev(`document.querySelectorAll('#sheet-actions button').length`), 1, '没有战绩可清'); await settle(); await audit('档案里的入口'); await shot(`${w}-history-door`);
      await tap('#history'); await settle(); assert.match(await text('#sheet-content'), /完成 5 天，过关 4 天，平均 13.6 分，最长连续 3 天。每周主题完成 1 周，平均 16.0 分。/); await audit('一月'); await shot(`${w}-history-jan`);
      const cells = () => ev(`[...document.querySelectorAll('.cal td.pass,.cal td.fail,.cal td.open')].map(d=>d.className+d.querySelector('small').textContent+d.querySelector('b').textContent).join()`), weeks = () => ev(`[...document.querySelectorAll('.weeks b')].map(b=>b.textContent).join()`), nav = i => `.month button:${i}-child`;
      assert.deepEqual([await cells(), await weeks()], ['pass118,open2–,pass1114,pass1215', '过年过节,上班的日子']); assert.equal(await text('.cal .today small'), '13'); assert.equal(await ev(`document.querySelector('.month button:last-child').disabled`), true);
      const was = await ev(`document.querySelector('.month').getBoundingClientRect().top`); await tap(nav('first')); assert.equal(await text('.month strong'), '2026 年 12 月'); assert.deepEqual([await cells(), await weeks()], ['fail309,pass3112', '过年过节']); assert.equal(await ev(`document.querySelector('.month').getBoundingClientRect().top`), was, '翻月时按钮不跳'); assert.equal(await ev(`document.querySelector('.month button').disabled`), true); await audit('十二月'); await shot(`${w}-history-dec`);
      await tap(nav('last')); assert.equal(await text('.month strong'), '2027 年 1 月'); await tap('#sheet-actions button:first-child'); assert.equal(await title(), '战绩档案'); await tap('#sheet-actions button:last-child');
      await go('#daily'); await go('#sheet-actions button:last-child'); await playOut(M.plan(C.dailySeed('2027-01-13'), C.dailyBank('2027-01-13'))); await go('#home-go'); await go('#profile-go'); assert.match(await text('#history'), /完成 6 天，正连续 3 天/); await go('#sheet-actions button:first-child'); await go('#sheet-actions button:last-child'); await go('#profile-go'); await go('#history'); assert.match(await cells(), /fail today139$/);
    });
  });
}
// —— 第 22 轮：常被误会的图标 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const entry = (id, mode, traps, mate = '') => ({ id, mode, level: 'normal', day: '2026-12-30', sum: 9, mine: [3, 2, 1, 7], theirs: mode === 'solo' ? [3, 3, 2, 8] : null, same: null, best: null, mate, said: [], traps });
  await check(`${V} 常被误会的图标：猜错的一局打完，结算给出分开的说法，档案里汇总，教过就不再列`, async () => {
    const seed = PANDAS.find(s => { const g = M.plan(s)[0]; return g.words.includes('老虎'); }); await load(seed); await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(2)'); await tap(icon('stripe')); await publish(); assert.equal(await screen(), 'cover'); assert.ok(!/分开，可以/.test(await text('#cover')), '还没猜完，不给说法');
    const wrong = (await text('#cover-title')).match(/「(.+)」/)[1]; await go('#take'); await giveUp(); assert.match(await text('#ledger'), new RegExp(`要和「${wrong}」分开，可以用「.+」，或加一组「.+」。(想和另外五个词都分开，把「.+」「.+」一起用。)?`)); await settle(); await audit('结算里的说法'); await shot(`${w}-part`);
    for (let i = 1; i < 6; i++) { await go('#go'); if (await screen() === 'edit') await giveUp(); else { await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); await tap('#sheet-actions button:last-child'); } }
    await go('#go'); assert.deepEqual((await saved('record')).log[0].traps, [['熊猫', wrong, 'stripe', '']]); await go('#home-go'); await go('#profile-go'); await settle(); assert.match(await text('.traps'), new RegExp(`条纹1 次说「熊猫」时用它，被猜成「${wrong}」。要和`)); await ev(`document.querySelector('.traps').scrollIntoView()`); await audit('误会的图标'); await shot(`${w}-traps`); await tap('#sheet-actions button:last-child');
    await go('#resume'); await go('#board button'); await go('#sheet .teach button'); await go('#sheet-actions button'); await go('#home-go'); await go('#profile-go'); assert.equal(await ev(`!!document.querySelector('.traps')`), false, '教过的不再列');
  });
  await check(`${V} 误会的提醒：看词义和发布前提到上次的误会；两人局按搭档分开，和 AI 的不混`, async () => {
    const log = [entry('1', 'solo', [['熊猫', '老虎', 'stripe', ''], ['企鹅', '斑马', 'stripe', ''], ['熊猫', '斑马', 'yellow', 'plant']]), entry('2', 'duo', [['熊猫', '企鹅', 'cold', '']], '小林')], put = async (more = {}) => { await load(SEED, null); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J({ log, ...more }))})`); await open(); };
    const look = async id => { const p = await at(icon(id)); await down(p); await sleep(550); await up(); const t = await text('#sheet-content'); await go('#sheet-actions button:last-child'); return t; };
    await put(); await go('#profile-go'); await settle(); assert.equal(await ev(`document.querySelectorAll('.traps').length`), 2); assert.match(await text('.traps:last-of-type'), /条纹2 次[^]*黄色1 次说「熊猫」的相关植物时用它/); await ev(`document.querySelector('.drill-go:last-of-type').scrollIntoView({block:'end'})`); assert.ok((await ev(`[...document.querySelectorAll('.drill-go')].map(b=>b.getBoundingClientRect().height)`)).every(n => n >= 44)); await shot(`${w}-traps-both`); await tap('#sheet-actions button:last-child');
    await go('#solo'); await settle(); await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(2)'); assert.match(await look('stripe'), /以前用它说「企鹅」，被猜成「斑马」|以前用它说「熊猫」，被猜成「老虎」/); await tap(icon('stripe')); await go('#check'); assert.match(await text('#sheet-content'), /上次用「条纹」说这个词，被猜成「老虎」/); await settle(); await audit('发布前的提醒'); await shot(`${w}-again`); await tap('#sheet-actions button:first-child'); await tap(slot(0, 1)); await tap(icon('yellow')); await go('#check'); assert.ok(!/上次用/.test(await text('#sheet-content')), '黄色惹误会的是植物那组，放在谜底组不提醒');
    await put({ mate: '小林', mates: ['小林'] }); await go('#duo'); await go('#take'); await settle(); await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(4)'); assert.match(await look('cold'), /以前用它说「熊猫」，被猜成「企鹅」/); await tap('#tabs button:nth-child(2)'); assert.ok(!/以前用它/.test(await look('stripe')));
  });
}
// —— 第 23 轮：误会练习、最少图标标出分不清的词 ——
for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
  const V = `${w}×${h}`;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  const entry = (id, mode, traps, mate = '') => ({ id, mode, level: 'normal', day: '2026-12-30', sum: 9, mine: [3, 2, 1, 7], theirs: mode === 'solo' ? [3, 3, 2, 8] : null, same: null, best: null, mate, said: [], traps });
  const put = async rec => { await load(SEED, null); await ev(`localStorage.setItem('tubiao-fanyishe:record',${J(J(rec))})`); await open(); }, picks = () => ev(`[...document.querySelectorAll('.dkeys button')].map(b=>b.dataset.name)`);
  /* 按题面找出是哪一处误会，再从四个里挑对的或错的 */
  const answer = async (list, ok, taught = {}) => { const [, id, target, wrong] = (await text('.dtop')).match(/上次用「(.+?)」说「(.+?)」.*?被猜成「(.+?)」/), c = list.find(x => x[0] === target && x[1] === wrong && ICON23[x[2]].name === id); const names = await picks(); assert.equal(names.length, 4); return names.find(x => (D23.weigh({ target: c[0], wrong: c[1], id: c[2], cls: c[3] }, x, taught).kind === 'right') === ok); };
  await check(`${V} 误会练习：从档案进，答对答错各有说明，练会的记下来，回到档案；教过 AI 的不出`, async () => {
    const traps = [['熊猫', '老虎', 'stripe', ''], ['彩虹', '月亮', 'quiet', ''], ['熊猫', '斑马', 'yellow', 'plant']];
    await put({ log: [entry('1', 'solo', traps), entry('2', 'duo', [['章鱼', '水母', 'soft', '']], '小林')], taught: { 熊猫: { attrs: ['stripe'], links: {} } } });
    await go('#profile-go'); await settle(); const doors = () => ev(`[...document.querySelectorAll('.drill-go')].map(b=>b.textContent)`); assert.deepEqual(await doors(), ['练一练：换个图标再说一次（1 处）', '练一练：换个图标再说一次（2 处）']); for (const b of await ev(`[...document.querySelectorAll('.drill-go')].map(b=>{b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return[r.height>=44,r.left>=0&&r.right<=innerWidth&&b.scrollWidth<=b.clientWidth]})`)) assert.deepEqual(b, [true, true], '练习入口'); await shot(`${w}-drill-door`);
    await go('#profile .drill-go:last-of-type'); await settle(); assert.match(await title(), /^第 1\/2 题：怎么说「(熊猫|彩虹)」？$/); assert.equal(await ev('document.activeElement.id'), 'sheet-title'); await audit('练习题面'); await shot(`${w}-drill-ask`);
    await go(`.dkeys [data-name=${await answer(traps, false)}]`); assert.match(await text('#drill-say'), /才分得开。$/); assert.deepEqual((await saved('record')).drilled, []); await tap(`.dkeys button:nth-child(1)`); assert.equal(await ev(`document.querySelectorAll('.dkeys .bad').length`), 1, '只算第一次点的'); await settle(); await audit('答错'); await shot(`${w}-drill-bad`);
    await tap('#sheet-actions button:last-child'); assert.match(await title(), /^第 2\/2 题/); await go(`.dkeys [data-name=${await answer(traps, true)}]`); assert.match(await text('#drill-say'), /^分开了。/); await settle(); await audit('答对'); await shot(`${w}-drill-ok`); assert.equal((await saved('record')).drilled.length, 1);
    await tap('#sheet-actions button:last-child'); assert.equal(await title(), '分开 1 处，共 2 处'); await settle(); await audit('练习结果'); await shot(`${w}-drill-end`); await tap('#sheet-actions button:last-child');
    assert.match(await title(), /^第 1\/2 题/); await go(`.dkeys [data-name=${await answer(traps, true)}]`); await go('#sheet-actions button:last-child'); await go(`.dkeys [data-name=${await answer(traps, true)}]`); await go('#sheet-actions button:last-child'); assert.equal(await title(), '2 处误会都分开了'); await go('#sheet-actions button:last-child');
    assert.equal(await title(), '战绩档案'); assert.deepEqual(await doors(), ['练一练：换个图标再说一次（1 处）', '都练会了，再练一遍']); await open(); assert.equal((await saved('record')).drilled.length, 2, '刷新后还在'); await go('#profile-go'); assert.equal((await doors())[1], '都练会了，再练一遍');
    await go('#profile .drill-go'); assert.match(await text('#drill-say'), /搭档的想法可能不同/); await ev(`document.querySelector('.dkeys button').focus()`); for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); assert.equal(await ev('document.activeElement.textContent'), '看结果', '键盘作答后焦点落在下一步');
  });
  await check(`${V} 总成绩页进误会练习：刚打完的这局惹过误会才有，练完关掉还在原页`, async () => {
    const seed = PANDAS.find(s => M.plan(s)[0].words.includes('老虎')); await load(seed); await tap(icon('animal')); await settle(); await tap('#tabs button:nth-child(2)'); await tap(icon('stripe')); await publish(); await go('#take'); await giveUp();
    for (let i = 1; i < 6; i++) { await go('#go'); if (await screen() === 'edit') await giveUp(); else { await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); await tap('#sheet-actions button:last-child'); } }
    await go('#go'); assert.equal(await ev(`document.querySelectorAll('.drill-go').length`), 1); await ev(`document.querySelector('.drill-go').scrollIntoView()`); await settle(); await audit('总成绩里的入口'); await shot(`${w}-drill-final`); await tap('.drill-go'); const { traps } = (await saved('record')).log[0]; await go(`.dkeys [data-name=${await answer(traps, true)}]`); await go('#sheet-actions button:last-child'); assert.equal(await title(), '1 处误会都分开了'); await go('#sheet-actions button'); assert.deepEqual([await isOpen(), await screen()], [false, 'final']);
  });
  await check(`${V} 最少图标：分不清的词标上「≈」，提示上次用的图标；刷新后还在，换了图标提示跟着换`, async () => {
    const q = M.fewPlan(SEED)[0], cls = BOOK23[q.target].cls, tied = id => A23.guess({ seed: 1, words: q.words, guesses: [], snapshots: [[{ no: 1, cls, attrs: [id] }]] }).tied, id = Object.keys(ICON23).find(x => ICON23[x].kind === 'attr' && tied(x).length > 1 && tied(x).includes(q.target)), near = q.words.filter(x => tied(id).includes(x) && x !== q.target);
    const pick = async x => { await tap(`#tabs button:nth-child(${['class', 'color', 'shape', 'sense', 'move', 'scene'].indexOf(ICON23[x].cat) + 1})`); await settle(); await tap(icon(x)); }, marks = () => ev(`[...document.querySelectorAll('#words .near')].map(e=>e.textContent)`);
    await load(SEED, 'few'); assert.deepEqual(await marks(), []); await pick(id); await publish(); assert.equal(await screen(), 'cover'); await go('#take'); assert.deepEqual(await marks(), near.map(x => '≈' + x)); assert.equal(await text('#hint'), `上次用「${ICON23[id].name}」分不清标 ≈ 的词，避开它们`); await settle(); await audit('标出分不清的'); await shot(`${w}-few-near`);
    await open(); assert.equal(await screen(), 'cover'); await go('#take'); assert.equal((await marks()).length, near.length); const good = Object.keys(ICON23).find(x => ICON23[x].kind === 'attr' && tied(x).length === 1 && tied(x)[0] === q.target); await pick(good); assert.match(await text('#hint'), /AI 有把握才会猜/); await publish(); assert.equal(await text('#done-title'), 'AI 猜中了，得 2 分');
    const bad = Object.keys(ICON23).find(x => ICON23[x].kind === 'attr' && tied(x).length === 1 && tied(x)[0] !== q.target); if (bad) { await load(SEED, 'few'); await pick(bad); await publish(); await go('#take'); assert.deepEqual(await marks(), []); assert.equal(await text('#hint'), `上次用「${ICON23[bad].name}」更像「${tied(bad)[0]}」，换一个`); await settle(); await audit('猜错后的提示'); }
  });
}
