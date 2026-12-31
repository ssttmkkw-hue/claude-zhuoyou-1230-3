// 真实浏览器回归，无第三方依赖。运行：node tests/browser.mjs [截图目录]
// 默认分四份同时跑，各用各的浏览器和服务器，谁空了谁接下一项；JOBS=1 改为一份。单次浏览器调用超过 5 秒会打印「慢」，便于查停顿。
// 项目按轮次放在 browser/ 里，公用的操作在 browser/kit.mjs。需要 Node 22+ 与 Chrome；可用环境变量 CHROME 指定路径；SITE=网址/ 可改测线上页面。站点挂在 /repo-name/ 子路径下。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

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
// 次序固定：几份靠第几项来分派。console 放最后
const FILES = ['rounds-01-07', 'rounds-08-14', 'rounds-15-19', 'rounds-20-23', 'rounds-24-28', 'loading', 'console'];
const { finish } = await import('./browser/kit.mjs');
let err;
try { for (const f of FILES) await import(`./browser/${f}.mjs`); } catch (e) { err = e; }
await finish(err);
