/* 每日挑战和每周主题：哪一天、哪一周玩哪套题，还有日期的算法。纯函数，不碰对局。
   日期一律写成 2026-12-30 这样的字串，按玩家手机上的日期。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { THEMES } = T.words || require('./words.js');
  const A = T.ai || require('./ai.js');

  // —— 每日挑战：同一天、同一版题库下人人同题，固定为一人局的熟练难度 ——
  /* 每天用哪一版题库：[从哪天起, 题组数]，按日期从早到晚排。加了题组后在末尾添一行，日期至少写到发布的第二天，当天的题就不会变 */
  const DAILY_BANKS = [['2026-12-30', 18], ['2027-01-01', 21], ['2027-01-02', 24], ['2027-01-03', 28]];
  const dailyBank = (day, table = DAILY_BANKS) => (table.filter(([from]) => from <= day).pop() || table[0])[1];
  const DAILY = 'mid', isDay = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x);
  const dayOf = d => [String(d.getFullYear()).padStart(4, '0'), ...[d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0'))].join('-'); // 按玩家手机上的日期
  const dailySeed = day => A.draw(+day.replace(/-/g, ''), 500, 1e9);
  /* 连续完成了几天，今天还没玩时从昨天往前数。log 是 { 日期: 得分，null 为没玩完 } */
  function streak(log, today) {
    const [y, m, d] = today.split('-').map(Number), done = i => Number.isInteger(log[dayOf(new Date(y, m - 1, d - i))]);
    let n = 0;
    for (let i = done(0) ? 0 : 1; done(i); i++) n++;
    return n;
  }

  // —— 每周主题：一周一个主题，从周一到周日人人同题，一人局的熟练难度。一周用周一的日期来记 ——
  /* 从哪个周一起、前几个主题轮着来。加了主题就在末尾添一行，日期写还没到的周一，已经开始的那几周就不会变 */
  const WEEKS = [['2026-12-28', 8]];
  const utc = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }; // 按日期数天，不受夏令时影响
  const weekOf = d => dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7));
  const weekday = day => (utc(day) + 3) % 7; // 周一为 0
  const isWeek = x => isDay(x) && weekday(x) === 0;
  /* 逢节的几周：周一 → [节日, 指定的主题]。没写主题的照常轮，只是说明里提一句。被换掉的主题这一轮就跳过，后面的次序不变。
     和 WEEKS 一样，只能改还没开始的周。前后两周的主题不要重样，撞上了就把邻近那周也指定成别的，节日留空 */
  const FEASTS = {
    '2026-12-28': ['元旦'], '2027-02-01': ['春节', 'festive'], '2027-04-26': ['劳动节'], '2027-05-31': ['儿童节', 'childhood'],
    '2027-06-07': ['端午', 'festive'], '2027-06-14': ['', 'oldtimes'], '2027-09-13': ['中秋', 'festive'], '2027-09-27': ['国庆', 'trip'],
    '2027-12-27': ['元旦'], '2028-01-24': ['春节'], '2028-05-01': ['劳动节'], '2028-05-15': ['', 'hike'], '2028-05-22': ['端午', 'festive'], '2028-05-29': ['儿童节', 'childhood'], '2028-06-05': ['', 'seaside'],
    '2028-09-25': ['国庆', 'trip'], '2028-10-02': ['中秋', 'festive'], '2029-01-01': ['元旦'], '2029-02-12': ['春节', 'festive'], '2029-02-19': ['', 'oldtimes'], '2029-04-30': ['劳动节'], '2029-05-28': ['儿童节', 'childhood'],
    '2029-06-11': ['端午'], '2029-09-17': ['中秋', 'festive'], '2029-10-01': ['国庆', 'trip'], '2029-12-31': ['元旦'], '2030-01-21': ['', 'office'], '2030-01-28': ['春节', 'festive']
  };
  function weekly(week, table = WEEKS, feasts = FEASTS) {
    const [from, n] = table.filter(([x]) => x <= week).pop() || table[0], i = (utc(week) - utc(from)) / 7;
    const [feast = '', id] = feasts[week] || [], theme = THEMES.find(t => t.id === id) || THEMES[((i % n) + n) % n];
    return { theme, feast, deck: theme.id, bank: theme.bank, level: DAILY, seed: A.draw(+week.replace(/-/g, ''), 501, 1e9) };
  }
  const shift = (day, n) => new Date((utc(day) + n) * 864e5).toISOString().slice(0, 10); // 往后数 n 天
  /* 最近几周，不含这一周，近的在前；玩法上线以前的不算 */
  const pastWeeks = (week, n) => Array.from({ length: n }, (_, i) => shift(week, -7 * (i + 1))).filter(x => x >= WEEKS[0][0]);

  const api = { DAILY, DAILY_BANKS, dailyBank, dailySeed, isDay, dayOf, streak, WEEKS, FEASTS, weekOf, isWeek, weekday, weekly, shift, pastWeeks };
  root.TY = Object.assign(root.TY || {}, { calendar: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
