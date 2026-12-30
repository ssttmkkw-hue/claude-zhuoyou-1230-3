// 真实浏览器回归，无第三方依赖。运行：node tests/browser.mjs [截图目录]
// 需要 Node 22+ 与 Chrome；可用环境变量 CHROME 指定路径。站点挂在 /repo-name/ 子路径下。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const f = path.join(ROOT, p.replace(/^\/repo-name\//, '/').replace(/\/$/, '/index.html'));
  if (!p.startsWith('/repo-name/') || !f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/repo-name/`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ty-'));
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let failed = 0;
try {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let seq = 0; const wait = new Map(), problems = [], requests = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = wait.get(d.id); wait.delete(d.id); return d.error ? w.no(new Error(d.error.message)) : w.yes(d.result); }
    if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && /error|warning/.test(d.params.type)) problems.push('console ' + d.params.type);
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(d.params.entry.text);
    if (d.method === 'Network.requestWillBeSent') requests.push(d.params.request.url);
  };
  const cdp = (method, params = {}) => new Promise((yes, no) => { const id = ++seq; wait.set(id, { yes, no }); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async expression => {
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const J = JSON.stringify;
  // 返回元素中心点，并要求该点确实命中元素（未被遮挡、未出屏）
  const at = async sel => {
    const p = await ev(`(()=>{const e=document.querySelector(${J(sel)});if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return{x,y,hit:!!h&&(h===e||e.contains(h))}})()`);
    assert.ok(p && p.hit, `点不到 ${sel}`);
    return p;
  };
  const down = p => cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
  const move = p => cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y }] });
  const up = () => cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const tapAt = async p => { await down(p); await up(); await sleep(30); };
  // 弹层刚出现时按钮有连点保护，先等它结束
  const tap = async sel => { if (sel.startsWith('#sheet-actions')) await sleep(380); return tapAt(await at(sel)); };
  const slot = (g, s) => `#slots .row:nth-child(${g + 1}) .slot:nth-of-type(${s + 1})`;
  const icon = id => `#grid [data-icon=${id}]`;
  const settle = () => sleep(380); // 等类别切换保护期结束
  const grid = () => ev(`[...document.querySelectorAll('#slots .row')].map(r=>[...r.querySelectorAll('.slot')].map(b=>b.dataset.icon||'').join()).join('|')`);
  const isOpen = () => ev(`document.getElementById('sheet').open`);
  const title = () => ev(`document.getElementById('sheet-title').textContent`);
  const toastText = () => ev(`document.getElementById('toast').textContent`);
  const shot = async name => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64')); } };
  const load = async (seed = 1) => {
    const url = BASE + '?seed=' + seed;
    await cdp('Page.navigate', { url });
    for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`document.readyState==='complete'&&location.href===${J(url)}&&!!document.querySelector('#grid button')`)) return; }
    throw new Error('页面未就绪');
  };
  for (const d of ['Page', 'Runtime', 'Log', 'Network']) await cdp(d + '.enable');
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });

  const check = async (name, fn) => {
    try { await load(); await fn(); console.log('通过', name); }
    catch (e) { failed++; console.log('失败', name, '\n  ', e.message); }
  };
  const audit = async where => {
    const r = await ev(`(()=>{const top=document.querySelector('dialog[open]')||document,W=innerWidth,H=innerHeight,g=document.getElementById('grid');
      const small=[],off=[];top.querySelectorAll('button').forEach(b=>{if(!b.offsetParent&&!b.closest('dialog[open]'))return;const r=b.getBoundingClientRect(),n=b.id||b.textContent;if(r.width<44||r.height<44)small.push(n+' '+r.width.toFixed(1)+'×'+r.height.toFixed(1));if(r.left<0||r.right>W||(!g.contains(b)&&(r.top<0||r.bottom>H)))off.push(n)});
      const clipped=[...document.querySelectorAll('.slot span,#grid span,#words li,nav button,#tabs button,#clues span,#choices button,#confirm,#take,h1 small')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth).map(e=>e.textContent);
      return{small,off,clipped,over:document.documentElement.scrollWidth>W,vert:document.documentElement.scrollHeight>H,gridH:g.clientHeight}})()`);
    assert.deepEqual([r.small, r.off, r.clipped, r.over, r.vert], [[], [], [], false, false], where);
    return r.gridH;
  };

  for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
    const V = `${w}×${h}`;
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });

    await check(`${V} 布局、热区与各弹层`, async () => {
      for (const i of [1, 2, 3, 4]) { await tap(`#tabs button:nth-child(${i})`); assert.ok(await audit('类别' + i) >= 110, '图标库过矮'); }
      await tap('#help'); await audit('玩法'); await shot(`${w}-help`);
      await tap('#sheet-actions button'); assert.equal(await isOpen(), false);
    });

    await check(`${V} 拼熊猫线索、撤销重做、发布预览`, async () => {
      await tap('#check'); assert.equal(await title(), '还不能发布'); await tap('#sheet-actions button');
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
      await tap('#clear'); assert.equal(await grid(), ',,,|,,,|,,,'); await tap('#undo'); assert.equal(await grid(), full);
      await tap('#check'); assert.match(await title(), /发布这版线索/); await audit('检查'); await shot(`${w}-check`);
      assert.ok(!(await ev(`document.getElementById('sheet').textContent`)).includes('熊猫'), '预览泄露谜底');
      await tap('#sheet-actions button:first-child');
      await tap(slot(1, 0)); await tap('#check'); assert.match(await ev(`document.getElementById('sheet-content').textContent`), /第 2 组.*缺物类/);
    });

    await check(`${V} 误触：双击、滑离、长按后抬手`, async () => {
      const p = await at(icon('animal'));
      await tapAt(p); await tapAt(p);
      assert.equal(await grid(), 'animal,,,|,,,|,,,', '双击物类误放了属性');
      await settle();
      const q = await at(icon('bw'));
      await tapAt(q); await tapAt(q);
      assert.equal(await grid(), 'animal,bw,,|,,,|,,,'); assert.match(await toastText(), /已有/);
      await tap(slot(0, 2)); await tap(icon('spot'));
      const s1 = await at(slot(0, 1)); await tapAt(s1); await tapAt(s1);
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
  await check('换题可取消，确认后清空；遮住谜底后页面无谜底标记', async () => {
    await tap(icon('animal')); await tap('#next'); assert.equal(await title(), '换一题？');
    await tap('#sheet-actions button:first-child'); assert.equal(await grid(), 'animal,,,|,,,|,,,');
    await tap('#veil'); assert.equal(await ev(`document.querySelector('.target').textContent.includes('熊猫')`), false);
    await tap('#veil'); await tap('#next'); await tap('#sheet-actions button:last-child');
    await settle(); await tap('#next'); await tap('#sheet-actions button:last-child'); await settle(); await tap('#go');
    assert.equal(await grid(), ',,,|,,,|,,,'); assert.equal(await ev(`document.getElementById('target').textContent`), '西瓜');
    await settle(); await tap('#undo'); assert.equal(await grid(), ',,,|,,,|,,,', '撤销不应跨题');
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
  const text = sel => ev(`document.querySelector(${J(sel)}).textContent`);
  const screen = () => ev(`['cover','guess','done'].find(i=>!document.getElementById(i).hidden)||'edit'`);
  const go = async sel => { await settle(); await tap(sel); };
  // 首次发布有三个按钮：继续修改、给同伴猜、让 AI 猜；之后沿用所选猜者
  const publish = async who => {
    await tap('#check'); assert.equal(await title(), '发布这版线索？');
    const n = await ev(`document.querySelectorAll('#sheet-actions button').length`);
    await tap(`#sheet-actions button:nth-child(${n === 3 && who !== 'ai' ? 2 : n})`);
  };
  const clueIcons = () => ev(`[...document.querySelectorAll('#clues [data-icon]')].map(b=>b.dataset.icon).join()`);
  const guess = async w => { await go(`#choices [data-word=${w}]`); await tap('#confirm'); };
  const skipToSecond = async () => { await tap('#next'); assert.equal(await screen(), 'guess'); };

  for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
    const V = `${w}×${h}`;
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    await check(`${V} 同伴猜：发布、交接、排错、原样再发被拒、第二次猜中得 2 分`, async () => {
      await tap(icon('animal')); await settle(); await tap(icon('bw')); await publish();
      assert.equal(await screen(), 'cover'); await audit('交接'); await shot(`${w}-cover`);
      assert.equal(await ev(`document.documentElement.outerHTML.includes('熊猫')||!!document.querySelector('#slots [data-icon],#sheet [class]:not(.sheet-body)')`), false, '交接页残留谜底或草稿');
      await go('#take'); await audit('猜词'); await shot(`${w}-guess1`);
      assert.equal(await ev(`document.getElementById('target').textContent+document.getElementById('words').textContent`), '');
      await guess('斑马'); assert.equal(await screen(), 'cover'); assert.match(await text('#cover-text'), /斑马.*2 次/);
      await go('#take'); assert.equal(await screen(), 'edit'); assert.equal(await text('#target'), '熊猫');
      assert.equal(await text('#words .out'), '斑马'); assert.equal(await grid(), 'animal,bw,,|,,,|,,,'); await audit('回编'); assert.equal(await ev(`document.querySelector('#slots [aria-pressed=true]').getAttribute('aria-label')`), '第 1 组属性2，空'); assert.equal(await ev(`document.getElementById('toast').classList.contains('on')`), false); await shot(`${w}-rework`); await settle();
      await tap('#undo'); assert.equal(await grid(), 'animal,bw,,|,,,|,,,', '撤销越过了发布');
      await tap('#check'); assert.equal(await title(), '还不能发布'); assert.match(await text('#sheet-content'), /只换顺序不算/);
      await tap('#sheet-actions button');
      await tap(slot(1, 0)); await settle(); await tap(icon('plant')); await settle();
      await tap('#tabs button:nth-child(3)'); await tap(icon('slim')); await publish();
      await go('#take'); assert.equal(await ev(`document.querySelectorAll('#clues i').length`), 2, '新增标记'); await audit('第二猜'); await shot(`${w}-guess2`);
      await go('#choices [data-word=斑马]'); assert.match(await toastText(), /已排除/);
      await guess('熊猫'); assert.equal(await screen(), 'done'); assert.match(await text('#done-title'), /2 分/);
      await audit('结算'); await shot(`${w}-done`);
      await go('#go'); assert.equal(await screen(), 'guess');
    });
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
  await check('满线索（三组八图标）在 320 宽下不挤压', async () => {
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
    assert.equal(await clueIcons(), 'food,yellow'); await audit('单人猜');
    await guess('面条'); assert.equal(await screen(), 'guess'); assert.equal(await clueIcons(), 'food,yellow,plant,big,green');
    await guess('辣椒'); assert.match(await text('#guess-title'), /第 3 版.*1 次.*1 分/);
    await guess('西瓜'); assert.match(await text('#done-title'), /0 分/); assert.match(await text('#ledger'), /谜底是 香蕉/);
    assert.equal(await ev(`document.querySelectorAll('#ledger section').length`), 3);
    assert.match(await text('#ledger'), /「香蕉」.*「面条」.*同为 6 分.*第 2 组想说的是：高大的蕉树/); await audit('误判解释'); await shot('320-human-miss');
  });
  await check('单人猜：第三次猜中得 1 分；第一次猜中得 3 分', async () => {
    await skipToSecond(); await guess('面条'); await guess('辣椒'); await guess('香蕉'); assert.match(await text('#done-title'), /1 分/);
    await load(); await skipToSecond(); await guess('香蕉'); assert.match(await text('#done-title'), /3 分/);
  });
  await check('连点：确认猜测只算一次，发布键连点不会直接发布', async () => {
    await skipToSecond(); await go('#choices [data-word=面条]');
    const p = await at('#confirm'); await tapAt(p); await tapAt(p); await tapAt(p);
    assert.match(await text('#guess-title'), /还能猜 2 次/);
    await go('#choices [data-word=香蕉]'); const q = await at('#confirm'); await tapAt(q); await tapAt(q);
    assert.equal(await screen(), 'done', '连点跳过了结算');
    await load(); await tap(icon('animal')); await settle();
    const c = await at('#check'); await tapAt(c); await tapAt(c);
    assert.equal(await isOpen(), true); assert.equal(await screen(), 'edit');
  });
  await check('没选词不能确认；猜词页可看词义；放弃可取消，确认后 0 分', async () => {
    await skipToSecond(); await go('#confirm'); assert.match(await toastText(), /先选/); assert.match(await text('#guess-title'), /还能猜 3 次/);
    await tap('#clues button'); assert.equal(await title(), '食物'); assert.equal(await ev(`document.querySelectorAll('#sheet-actions button').length`), 1);
    await tap('#sheet-actions button');
    assert.equal(await text('#next'), '放弃'); await tap('#next'); await tap('#sheet-actions button:first-child'); assert.equal(await screen(), 'guess');
    await tap('#next'); await tap('#sheet-actions button:last-child'); assert.match(await text('#done-title'), /放弃.*0 分/);
  });
  await check('十二题走完一圈后出题与猜题对调', async () => {
    for (let i = 1; i <= 12; i++) {
      await settle(); assert.match(await text('#status'), new RegExp(`第 ${i} 题`)); assert.equal(await screen(), i % 2 ? 'edit' : 'guess');
      await tap('#next');
      if (i % 2 === 0) { await tap('#sheet-actions button:last-child'); await go('#go'); }
    }
    await settle(); assert.match(await text('#status'), /第 13 题/); assert.equal(await screen(), 'guess'); assert.equal(await ev(`!!document.querySelector('#choices [data-word=熊猫]')`), true);
  });
  // —— 第 3 轮：AI 猜者与误判解释 ——
  for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    await check(`${w}×${h} 让 AI 猜：平分误判、看解释、补副组后猜中得 2 分`, async () => {
      let word;
      for (let seed = 1; seed < 20; seed++) { // 找一个会抽错的种子
        await load(seed); await tap(icon('animal')); await settle(); await tap(icon('bw'));
        if (seed === 1) { await tap('#check'); await audit('选猜者'); await shot(`${w}-who`); await tap('#sheet-actions button:first-child'); }
        await publish('ai');
        if (await screen() === 'cover') break;
      }
      assert.equal(await screen(), 'cover'); word = (await text('#cover-title')).match(/「(.+)」/)[1];
      assert.ok(['斑马', '企鹅'].includes(word)); // 与熊猫并列的词
      assert.match(await text('#cover-why'), /同为 6 分，AI 抽签选了/); assert.equal(await text('#cover-why tfoot'), '合计66');
      await audit('AI 猜错'); await shot(`${w}-ai-miss`);
      await go('#take'); assert.equal(await text('#words .out'), word); await settle();
      await tap(slot(1, 0)); await settle(); await tap(icon('plant')); await settle();
      await tap('#tabs button:nth-child(3)'); await tap(icon('slim')); await tap('#check');
      assert.equal(await ev(`document.querySelectorAll('#sheet-actions button').length`), 2, '猜者选定后不再询问');
      await tap('#sheet-actions button:last-child');
      assert.equal(await screen(), 'done'); assert.match(await text('#done-title'), /AI 猜中了，得 2 分/);
      assert.match(await text('#ledger'), /「熊猫」10 分领先，「(斑马|企鹅)」只有 4 分/);
      await audit('AI 结算'); await shot(`${w}-ai-done`);
    });
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
  await check('AI 看到满线索仍猜错：八行解释不挤掉按钮；误导三次得 0 分', async () => {
    for (const [g, s, t, id] of [[0, 0, 1, 'animal'], [0, 1, 2, 'stripe'], [0, 2, 2, 'yellow'], [0, 3, 4, 'fast'], [1, 0, 1, 'place'], [1, 1, 2, 'green'], [2, 0, 1, 'sky'], [2, 1, 4, 'cold']]) {
      await tap(slot(g, s)); await settle(); await tap(`#tabs button:nth-child(${t})`); await tap(icon(id));
    }
    await publish('ai'); assert.match(await text('#cover-title'), /老虎/); assert.equal(await ev(`document.querySelectorAll('#cover-why tbody tr').length`), 8);
    await audit('满解释'); await shot('320-ai-full');
    for (const s of [3, 2]) { await go('#take'); await settle(); await tap(slot(0, s)); await publish('ai'); }
    assert.match(await text('#done-title'), /三次都没猜中，得 0 分/);
  });
  await check('同一种子重开，AI 的选择相同；连点「让 AI 猜」只算一次', async () => {
    const run = async () => {
      await load(7); await tap(icon('animal')); await settle(); await tap(icon('fast')).catch(() => {}); await tap('#tabs button:nth-child(4)'); await tap(icon('fast'));
      await tap('#check'); await settle(); const p = await at('#sheet-actions button:last-child'); await tapAt(p); await tapAt(p); await tapAt(p);
      assert.match(await text('#cover-text'), /还能再猜 2 次/); return text('#cover-title');
    };
    assert.equal(await run(), await run());
  });
  await check('断网后仍可编辑、发布和结算', async () => {
    await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    try { await tap(icon('food')); await publish(); await go('#take'); await guess('熊猫'); assert.match(await text('#done-title'), /3 分/); }
    finally { await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); }
  });
  await check('控制台无错误，全部请求在本站子路径内', async () => {
    assert.deepEqual(problems, []);
    assert.deepEqual([...new Set(requests)].filter(u => !u.startsWith(BASE) && !u.startsWith('data:') && u !== 'about:blank'), []);
  });
  ws.close();
} catch (e) { failed++; console.error(e); } finally {
  const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, sleep(3000)]);
  server.close(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
console.log(failed ? `${failed} 项失败` : '全部通过');
process.exit(failed ? 1 : 0);
