// 控制台与请求：放在最后，每一份都要跑
import assert from 'node:assert/strict';
import { BASE, problems, requests, check } from './kit.mjs';

await check('控制台无错误，全部请求在本站子路径内', async () => {
  assert.deepEqual(problems, []);
  assert.deepEqual([...new Set(requests)].filter(u => !u.startsWith(BASE) && !u.startsWith('data:') && u !== 'about:blank'), []);
}, true);
