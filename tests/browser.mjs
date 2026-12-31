// 真实浏览器回归，无第三方依赖。运行：node tests/browser.mjs [截图目录]
// 默认分四份同时跑，各用各的浏览器和服务器，谁空了谁接下一项；JOBS=1 改为一份。单次浏览器调用超过 5 秒会打印「慢」，便于查停顿。
// 需要 Node 22+ 与 Chrome；可用环境变量 CHROME 指定路径；SITE=网址/ 可改测线上页面。站点挂在 /repo-name/ 子路径下。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2];
const JOBS = Math.max(1, Math.floor(+process.env.JOBS || (process.env.ONLY ? 1 : 4)));
const GONE = 3; // 浏览器中途退出时的退出码：同机别的程序可能把它关掉。放回没跑完的那一项，换个新浏览器接着跑，每份至多三次
if (!process.env.SHARD && JOBS > 1) { // 父进程只管分派和汇总
  const claims = fs.mkdtempSync(path.join(os.tmpdir(), 'ty-claims-')), t = Date.now(), codes = await Promise.all(Array.from({ length: JOBS }, (_, i) => new Promise(r => { const run = left => {
    const p = spawn(process.execPath, process.argv.slice(1), { env: { ...process.env, SHARD: String(i), CLAIMS: claims }, stdio: ['ignore', 'pipe', 'inherit'] });
    let rest = '';
    p.stdout.on('data', d => { const lines = (rest + d).split('\n'); rest = lines.pop(); lines.forEach(x => console.log(`[${i + 1}] ${x}`)); });
    p.on('close', code => (code === GONE && left ? run(left - 1) : r(code ?? 1))); // 被信号终止时没有退出码，也算失败
  }; run(3); })));
  fs.rmSync(claims, { recursive: true, force: true });
  console.log(`${codes.some(Boolean) ? '有失败' : '全部通过'}，共 ${((Date.now() - t) / 60000).toFixed(1)} 分钟`);
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const M = createRequire(import.meta.url)('../js/match.js'), C = createRequire(import.meta.url)('../js/calendar.js'), S = createRequire(import.meta.url)('../js/saves.js');
// 固定种子：第 1 题熊猫、第 2 题香蕉；另备一批首题为熊猫的种子
const target = (s, i) => M.plan(s)[i].target, range = [...Array(200000).keys()]; // 题越多，越要多翻几个种子
const SEED = range.find(s => target(s, 0) === '熊猫' && target(s, 1) === '香蕉'), PANDAS = range.slice(0, 40000).filter(s => target(s, 0) === '熊猫');
assert.ok(SEED !== undefined, '找不到首两题是熊猫、香蕉的种子，把 range 放大');
// 首题是熊猫、发布这版线索后 AI 第一次会猜错的种子；加题或改 AI 后自动换一个
const missSeed = groups => { const full = [0, 1, 2].map(i => Array.from({ length: 4 }, (_, k) => (groups[i] || [])[k] || null)); return PANDAS.find(seed => { const m = M.create({ id: 'x', mode: 'solo', seed }), v = M.view(m, 'author'), r = M.act(m, { id: v.id, seq: v.seq, seat: 'author', type: 'publish', groups: full }); assert.ok(!r.error, r.error); return M.view(r.state, 'author').guesses.length === 1 && !M.view(r.state, 'author').result; }); };
// 第 1 题放弃后，第 2 题 AI 依次给出的线索；words 是已经猜错的词
const aiClue = (seed, words = []) => { let m = M.create({ id: 'x', mode: 'solo', seed }); const v = () => M.view(m, 'guesser'), act = (seat, a) => { const r = M.act(m, { id: v().id, seq: v().seq, seat, ...a }); assert.ok(!r.error, r.error); m = r.state; }; act('author', { type: 'giveup' }); m = M.next(m, 0).state; words.forEach(word => act('guesser', { type: 'guess', word })); return v().snapshots.pop().flatMap(c => [c.cls, ...c.attrs]).join(); };
const BANK = createRequire(import.meta.url)('../js/words.js').GROUPS.length; // 题组数写在口令里
const FILES = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/(?:src|href)="(?:css|js)\//g).length; // 离线缓存还要加上首页自己
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

let serverDown = false;
const server = http.createServer((q, r) => {
  if (serverDown) return q.socket.destroy();
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const f = path.join(ROOT, p.replace(/^\/repo-name\//, '/').replace(/\/$/, '/index.html'));
  if (!p.startsWith('/repo-name/') || !f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = process.env.SITE || `http://127.0.0.1:${server.address().port}/repo-name/`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ty-'));
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-audio-output', // 测试机可能没有声卡，用虚拟输出
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let failed = 0;
try {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let finished = false;
  let doing = null; // 正在跑的那一项占的目录
  ws.onclose = () => { if (!finished) { console.error('Chrome 中途退出，测试没有跑完'); if (doing) fs.rmSync(doing, { recursive: true, force: true }); server.close(); process.exit(failed ? 1 : GONE); } };
  let dropped = 0; // 浏览器自己取消脚本请求的次数，机器忙时偶尔有
  let failOnce = ''; // 名字含这段的文件，头一次请求弄成失败
  let seq = 0; const wait = new Map(), problems = [], requests = [], urls = new Map();
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = wait.get(d.id); wait.delete(d.id); return d.error ? w.no(new Error(d.error.message)) : w.yes(d.result); }
    if (d.method === 'Fetch.requestPaused') { const hit = failOnce && d.params.request.url.includes(failOnce); if (hit) failOnce = ''; cdp(hit ? 'Fetch.failRequest' : 'Fetch.continueRequest', { requestId: d.params.requestId, ...(hit ? { errorReason: 'Aborted' } : {}) }); }
    if (d.method === 'Network.loadingFailed' && d.params.canceled && /\.js\?/.test(urls.get(d.params.requestId) || '')) dropped++;
    if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && /error|warning/.test(d.params.type)) problems.push('console ' + d.params.type);
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(d.params.entry.text);
    if (d.method === 'Network.requestWillBeSent') requests.push(d.params.request.url);
    if (d.method === 'Network.requestWillBeSent') urls.set(d.params.requestId, d.params.request.url);
    if (d.method === 'Network.loadingFailed' && !d.params.canceled && /\.(js|css)\?/.test(urls.get(d.params.requestId) || '')) console.log('没加载到', urls.get(d.params.requestId), d.params.errorText);
  };
  const cdp = (method, params = {}) => new Promise((yes, no) => { const id = ++seq, t = Date.now(), slow = fn => x => { if (Date.now() - t > 5000) console.log(`慢 ${method} ${((Date.now() - t) / 1000).toFixed(1)} 秒 ${(params.expression || params.type || '').slice(0, 80)}`); fn(x); }; wait.set(id, { yes: slow(yes), no }); ws.send(JSON.stringify({ id, method, params })); });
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
  // 首页分两层，点之前先走到它在的那一层；写成 '#levels ...' 的按开头认
  const PAGE = { '#solo': '1', '#quiz': '1', '#few': '1', '#card': '1', '#notes': '1', '#duo': '2', '#free': '2', '#pair': '2', '#mate': '2', '#party': '3', '#relay': '3', '#packs': '2', '#bundle': '1', '#riddle': '', '#gift': '', '#daily': '', '#weekly': '', '#demo': '', '#profile-go': '', '#home-help': '', '#who': '', '#last': '', '#resume': '' }, ANY = ['#levels', '#deck', '#limit'];
  const lobby = async sel => {
    const id = sel.split(' ')[0], now = await ev(`(()=>{const h=document.getElementById('home');return h.hidden?null:h.dataset.lobby})()`);
    if (now === null || now === 'invite' || !(id in PAGE || ANY.includes(id)) || await ev(`!!document.querySelector(${J(sel)})?.offsetParent`)) return;
    const want = PAGE[id] ?? '1';
    if (now) await tapAt(await at('#back'));
    if (want) await tapAt(await at(`#who [data-who="${want}"]`));
  };
  const tap = async sel => {
    if (sel.startsWith('#sheet-actions')) await settle();
    await lobby(sel);
    return tapAt(await at(sel));
  };
  const slot = (g, s) => `#slots .row:nth-child(${g + 1}) .slot:nth-child(${s + 1} of .slot)`;
  const icon = id => `#grid [data-icon=${id}]`;
  /* 让页面的时钟快进，省得真等。skipTime 另等一拍，好让限时的读秒跟上 */
  const warp = ms => ev(`(()=>{const p=performance;window.__skip=(window.__skip||0)+${ms};if(!window.__now){window.__now=p.now.bind(p);p.now=()=>window.__now()+window.__skip}})()`);
  const skipTime = async ms => { await warp(ms); await sleep(260); };
  /* 连点：点的时候把页面的时钟停住。真等的话，机器一慢，几下之间就超过了连点保护的时间 */
  const mash = async (p, n = 2) => {
    await ev(`(()=>{const p=performance,t=p.now();window.__run=p.now;p.now=()=>t})()`);
    try { for (let i = 0; i < n; i++) await tapAt(p); } finally { await ev(`performance.now=window.__run;0`); }
  };
  const settle = () => warp(380); // 过掉换屏、弹层和换类别后的连点保护。直接拨页面的时钟，不真等，全部项目省下一大半时间
  const grid = () => ev(`[...document.querySelectorAll('#slots .row')].map(r=>[...r.querySelectorAll('.slot')].map(b=>b.dataset.icon||'').join()).join('|')`);
  const isOpen = () => ev(`document.getElementById('sheet').open`);
  const title = () => ev(`document.getElementById('sheet-title').textContent`);
  const toastText = () => ev(`document.getElementById('toast').textContent`);
  const still = () => ev(`document.getAnimations().forEach(a=>{try{a.finish()}catch(e){}})`); // 动画走到头再量尺寸和截图
  const shot = async name => { if (SHOTS) { await still(); fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64')); } };
  const open = async (seed = SEED) => { // 保留存档，等于刷新
    const url = BASE + '?seed=' + seed, was = problems.length, lost = dropped;
    await ev('window.__old=1');
    await cdp('Page.navigate', { url });
    for (let i = 0; i < 50; i++) { await sleep(60); if (await Promise.race([ev(`!window.__old&&document.readyState==='complete'&&location.href===${J(url)}&&!!document.querySelector('#grid button')`).catch(() => false), sleep(3000)])) { if (dropped > lost) { console.log('浏览器取消了一个脚本，页面自己重新加载'); problems.length = was; } return; } } // 换页途中问的话偶尔很久才有回音，三秒没答就再问
    throw new Error('页面未就绪');
  };
  const load = async (seed = SEED, mode = 'solo') => { // 清空存档，从首页开局；mode 为空则停在首页
    await ev('try{localStorage.clear();Storage.prototype.setItem=()=>{}}catch(e){}'); // 离开页面时限时局会再存一次，先挡住
    await open(seed);
    if (!mode) return;
    await tap('#' + mode); await settle();
    if (mode === 'duo') { await tap('#take'); await settle(); }
  };
  for (const d of ['Page', 'Runtime', 'Log', 'Network']) await cdp(d + '.enable');
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });

  const saved = k => ev(`JSON.parse(localStorage.getItem('tubiao-fanyishe:${k}'))`);
  const text = sel => ev(`document.querySelector(${J(sel)}).textContent`);
  const screen = () => ev(`['home','cover','guess','write','judge','done','final','stale'].find(i=>!document.getElementById(i).hidden)||'edit'`);
  const go = async sel => { await settle(); await tap(sel); };
  const publish = async () => { await tap('#check'); assert.equal(await title(), '发布这版线索？'); await tap('#sheet-actions button:last-child'); };
  const clueIcons = () => ev(`[...document.querySelectorAll('#clues [data-icon]')].map(b=>b.dataset.icon).join()`);
  const guess = async w => { await go(`#choices [data-word=${w}]`); await tap('#confirm'); };
  const giveUp = async () => { await go('#menu'); await tap('#sheet-actions button:nth-child(2)'); assert.equal(await title(), '放弃这一题？'); await tap('#sheet-actions button:last-child'); assert.equal(await screen(), 'done'); };
  const skipToSecond = async () => { await giveUp(); await go('#go'); assert.equal(await screen(), 'guess'); await settle(); };

  // 只跑名称含某段文字的项目：ONLY=文字 node tests/browser.mjs
  const ONLY = process.env.ONLY || '';
  let turn = 0;
  /* 谁先建出这一项的目录就归谁跑，跑得快的多跑几项；某一份卡住也不会让排在后面的干等 */
  const claim = i => { if (!process.env.CLAIMS) return true; const dir = path.join(process.env.CLAIMS, String(i)); try { fs.mkdirSync(dir); doing = dir; return true; } catch (e) { return false; } };
  const check = async (name, fn, all) => { // all：每一份都要跑
    if (!name.includes(ONLY) || (!all && !claim(turn++))) return;
    const t = Date.now(), took = () => `${((Date.now() - t) / 1000).toFixed(1)} 秒`;
    try { await load(); await fn(); console.log('通过', name, took()); }
    catch (e) { failed++; console.log('失败', name, took(), '\n  ', e.message, problems.join('\n   ')); }
  };
  const audit = async where => {
    await still();
    const r = await ev(`(()=>{const top=document.querySelector('dialog[open]')||document,W=innerWidth,H=innerHeight,g=document.getElementById('grid');
      const small=[],off=[];top.querySelectorAll('summary').forEach(b=>{const r=b.getBoundingClientRect();if(r.width<44||r.height<44)small.push(b.textContent)});top.querySelectorAll('button').forEach(b=>{if(!b.offsetParent&&!b.closest('dialog[open]'))return;const r=b.getBoundingClientRect(),n=b.id||b.textContent;if(r.width<44||r.height<44)small.push(n+' '+r.width.toFixed(1)+'×'+r.height.toFixed(1));if(r.left<0||r.right>W||(!g.contains(b)&&!b.closest('#board')&&(r.top<0||r.bottom>H)))off.push(n)});
      const clipped=[...document.querySelectorAll('.slot span,#grid span,#words li,nav button,#tabs button,#clues span,#choices button,#confirm,#take,h1 small,#home button,#board button,#topics button')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth).map(e=>e.textContent);
      return{small,off,clipped,over:document.documentElement.scrollWidth>W,vert:document.documentElement.scrollHeight>H,gridH:g.clientHeight}})()`);
    assert.deepEqual([r.small, r.off, r.clipped, r.over, r.vert], [[], [], [], false, false], where);
    return r.gridH;
  };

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
  const background = () => ev(`(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})()`);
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
  const visit = async (url, keepSave) => { if (!keepSave) await ev('localStorage.clear()'); await ev('window.__old=1'); await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`!window.__old&&document.readyState==='complete'&&!!document.querySelector('#grid button')`)) break; } await settle(); };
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
  // —— 第 8 轮：自由出题、极简、离线重开 ——
  const type = async (sel, t) => { await settle(); await tap(sel); await ev(`document.querySelector(${J(sel)}).select()`); await cdp('Input.insertText', { text: t }); await sleep(40); };
  const clue1 = async () => { await settle(); await tap(icon('food')); await settle(); await tap(icon('red')); await publish(); };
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
  const lay = async (...ids) => { for (const id of ids) { const kind = await ev(`document.querySelector('#grid button').dataset.icon==='animal'`); const cls = ['person', 'feel', 'tool', 'food'].includes(id); if (kind !== cls) { await settle(); } if (!(await ev(`!!document.querySelector('${icon(id)}')`))) await ev(`[...document.querySelectorAll('#tabs button')].some(b=>{b.click();return document.querySelector('${icon(id)}')})`); await settle(); await tap(icon(id)); } };
  const done3 = async () => { await tap('#check'); assert.equal(await title(), '就配这几个？'); await tap('#sheet-actions button:last-child'); };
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
  const limit = async n => { await load(SEED, null); await tap('#limit'); await go(`#sheet-actions button:nth-child(${n})`); await settle(); };
  const seconds = async () => parseInt(await text('#clock'), 10);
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
  const pick = id => tap(`#lesson [data-pick=${id}]`), lesson = () => text('#lesson-say');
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
      await tap('#levels [data-level=mini]'); await tap('#solo'); await settle(); await tap(icon('animal')); await settle(); await tap(icon('bw')); await tap(slot(1, 0)); await settle(); await tap(icon('plant')); await publish(); assert.equal(await screen(), 'done'); await go('#go');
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
      const Q = createRequire(import.meta.url)('../js/quiz.js'), art = await ev(`(()=>{const o={};for(const [id,x] of Object.entries(TY.quiz.ALL)){const d=document.createElement('div');d.innerHTML=TY.icons.svg(id);o[d.innerHTML]=id}return o})()`);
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
    serverDown = true; server.closeAllConnections(); await cdp('Network.clearBrowserCache');
    try {
      await open(); assert.equal(await grid(), 'animal,,,|,,,|,,,'); assert.equal(await ev(`getComputedStyle(document.getElementById('home')).flexDirection`), 'column', '样式也要在');
      await open(SEED + 1); assert.equal(await screen(), 'edit');
    } finally { serverDown = false; }
    await ev(`caches.open('tubiao-fanyishe').then(c=>c.put(new URL('js/old.js?v=1',location.href).href,new Response('x')))`);
    await open(); await sleep(500);
    const list = await ev(`caches.open('tubiao-fanyishe').then(c=>c.keys()).then(k=>k.map(q=>q.url))`); assert.ok(!list.some(u => u.includes('old.js')), '旧文件应清掉'); assert.equal(list.length, FILES + 1);
  });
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
      assert.equal(await screen(), 'done'); assert.equal(await text('#done-title'), '「麻辣火锅」传成了「辣椒」'); assert.match(await text('#ledger'), /<b>花看成辣椒变了[^]*甲看成辣椒✓ 没变/); assert.match(await text('#ledger'), /聊一聊/); await settle(); await audit('接力揭晓'); await shot(`${w}-relay-done`);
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
  const ICON17 = createRequire(import.meta.url)('../js/icons.js').ICONS, W17 = createRequire(import.meta.url)('../js/words.js').BOOK, A17 = createRequire(import.meta.url)('../js/ai.js'), few = M.fewPlan(SEED);
  const duet = i => A17.duets(few[i].target, few[i].words).find(s => !s[1]).at(0).attrs[0]; // 一个属性就说清的图标
  const vague = i => { const { target, words } = few[i]; return Object.values(createRequire(import.meta.url)('../js/icons.js').ICONS).filter(x => x.kind === 'attr').map(x => x.id).find(id => { const t = A17.guess({ seed: 1, words, guesses: [], snapshots: [[{ no: 1, cls: W17[target].cls, attrs: [id] }]] }).tied; return t.length > 1 && t.length < 6; }); }; // 几个词分不清的
  for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    const V = `${w}×${h}`;
    await check(`${V} 接力揭晓：意思一样的词点一下算没变，能改回，刷新不丢，回看里也能点`, async () => {
      await load(SEED, null); await tap('#relay'); await go('#sheet-actions button:nth-child(2)'); await go('#take'); await type('#pen', '脚踏车'); await go('#written'); await lay('vehicle', 'round'); await publish(); await go('#take'); await type('#answer', '自行车'); await tap('#confirm');
      await go('#take'); await lay('vehicle', 'slow'); await publish(); await go('#take'); await type('#answer', '自行车'); await tap('#confirm');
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
  const R18 = createRequire(import.meta.url)('../js/riddle.js'), box = () => ev(`document.querySelector('#sheet textarea').value`), actions = () => ev(`[...document.querySelectorAll('#sheet-actions button')].map(b=>b.textContent).join()`);
  const riddleAt = async code => { await ev('window.__old=1'); await cdp('Page.navigate', { url: `${BASE}?ask=${code}` }); for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`!window.__old&&document.readyState==='complete'&&!!document.querySelector('#grid button')`).catch(() => false)) break; } await settle(); };
  const picReady = async () => { for (let i = 0; i < 40 && !(await ev(`(document.querySelector('.card-pic')||{}).naturalWidth>1&&document.getElementById('save-pic').getAttribute('aria-disabled')==='false'`)); i++) await sleep(50); assert.equal(await ev(`document.querySelector('.card-pic').naturalWidth`), 720); };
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
  const QR19 = createRequire(import.meta.url)('../js/qr.js'), K19 = createRequire(import.meta.url)('../js/packs.js');
  const giftAt = async code => { await ev('window.__old=1'); await cdp('Page.navigate', { url: `${BASE}?pack=${code}` }); for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`!window.__old&&document.readyState==='complete'&&!!document.querySelector('#grid button')`).catch(() => false)) break; } await settle(); };
  /* 从画好的图片里逐格取色，应和链接算出的二维码一模一样；left、fromBottom 是二维码在图里的位置 */
  const scan = async (sel, link, px, left, fromBottom, name) => {
    const want = QR19.encode(link); if (!px) px = Math.max(4, Math.floor(300 / QR19.side(want, 1)));
    const got = await ev(`(()=>{const i=document.querySelector(${J(sel)}),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const g=c.getContext('2d');g.drawImage(i,0,0);const n=${want.length},px=${px},top=c.height-${fromBottom}-(n+8)*px;return Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>+(g.getImageData(${left}+(x+4.5)*px,top+(y+4.5)*px,1,1).data[0]<128)).join('')).join()})()`);
    assert.equal(got, want.map(r => r.join('')).join(), '图里的二维码和链接对不上');
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, name + '.txt'), link + '\n' + await ev(`document.querySelector(${J(sel)}).src`));
  };
  const linkIn = async () => (await box()).split('\n').pop();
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
  const D23 = createRequire(import.meta.url)('../js/drill.js'), A23 = createRequire(import.meta.url)('../js/ai.js'), ICON23 = createRequire(import.meta.url)('../js/icons.js').ICONS, BOOK23 = createRequire(import.meta.url)('../js/words.js').BOOK;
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
      const leg = async (word, a, b) => { await go('#take'); await type('#pen', word); await go('#written'); for (const x of [a, b]) { await lay('tool', 'red'); await publish(); await go('#take'); await type('#answer', x); await tap('#confirm'); if (await screen() === 'cover') await go('#take'); } };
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
  await check('少加载一个文件时提示重新加载，点了就恢复，进度还在', async () => {
    await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); await load(); await tap(icon('animal')); const was = problems.length, before = await saved('match');
    await cdp('Network.setBypassServiceWorker', { bypass: true }); await cdp('Network.setCacheDisabled', { cacheDisabled: true });
    try {
      for (const file of ['icons.js', 'app.js']) {
        await cdp('Network.setBlockedURLs', { urls: [`*${file}*`] }); await cdp('Page.navigate', { url: BASE }); for (let i = 0; i < 60 && !(await ev(`(document.getElementById('broken')||{hidden:true}).hidden===false`).catch(() => false)); i++) await sleep(100); // 先自动重来一次，还不行才提示
        assert.match(await text('#broken'), /没有加载完整/); assert.equal(await ev(`(()=>{const b=document.querySelector('#broken button').getBoundingClientRect();return b.height>=44&&b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight})()`), true); await shot('320-broken');
        await cdp('Network.setBlockedURLs', { urls: [] }); await tapAt(await at('#broken button')); await sleep(800); assert.equal(await ev(`document.getElementById('broken').hidden`), true); assert.equal((await saved('match')).id, before.id); assert.equal((await grid()).split(',')[0], 'animal');
      }
    } finally { await cdp('Network.setBlockedURLs', { urls: [] }); await cdp('Network.setBypassServiceWorker', { bypass: false }); await cdp('Network.setCacheDisabled', { cacheDisabled: false }); problems.length = was; } // 故意弄出来的报错不算
  });
  await check('头一个文件偶尔没到时自动重新加载一次，不打扰玩家，进度还在', async () => {
    await load(); await tap(icon('animal')); const was = problems.length;
    await cdp('Network.setBypassServiceWorker', { bypass: true }); await cdp('Network.setCacheDisabled', { cacheDisabled: true }); await cdp('Fetch.enable', { patterns: [{ urlPattern: '*.js?*' }] });
    try {
      failOnce = 'icons.js'; await open(); assert.equal(failOnce, '', '确实弄坏过一次');
      assert.equal(await ev(`document.getElementById('broken').hidden`), true); assert.equal((await grid()).split(',')[0], 'animal'); assert.equal(await ev(`sessionStorage.getItem('tubiao-fanyishe:retry')`), null, '下次还能再自动重来');
    } finally { failOnce = ''; await cdp('Fetch.disable'); await cdp('Network.setCacheDisabled', { cacheDisabled: false }); await cdp('Network.setBypassServiceWorker', { bypass: false }); problems.length = was; }
  });
  await check('控制台无错误，全部请求在本站子路径内', async () => {
    assert.deepEqual(problems, []);
    assert.deepEqual([...new Set(requests)].filter(u => !u.startsWith(BASE) && !u.startsWith('data:') && u !== 'about:blank'), []);
  }, true);
  finished = true;
  ws.close();
} catch (e) { failed++; console.error(e); } finally {
  const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, sleep(3000)]);
  server.close(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
console.log(failed ? `${failed} 项失败` : '全部通过');
process.exit(failed ? 1 : 0);
