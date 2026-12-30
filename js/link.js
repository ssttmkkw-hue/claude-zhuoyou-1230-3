/* 把一小段数据写进网址：两字节校验，其后是打乱的 JSON，再转成网址里安全的字符。
   打乱只为免得一眼看到谜底，防不住有心拆开的人。谜题和词包的链接共用。纯函数。 */
(function (root) {
  'use strict';
  const hash = bytes => bytes.reduce((h, b) => (h * 31 + b) % 65521, 7);
  const mask = (bytes, key) => { let k = key; return bytes.map(b => { k = (k * 75 + 74) % 65537; return b ^ (k & 255); }); };
  function seal(data) {
    const body = [...new TextEncoder().encode(JSON.stringify(data))], h = hash(body);
    return btoa(String.fromCharCode(h >> 8, h & 255, ...mask(body, h))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /* 读不出来就返回 null。limit 是最多多少字符。内容合不合规则由调用的一方再查 */
  function open(text, limit) {
    try {
      if (typeof text !== 'string' || text.length > limit || !/^[\w-]+$/.test(text)) return null;
      const [a, b, ...rest] = [...atob(text.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0)), h = a * 256 + b, body = mask(rest, h);
      return hash(body) === h ? JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(body))) : null;
    } catch (e) { return null; }
  }

  const api = { seal, open };
  root.TY = Object.assign(root.TY || {}, { link: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
