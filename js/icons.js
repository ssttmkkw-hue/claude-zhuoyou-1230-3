/* 图标数据：原创线条 SVG（48×48）。物类画外轮廓，属性画成圆形纹理章。
   mean 只写图标自身的多义，不得出现题库词（有测试检查）。 */
(function (root) {
  'use strict';
  const disc = inner => '<circle cx="24" cy="24" r="18"/>' + inner;
  const F = 'fill="currentColor" stroke="none"';
  const tint = (color, mark) => `<circle cx="24" cy="24" r="18" fill="${color}"/>` + mark;

  const CATS = [
    { id: 'class', name: '物类' },
    { id: 'color', name: '颜色花纹' },
    { id: 'shape', name: '形状' },
    { id: 'trait', name: '特性' }
  ];

  const LIST = [
    // 物类
    ['animal', 'class', '动物', ['活的、会动的生物', '也可指宠物、野兽或昆虫', '作副组时可指它的同伴或猎物'],
      `<path d="M14 31c0-6 5-10 10-10s10 4 10 10c0 5-4 7-10 7s-10-2-10-7z"/><ellipse cx="10" cy="21" rx="3" ry="4.5"/><ellipse cx="19" cy="13" rx="3" ry="4.5"/><ellipse cx="29" cy="13" rx="3" ry="4.5"/><ellipse cx="38" cy="21" rx="3" ry="4.5"/>`],
    ['plant', 'class', '植物', ['花、草、树、竹等', '也可指自然、田野', '作副组时可指吃的或住的植物'],
      `<path d="M24 42V20M24 27c-10 0-15-5-15-14 10 0 15 5 15 14zM24 21c0-9 5-14 15-14 0 9-5 14-15 14zM14 42h20"/>`],
    ['food', 'class', '食物', ['能吃或能喝的东西', '也可指做饭、用餐', '作副组时可指原料或配料'],
      `<path d="M7 25h34c0 9-7 15-17 15S7 34 7 25zM17 18c-3-4 3-6 0-10M25 18c-3-4 3-6 0-10M33 18c-3-4 3-6 0-10"/>`],
    ['tool', 'class', '器具', ['工具、用品、机器', '也可指使用、制作', '作副组时可指搭配使用的物件'],
      `<path d="M9 9h22l7 7v5H9zM17 21h9v20h-9z"/>`],
    ['place', 'class', '地点', ['建筑、房间、某个地方', '也可指家、目的地', '作副组时可指常出现的场所'],
      `<path d="M7 23L24 8l17 15M12 20v20h24V20M20 40V28h8v12"/>`],
    ['person', 'class', '人物', ['人、职业、身份', '也可指身体或使用者', '作副组时可指与它相关的人'],
      `<circle cx="24" cy="15" r="7.5"/><path d="M9 41c0-10 6-15 15-15s15 5 15 15z"/>`],
    ['vehicle', 'class', '交通', ['车、船、飞行器', '也可指出行、运输', '作副组时可指移动的方式'],
      `<path d="M5 33V23h6l6-10h14l6 10h6v10h-5M29 33H19M10 33H5"/><circle cx="14.500" cy="34" r="4.500"/><circle cx="33.500" cy="34" r="4.500"/>`],
    ['sky', 'class', '天象', ['天气、天空、季节', '也可指云、雨、风', '作副组时可指常见的天气'],
      `<path d="M14 30c-10 0-10-13-1-13 1-11 19-12 21-1 10 0 10 14 0 14zM15 36l-2 5M25 36l-2 5M35 36l-2 5"/>`],
    // 颜色花纹（颜色另配不同符号）
    ['bw', 'color', '黑白', ['黑色与白色相间', '也可指反差、对立'], disc(`<path ${F} d="M24 6a18 18 0 0 0 0 36z"/>`)],
    ['stripe', 'color', '条纹', ['一道一道的花纹', '也可指排列、线条'], disc('<path d="M15 9v30M24 6v36M33 9v30"/>')],
    ['spot', 'color', '斑点', ['一点一点的花纹', '也可指颗粒、籽'], disc(`<g ${F}><circle cx="17" cy="18" r="3.500"/><circle cx="30" cy="16" r="2.500"/><circle cx="32" cy="28" r="4"/><circle cx="20" cy="31" r="3"/></g>`)],
    ['red', 'color', '红色', ['红色的外表或内里', '也可指喜庆、警示'], tint('#e8604c', '<path d="M24 15l9 9-9 9-9-9z"/>')],
    ['green', 'color', '绿色', ['绿色的外表', '也可指新鲜、生长'], tint('#5fae6e', '<path d="M24 14l10 17H14z"/>')],
    ['yellow', 'color', '黄色', ['黄色或金色', '也可指明亮、成熟'], tint('#f3c544', '<path d="M24 14v20M14 24h20"/>')],
    // 形状
    ['slim', 'shape', '细长', ['又细又长', '也可指杆、绳、丝'], disc('<path d="M15 33L33 15"/><path d="M19 37L37 19" stroke-dasharray="1 5"/>')],
    ['round', 'shape', '圆形', ['圆球或圆盘', '也可指团圆、滚动'], disc('<circle cx="24" cy="24" r="10"/>')],
    ['sharp', 'shape', '尖锐', ['尖头、带刺', '也可指刺激、锋利'], disc('<path d="M10 32l7-16 7 16 7-16 7 16"/>')],
    ['big', 'shape', '高大', ['个头大、位置高', '也可指很多、很重'], disc('<path d="M24 36V13M16 21l8-8 8 8M15 36h18"/>')],
    ['small', 'shape', '小巧', ['个头小、分量轻', '也可指少、年幼'], disc(`<circle cx="24" cy="24" r="3" ${F}/><path d="M12 24h5M31 24h5M24 12v5M24 31v5"/>`)],
    ['curve', 'shape', '弯曲', ['弧形、盘旋', '也可指绕路、柔韧'], disc('<path d="M24 24c0-4 6-3 6 2 0 7-13 7-13-3 0-11 19-11 19 2"/>')],
    // 特性
    ['fast', 'trait', '快速', ['跑得快、动作快', '也可指急、短时间'], disc('<path d="M14 15l9 9-9 9M25 15l9 9-9 9"/>')],
    ['slow', 'trait', '缓慢', ['走得慢、过程久', '也可指耐心、等待'], disc('<path d="M24 13v12h-8M12 33h24" /><path d="M15 37h18" stroke-dasharray="1 5"/>')],
    ['cold', 'trait', '寒冷', ['冰凉、低温', '也可指冬天、冷静'], disc('<path d="M24 11v26M13 17.500l22 13M35 17.500l-22 13"/>')],
    ['hot', 'trait', '火热', ['高温、烫', '也可指辛辣、热情'], disc('<path d="M24 11c1 7 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-8 1 3 2 4 4 4 1-4-1-8 1-13z"/>')],
    ['water', 'trait', '水中', ['在水里、含水多', '也可指湿、流动'], disc('<path d="M9 19c5-5 10 5 15 0s10 5 15 0M8 29c5-5 11 5 16 0s11 5 16 0"/>')],
    ['fly', 'trait', '有翅', ['有翅膀、在空中', '也可指轻、自由'], disc('<path d="M10 20c6-6 12-3 14 6 2-9 8-12 14-6M17 31c3-3 5-2 7 2 2-4 4-5 7-2"/>')],
    ['soft', 'trait', '柔软', ['摸起来软', '也可指温柔、有弹性'], disc('<path d="M14 29c-4-4 0-9 4-8 1-6 11-6 12 0 5-1 8 4 4 8-2 4-7 4-10 1-3 3-8 3-10-1z"/>')],
    ['hard', 'trait', '坚硬', ['硬、有外壳', '也可指结实、保护'], disc('<path d="M24 11l11 6v14l-11 6-11-6V17zM13 17l11 6 11-6M24 23v14"/>')]
  ];

  const ICONS = {};
  LIST.forEach(([id, cat, name, mean, art]) => {
    ICONS[id] = { id, cat, kind: cat === 'class' ? 'class' : 'attr', name, mean, art };
  });

  const svg = id => '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + ICONS[id].art + '</svg>';

  const api = { CATS, ICONS, ORDER: LIST.map(x => x[0]), svg };
  root.TY = Object.assign(root.TY || {}, { icons: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
