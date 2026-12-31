// 文件没加载齐时的处理
import assert from 'node:assert/strict';
import { sleep, BASE, problems, cdp, ev, at, tapAt, tap, icon, grid, shot, open, load, saved, text, check, failNext, pendingFail } from './kit.mjs';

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
    failNext('icons.js'); await open(); assert.equal(pendingFail(), '', '确实弄坏过一次');
    assert.equal(await ev(`document.getElementById('broken').hidden`), true); assert.equal((await grid()).split(',')[0], 'animal'); assert.equal(await ev(`sessionStorage.getItem('tubiao-fanyishe:retry')`), null, '下次还能再自动重来');
  } finally { failNext(''); await cdp('Fetch.disable'); await cdp('Network.setCacheDisabled', { cacheDisabled: false }); await cdp('Network.setBypassServiceWorker', { bypass: false }); problems.length = was; }
});
