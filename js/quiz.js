/* 认图标：只看图不看字，四选一。用来热身，也看得出哪些图标难认。纯状态函数，界面在 app.js。
   seen 是这台手机上的记录：{ 图标: [出现次数, 认对次数, 最近一次错认成谁，认对则为 null] }。
   上次认错的优先再出，其余先出见得少的。意思相近的图标不放在同一题，免得两个都算对。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { ICONS, RELS } = T.icons || require('./icons.js');
  const { NEAR } = T.ai || require('./ai.js');
  const SIZE = 10, CHOICES = 4, REVIEW = 4; // 一轮最多复习四个认错过的
  const ALL = { ...ICONS, ...RELS }, IDS = Object.keys(ALL);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isId = id => typeof id === 'string' && own(ALL, id);

  function tidy(seen) {
    const out = {}, src = seen && typeof seen === 'object' ? seen : {};
    IDS.filter(id => own(src, id)).forEach(id => {
      const x = src[id];
      if (Array.isArray(x) && Number.isInteger(x[0]) && Number.isInteger(x[1]) && x[1] >= 0 && x[0] >= Math.max(1, x[1])) out[id] = [x[0], x[1], isId(x[2]) && x[2] !== id ? x[2] : null];
    });
    return out;
  }
  const shuffle = (list, random) => list.map(x => [random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

  /* 干扰项：物类配物类，关系配关系，属性有两个来自同一类、一个来自别类 */
  function options(id, random) {
    const me = ALL[id], fair = shuffle(IDS.filter(x => x !== id && ALL[x].kind === me.kind && !(NEAR[id] || []).includes(x)), random);
    const same = fair.filter(x => ALL[x].cat === me.cat), rest = fair.filter(x => ALL[x].cat !== me.cat);
    const wrong = me.kind === 'attr' ? [...same.slice(0, CHOICES - 2), rest[0]] : same.slice(0, CHOICES - 1);
    return shuffle([id, ...wrong], random);
  }
  function create(seen, random) {
    const past = tidy(seen), times = id => (past[id] ? past[id][0] : 0), pool = shuffle(IDS, random);
    const again = pool.filter(id => past[id] && past[id][2]).slice(0, REVIEW);
    const rest = pool.filter(id => !again.includes(id)).sort((a, b) => times(a) - times(b)).slice(0, SIZE - again.length);
    return { list: shuffle([...again, ...rest], random).map(id => ({ id, options: options(id, random) })), at: 0, picks: [] };
  }
  const over = q => q.at >= q.list.length;
  const now = q => q.list[q.at] || null;
  const picked = q => (q.picks.length > q.at ? q.picks[q.at] : null);
  /* 每题只算第一次点的；没选就不能往下走 */
  const pick = (q, id) => (over(q) || picked(q) || !now(q).options.includes(id) ? q : { ...q, picks: [...q.picks, id] });
  const next = q => (picked(q) ? { ...q, at: q.at + 1 } : q);
  /* 记一次作答，返回新记录 */
  function note(seen, id, choice) {
    const all = tidy(seen), [n, ok] = all[id] || [0, 0], hit = id === choice;
    return { ...all, [id]: [n + 1, ok + (hit ? 1 : 0), hit ? null : choice] };
  }
  const missed = q => q.list.map((x, i) => ({ id: x.id, as: q.picks[i] })).filter(x => x.as && x.as !== x.id);
  /* 最近一次认对了的有几个 */
  const known = seen => Object.values(tidy(seen)).filter(x => x[2] === null).length;

  /* 最近一次把它认成了谁；没认过或认对了为 null。出题时据此提醒 */
  const mixed = (seen, id) => (seen && own(seen, id) ? seen[id][2] : null);

  const api = { mixed, SIZE, TOTAL: IDS.length, ALL, tidy, create, over, now, picked, pick, next, note, missed, known };
  root.TY = Object.assign(root.TY || {}, { quiz: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
