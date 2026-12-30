/* 样例题库（第 1、2 轮）。词的主类、属性与分支数据在第 3 轮随机器判断加入。 */
(function (root) {
  'use strict';
  const GROUPS = [
    { id: 'animal', name: '动物', words: ['熊猫', '斑马', '企鹅', '长颈鹿', '金鱼', '蜗牛'] },
    { id: 'food', name: '食物', words: ['西瓜', '香蕉', '辣椒', '冰淇淋', '面条', '汤圆'] }
  ];
  const n = null, none = [n, n, n, n];
  /* 练习题顺序：玩家出题与玩家猜交替。
     clues 是预审的三版递进线索，每版只多一个属性或一整组。 */
  const SAMPLES = [
    { group: 0, word: 0 },
    { group: 1, word: 1, clues: [
      [['food', 'yellow', n, n], none, none],
      [['food', 'yellow', 'curve', n], none, none],
      [['food', 'yellow', 'curve', n], ['plant', 'big', n, n], none]] },
    { group: 1, word: 0 },
    { group: 0, word: 2, clues: [
      [['animal', 'bw', n, n], none, none],
      [['animal', 'bw', 'fly', n], none, none],
      [['animal', 'bw', 'fly', n], ['place', 'cold', n, n], none]] },
    { group: 0, word: 5 },
    { group: 1, word: 5, clues: [
      [['food', 'round', n, n], none, none],
      [['food', 'round', 'soft', n], none, none],
      [['food', 'round', 'soft', 'hot'], none, none]] },
    { group: 1, word: 3 },
    { group: 0, word: 3, clues: [
      [['animal', 'spot', n, n], none, none],
      [['animal', 'spot', n, n], ['plant', 'big', n, n], none],
      [['animal', 'spot', 'slim', n], ['plant', 'big', n, n], none]] }
  ];
  const api = { GROUPS, SAMPLES };
  root.TY = Object.assign(root.TY || {}, { words: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
