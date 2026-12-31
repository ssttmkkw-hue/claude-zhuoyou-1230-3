// 浏览器测试公用的部分：起服务器和浏览器，点按、开局、量尺寸这些操作。项目在同目录的其他文件里，由 ../browser.mjs 依次载入。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SHOTS = process.argv[2];
const GONE = 3; // 浏览器中途退出时的退出码，../browser.mjs 见到它会换个新浏览器接着跑
const use = name => createRequire(import.meta.url)(`../../js/${name}.js`);
const M = use('match'), C = use('calendar'), S = use('saves');
// 固定种子：第 1 题熊猫、第 2 题香蕉；另备一批首题为熊猫的种子
const target = (s, i) => M.plan(s)[i].target, range = [...Array(200000).keys()]; // 题越多，越要多翻几个种子
const SEED = range.find(s => target(s, 0) === '熊猫' && target(s, 1) === '香蕉'), PANDAS = range.slice(0, 40000).filter(s => target(s, 0) === '熊猫');
assert.ok(SEED !== undefined, '找不到首两题是熊猫、香蕉的种子，把 range 放大');
// 首题是熊猫、发布这版线索后 AI 第一次会猜错的种子；加题或改 AI 后自动换一个
const missSeed = groups => { const full = [0, 1, 2].map(i => Array.from({ length: 4 }, (_, k) => (groups[i] || [])[k] || null)); return PANDAS.find(seed => { const m = M.create({ id: 'x', mode: 'solo', seed }), v = M.view(m, 'author'), r = M.act(m, { id: v.id, seq: v.seq, seat: 'author', type: 'publish', groups: full }); assert.ok(!r.error, r.error); return M.view(r.state, 'author').guesses.length === 1 && !M.view(r.state, 'author').result; }); };
// 第 1 题放弃后，第 2 题 AI 依次给出的线索；words 是已经猜错的词
const aiClue = (seed, words = []) => { let m = M.create({ id: 'x', mode: 'solo', seed }); const v = () => M.view(m, 'guesser'), act = (seat, a) => { const r = M.act(m, { id: v().id, seq: v().seq, seat, ...a }); assert.ok(!r.error, r.error); m = r.state; }; act('author', { type: 'giveup' }); m = M.next(m, 0).state; words.forEach(word => act('guesser', { type: 'guess', word })); return v().snapshots.pop().flatMap(c => [c.cls, ...c.attrs]).join(); };
const BANK = use('words').GROUPS.length; // 题组数写在口令里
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
// —— 连上浏览器 ——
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

// —— 几轮共用的操作 ——
const background = () => ev(`(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})()`);
const visit = async (url, keepSave) => { if (!keepSave) await ev('localStorage.clear()'); await ev('window.__old=1'); await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(60); if (await ev(`!window.__old&&document.readyState==='complete'&&!!document.querySelector('#grid button')`)) break; } await settle(); };
const type = async (sel, t) => { await settle(); await tap(sel); await ev(`document.querySelector(${J(sel)}).select()`); await cdp('Input.insertText', { text: t }); await sleep(40); };
const clue1 = async () => { await settle(); await tap(icon('food')); await settle(); await tap(icon('red')); await publish(); };
const lay = async (...ids) => { for (const id of ids) { const kind = await ev(`document.querySelector('#grid button').dataset.icon==='animal'`); const cls = ['person', 'feel', 'tool', 'food'].includes(id); if (kind !== cls) { await settle(); } if (!(await ev(`!!document.querySelector('${icon(id)}')`))) await ev(`[...document.querySelectorAll('#tabs button')].some(b=>{b.click();return document.querySelector('${icon(id)}')})`); await settle(); await tap(icon(id)); } };
const done3 = async () => { await tap('#check'); assert.equal(await title(), '就配这几个？'); await tap('#sheet-actions button:last-child'); };
const limit = async n => { await load(SEED, null); await tap('#limit'); await go(`#sheet-actions button:nth-child(${n})`); await settle(); };
const flipAll = async () => { await go('#flip-all'); await settle(); }; // 接力传完后直接看全部
const seconds = async () => parseInt(await text('#clock'), 10);
const pick = id => tap(`#lesson [data-pick=${id}]`), lesson = () => text('#lesson-say');
const ICON17 = use('icons').ICONS, W17 = use('words').BOOK, A17 = use('ai'), few = M.fewPlan(SEED);
const R18 = use('riddle'), box = () => ev(`document.querySelector('#sheet textarea').value`), actions = () => ev(`[...document.querySelectorAll('#sheet-actions button')].map(b=>b.textContent).join()`);
const picReady = async () => { for (let i = 0; i < 40 && !(await ev(`(document.querySelector('.card-pic')||{}).naturalWidth>1&&document.getElementById('save-pic').getAttribute('aria-disabled')==='false'`)); i++) await sleep(50); assert.equal(await ev(`document.querySelector('.card-pic').naturalWidth`), 720); };
const linkIn = async () => (await box()).split('\n').pop();
const D23 = use('drill'), A23 = use('ai'), ICON23 = use('icons').ICONS, BOOK23 = use('words').BOOK;

// —— 给项目文件用的开关与收尾 ——
const stopServer = on => { serverDown = on; if (on) server.closeAllConnections(); };
const failNext = name => { failOnce = name; }; // 名字含 name 的文件，下一次请求弄成失败；空串为取消
const pendingFail = () => failOnce;
/* 每个项目文件都要跑到这里才算完；err 是项目之外的意外 */
async function finish(err) {
  if (err) { failed++; console.error(err); }
  finished = true;
  ws.close();
  const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, sleep(3000)]);
  server.close(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  console.log(failed ? `${failed} 项失败` : '全部通过');
  process.exit(failed ? 1 : 0);
}

export { finish, SHOTS, port, M, C, S, target, range, SEED, PANDAS, missSeed, aiClue, BANK, FILES, sleep, BASE, problems, requests, cdp, ev, J, at, down, move, up, tapAt, tap, slot, icon, skipTime, mash, settle, grid, isOpen, title, toastText, shot, open, load, saved, text, screen, go, publish, clueIcons, guess, giveUp, skipToSecond, check, audit, background, visit, type, clue1, lay, done3, limit, seconds, flipAll, pick, lesson, ICON17, W17, A17, few, R18, box, actions, picReady, linkIn, D23, A23, ICON23, BOOK23, use, stopServer, failNext, pendingFail };
