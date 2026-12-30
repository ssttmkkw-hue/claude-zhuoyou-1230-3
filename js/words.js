/* 样例题库（第 1 轮）。词的主类、属性与分支数据在第 3 轮随机器判断加入。 */
(function (root) {
  'use strict';
  const GROUPS = [
    { id: 'animal', name: '动物', words: ['熊猫', '斑马', '企鹅', '长颈鹿', '金鱼', '蜗牛'] },
    { id: 'food', name: '食物', words: ['西瓜', '香蕉', '辣椒', '冰淇淋', '面条', '汤圆'] }
  ];
  // 练习题顺序：[题组序号, 谜底序号]
  const SAMPLES = [[0, 0], [1, 0], [0, 5], [1, 3]];
  const api = { GROUPS, SAMPLES };
  root.TY = Object.assign(root.TY || {}, { words: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
