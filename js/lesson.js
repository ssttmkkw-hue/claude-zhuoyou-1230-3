/* 新手练习：带着玩家给「企鹅」出一道题，再看 AI 怎么猜。纯状态函数，界面在 app.js。
   只给少量图标，说不通的当场解释、不放进去。猜词用的是正式的 AI；第一版必有几个词分不清，
   抽签种子特意挑成先猜错，好让玩家练到「补相关事物」。 */
(function (root) {
  'use strict';
  const T = root.TY || {};
  const { GROUPS } = T.words || require('./words.js');
  const { ICONS } = T.icons || require('./icons.js');
  const E = T.editor || require('./editor.js');
  const A = T.ai || require('./ai.js');
  const J = T.judge || require('./judge.js');

  const TARGET = '企鹅', WORDS = GROUPS.find(g => g.words.includes(TARGET)).words;
  /* 每一步能点的图标，以及其中说得通的 */
  const STEPS = {
    '0c': { show: ['animal', 'plant', 'food', 'vehicle'], ok: ['animal'] },
    '0a': { show: ['bw', 'soft', 'slow', 'yellow', 'fast'], ok: ['bw', 'soft', 'slow'] },
    '1c': { show: ['place', 'food', 'vehicle', 'plant'], ok: ['place', 'food'] },
    '1a': { show: ['cold', 'water', 'small', 'hot', 'green'], ok: { place: ['cold', 'water'], food: ['water', 'small'] } }
  };
  const MOST = 2; // 每组最多两个属性

  const create = () => ({ groups: E.create().groups, guesses: [], snapshots: [], say: `谜底是「${TARGET}」。搭档只看得到你放的图标和这六个词。先说谜底是什么：点一个物类。` });
  const over = s => s.guesses.includes(TARGET);
  const group = s => s.guesses.length; // 第一次猜错后改放第 2 组
  const attrs = s => s.groups[group(s)].slice(1).filter(Boolean);
  function step(s) {
    if (over(s)) return null;
    const g = group(s), cls = s.groups[g][0], x = STEPS[g + (cls ? 'a' : 'c')];
    return { show: x.show, ok: Array.isArray(x.ok) ? x.ok : x.ok[cls] };
  }
  const ready = s => !over(s) && attrs(s).length > 0;

  function tap(s, id) {
    const x = step(s), g = group(s);
    if (!x || !x.show.includes(id)) return s;
    const name = ICONS[id].name, cls = s.groups[g][0], say = t => ({ ...s, say: t });
    if (attrs(s).includes(id)) return say(`「${name}」已经放好了。换一个，或者让 AI 猜。`);
    if (attrs(s).length >= MOST) return say('先放这两个就够了，让 AI 猜猜看。');
    if (!x.ok.includes(id)) return say(!cls ? (g ? `「${name}」和${TARGET}扯不上关系。想想它住哪里、吃什么。` : `${TARGET}不是${name}。它是活的、会动的。`)
      : g ? `「${name}」形容的是第 2 组的${ICONS[cls].name}，和${TARGET}的对不上。换一个。` : `${TARGET}说不上「${name}」，搭档会想偏。换一个。`);
    const slot = s.groups[g].indexOf(null), groups = s.groups.map((r, i) => (i === g ? r.map((v, k) => (k === slot ? id : v)) : r));
    return { ...s, groups, say: !cls ? (g ? `再形容一下这个${name}：点一个属性。` : `对。再说它什么样：点一两个属性。`) : attrs({ ...s, groups }).length < MOST ? '可以再加一个，也可以现在就让 AI 猜。' : '放好了，让 AI 猜猜看。' };
  }

  function guess(s) {
    if (!ready(s)) return s;
    const snapshots = [...s.snapshots, E.snapshot(s.groups)], view = seed => ({ seed, words: WORDS, guesses: s.guesses.map(word => ({ word })), snapshots });
    let r = A.guess(view(0));
    if (!s.guesses.length) for (let seed = 1; r.word === TARGET && seed < 100; seed++) r = A.guess(view(seed));
    const guesses = [...s.guesses, r.word], points = J.POINTS[guesses.length - 1];
    return { ...s, snapshots, guesses, say: r.word === TARGET ? `AI 猜「${TARGET}」，对了！第 ${guesses.length} 次猜中，得 ${points} 分。第 1 组说谜底本身，第 2 组说和它有关的事物，这就是出题的全部诀窍。`
      : `AI 猜「${r.word}」，不对。${r.tied.map(w => `「${w}」`).join('')}都说得通，它只能抽签（练习里特意让它先抽错）。补一组相关事物：${TARGET}住哪里，或者吃什么？` };
  }

  const api = { TARGET, WORDS, create, over, group, step, ready, tap, guess };
  root.TY = Object.assign(root.TY || {}, { lesson: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
