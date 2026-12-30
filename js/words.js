/* 题库：机器判断用的公开词义资料，对双方都可见，不含本题谜底。
   cls    主类
   attrs  常用属性，机器出题只用这些。每个都至少和同组另一词共有，所以第一版不会一眼看穿
   also   机器猜词时也认、但出题时不用的属性
   links  最多两组相关事物（副组），同一词的主类不重复；note 只在结算后显示
   path   预审的三版递进线索：第一版的属性，再依次增加一个属性或一整组（写主类） */
(function (root) {
  'use strict';
  const L = s => s.split(' ').filter(Boolean);
  const link = (cls, note, attrs, also = '') => ({ cls, note, attrs: L(attrs), also: L(also) });
  const word = (cls, name, attrs, also, links, path) => ({ name, cls, attrs: L(attrs), also: L(also), links, path: L(path) });

  const GROUPS = [
    { id: 'animal', name: '动物', items: [
      word('animal', '熊猫', 'bw slow soft', 'big round',
        [link('plant', '竹子', 'slim green', 'hard big'), link('place', '山林', 'green big', '')], 'bw plant slow'),
      word('animal', '斑马', 'bw stripe fast', 'big',
        [link('place', '草原', 'yellow big', 'green hot'), link('animal', '狮子等天敌', 'sharp fast', 'yellow big')], 'bw stripe place'),
      word('animal', '企鹅', 'bw slow soft', 'cold water fly round small',
        [link('place', '冰原', 'cold', 'water big'), link('animal', '小鱼', 'water small', 'fast cold')], 'bw place animal'),
      word('animal', '长颈鹿', 'yellow big', 'spot slim slow fast',
        [link('plant', '高处的树叶', 'big green', ''), link('place', '草原', 'yellow big', 'green hot')], 'yellow plant big'),
      word('animal', '老虎', 'stripe yellow big fast', 'sharp soft',
        [link('place', '山林', 'green big', ''), link('animal', '猎物', 'fast', 'small soft')], 'stripe yellow place'),
      word('animal', '蜗牛', 'slow soft', 'small curve hard round water',
        [link('sky', '下雨天', 'water', 'cold'), link('plant', '菜叶', 'green small', 'soft')], 'slow sky plant')
    ] },
    { id: 'food', name: '食物', items: [
      word('food', '西瓜', 'red green round cold', 'stripe spot big water hard',
        [link('plant', '瓜藤', 'curve green', 'slim'), link('sky', '夏天', 'hot', '')], 'red round plant'),
      word('food', '香蕉', 'yellow curve soft slim', 'green',
        [link('plant', '高大的蕉树', 'big green', ''), link('animal', '猴子', 'fast', 'small yellow')], 'yellow curve plant'),
      word('food', '辣椒', 'red green slim hot curve', 'sharp small',
        [link('plant', '小株的菜苗', 'small green', ''), link('food', '火锅', 'hot red', 'water')], 'red slim plant'),
      word('food', '冰淇淋', 'cold soft yellow round', 'sharp small water',
        [link('animal', '奶牛', 'bw big', 'spot'), link('sky', '夏天', 'hot', '')], 'cold soft animal'),
      word('food', '面条', 'slim soft hot yellow curve', 'water fast',
        [link('plant', '麦子', 'yellow slim', 'small'), link('tool', '筷子', 'slim', 'hard')], 'slim hot tool'),
      word('food', '汤圆', 'round soft hot', 'small water bw',
        [link('sky', '元宵的满月', 'round yellow', 'bw big'), link('plant', '芝麻与糯米', 'small bw', 'spot')], 'round hot sky')
    ] }
  ];
  GROUPS.forEach(g => { g.words = g.items.map(w => w.name); });
  const BOOK = Object.fromEntries(GROUPS.flatMap(g => g.items.map(w => [w.name, w])));

  /* 练习顺序：[题组, 词]。玩家出题与猜题交替，每走完一圈对调，因此每个词两种玩法都会遇到 */
  const SAMPLES = [[0, 0], [1, 1], [1, 0], [0, 2], [0, 5], [1, 5], [1, 3], [0, 3], [0, 1], [1, 2], [0, 4], [1, 4]];

  const api = { GROUPS, BOOK, SAMPLES };
  root.TY = Object.assign(root.TY || {}, { words: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
