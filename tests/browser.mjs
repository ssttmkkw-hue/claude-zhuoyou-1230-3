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
  const tap = async sel => tapAt(await at(sel));
  const slot = (g, s) => `#slots .row:nth-child(${g + 1}) .slot:nth-of-type(${s + 1})`;
  const icon = id => `#grid [data-icon=${id}]`;
  const settle = () => sleep(380); // 等类别切换保护期结束
  const grid = () => ev(`[...document.querySelectorAll('#slots .row')].map(r=>[...r.querySelectorAll('.slot')].map(b=>b.dataset.icon||'').join()).join('|')`);
  const isOpen = () => ev(`document.getElementById('sheet').open`);
  const title = () => ev(`document.getElementById('sheet-title').textContent`);
  const toastText = () => ev(`document.getElementById('toast').textContent`);
  const shot = async name => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64')); } };
  const load = async () => {
    await cdp('Page.navigate', { url: BASE });
    for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`document.readyState==='complete'&&location.href===${J(BASE)}&&!!document.querySelector('#grid button')`)) return; }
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
      const clipped=[...document.querySelectorAll('.slot span,#grid span,#words li,nav button,#tabs button')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth).map(e=>e.textContent);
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

    await check(`${V} 拼熊猫线索、撤销重做、检查`, async () => {
      await tap('#check'); assert.equal(await title(), '还不能提交'); await tap('#sheet-actions button');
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
      await tap('#check'); assert.match(await title(), /线索合格/); await audit('检查'); await shot(`${w}-check`);
      assert.ok(!(await ev(`document.getElementById('sheet').textContent`)).includes('熊猫'), '预览泄露谜底');
      await tap('#sheet-actions button');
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
    assert.equal(await grid(), ',,,|,,,|,,,'); assert.equal(await ev(`document.getElementById('target').textContent`), '西瓜');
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
  await check('断网后仍可编辑', async () => {
    await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    try { await tap(icon('food')); await tap('#check'); assert.match(await title(), /线索合格/); }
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
