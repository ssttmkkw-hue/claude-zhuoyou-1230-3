/* 二维码：按 ISO/IEC 18004 在本地生成，只做字节模式，纠错用 L 或 M，版本 1 到 25。
   更大的版本格子太密，手机难扫，装不下时返回 null，由界面改发链接。纯函数。 */
(function (root) {
  'use strict';
  const TOP = 25;
  // 每块的纠错字节数和块数，下标是版本减一
  const ECC = {
    L: [[7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26], [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12]],
    M: [[10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28], [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21]]
  };
  const LEVEL_BITS = { L: 1, M: 0 };

  // —— 纠错码：GF(256) 上的里德－所罗门码 ——
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
  const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
  function divisor(n) {
    let p = [1]; // 最高次项在前
    for (let i = 0; i < n; i++) p = [...p, 0].map((c, k) => c ^ (k ? mul(p[k - 1], EXP[i]) : 0));
    return p.slice(1);
  }
  function remainder(data, div) {
    const r = Array(div.length).fill(0);
    data.forEach(b => { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); });
    return r;
  }

  const centers = v => { // 校正图形的中心坐标
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    return [6, ...Array.from({ length: n - 1 }, (_, i) => v * 4 + 10 - (n - 2 - i) * step)];
  };
  function rawBytes(v) { // 去掉各种固定图形后，能放多少字节
    const n = v * 4 + 17, a = centers(v).length;
    return Math.floor((n * n - 3 * 64 - 2 * (n - 16) - 31 - (a ? (a * a - 3) * 25 - (a - 2) * 10 : 0) - (v >= 7 ? 36 : 0)) / 8);
  }
  const dataBytes = (v, l) => rawBytes(v) - ECC[l][0][v - 1] * ECC[l][1][v - 1];
  const fits = (n, v, l) => 4 + (v < 10 ? 8 : 16) + n * 8 <= dataBytes(v, l) * 8;

  function codewords(bytes, v, l) {
    const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); }, room = dataBytes(v, l);
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, room * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);
    // 分块，短块在前，再逐列交错
    const count = ECC[l][1][v - 1], size = ECC[l][0][v - 1], div = divisor(size), short = Math.floor(room / count), long = room % count, blocks = [], out = [];
    for (let i = 0, k = 0; i < count; i++) { const n = short + (i >= count - long ? 1 : 0); blocks.push(data.slice(k, k + n)); k += n; }
    const ecc = blocks.map(b => remainder(b, div));
    for (let i = 0; i <= short; i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
    for (let i = 0; i < size; i++) ecc.forEach(b => out.push(b[i]));
    return out;
  }

  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2]; // 得 0 的格子要翻转
  function draw(v, l, words) {
    const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(0)), fixed = m.map(r => r.map(() => false));
    const set = (x, y, on) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = +on; fixed[y][x] = true; };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([cx, cy]) => { for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); } });
    const c = centers(v), last = c.length - 1;
    c.forEach((cx, i) => c.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; // 三个角已有定位图形
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }));
    const format = k => {
      const d = LEVEL_BITS[l] << 3 | k;
      let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537;
      const b = (d << 10 | r) ^ 0x5412, bit = i => b >> i & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
      set(8, n - 8, 1);
    };
    format(0); // 先占位，选好掩码再写
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25;
      const b = v << 12 | r;
      for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, z = Math.floor(i / 3); set(a, z, b >> i & 1); set(z, a, b >> i & 1); }
    }
    let i = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = (right + 1 & 2) === 0 ? n - 1 - k : k;
        if (!fixed[y][x] && i < words.length * 8) { m[y][x] = words[i >> 3] >> 7 - (i & 7) & 1; i++; }
      }
    }
    const flip = k => m.forEach((r, y) => r.forEach((_, x) => { if (!fixed[y][x] && !MASKS[k](x, y)) r[x] ^= 1; }));
    let best = 0, low = Infinity;
    for (let k = 0; k < 8; k++) { flip(k); format(k); const p = penalty(m); if (p < low) { low = p; best = k; } flip(k); }
    flip(best); format(best);
    return m;
  }
  /* 越像定位图形、越成片、黑白越不匀，扣分越多 */
  function penalty(m) {
    const n = m.length; let sum = 0, dark = 0;
    for (const rows of [m, m[0].map((_, x) => m.map(r => r[x]))]) rows.forEach(r => {
      const s = r.join('');
      for (const run of s.match(/0{5,}|1{5,}/g) || []) sum += run.length - 2;
      for (let i = 0; i + 11 <= n; i++) { const t = s.slice(i, i + 11); if (t === '10111010000' || t === '00001011101') sum += 40; }
    });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      dark += m[y][x];
      if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) sum += 3;
    }
    return sum + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }

  /* 返回方阵，1 是黑；装不下返回 null。先取最小的版本，同一版本装得下就用纠错更强的 M */
  function encode(text) {
    const bytes = [...new TextEncoder().encode(text)];
    for (let v = 1; v <= TOP; v++) if (fits(bytes.length, v, 'L')) { const l = fits(bytes.length, v, 'M') ? 'M' : 'L'; return draw(v, l, codewords(bytes, v, l)); }
    return null;
  }
  const QUIET = 4; // 四周留白，少了扫不出
  const side = (m, px) => (m.length + 2 * QUIET) * px;
  /* 连白边的一块 SVG，左上角在 x、y，每格 px 宽 */
  function shape(m, x, y, px) {
    const d = m.map((r, j) => [...r.join('').matchAll(/1+/g)].map(t => `M${x + (t.index + QUIET) * px} ${y + (j + QUIET) * px}h${t[0].length * px}v${px}h-${t[0].length * px}z`).join('')).join('');
    return `<rect x="${x}" y="${y}" width="${side(m, px)}" height="${side(m, px)}" fill="#fff"/><path d="${d}" fill="#000" shape-rendering="crispEdges"/>`;
  }
  const picture = (m, px) => { const s = side(m, px); return { width: s, height: s, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">${shape(m, 0, 0, px)}</svg>` }; };

  const api = { TOP, encode, side, shape, picture };
  root.TY = Object.assign(root.TY || {}, { qr: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
