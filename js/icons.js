/* 图标数据：原创线条 SVG（48×48）。物类画外轮廓，属性画成圆形纹理章。
   mean 只写图标自身的多义，不得出现题库词（有测试检查）。 */
(function (root) {
  'use strict';
  const disc = inner => '<circle cx="24" cy="24" r="18"/>' + inner;
  const F = 'fill="currentColor" stroke="none"';
  const tint = (color, mark) => `<circle cx="24" cy="24" r="18" fill="${color}"/>` + mark;

  const CATS = [
    { id: 'class', name: '物类' },
    { id: 'color', name: '花色' },
    { id: 'shape', name: '形状' },
    { id: 'sense', name: '质感' },
    { id: 'move', name: '动静' }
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
    ['time', 'class', '时间', ['时刻、季节、节日', '也可指等待、过去与将来', '作副组时可指它常出现的时候'],
      `<path d="M12 7h24M12 41h24M16 7c0 11 16 14 16 34M32 7c0 11-16 14-16 34M20 36h8"/>`],
    ['wear', 'class', '衣物', ['衣服、鞋帽、配饰', '也可指打扮、包裹', '作副组时可指相配的穿戴'],
      `<path d="M17 8L6 15l4 8 5-2v20h18V21l5 2 4-8-11-7c-2 5-12 5-14 0z"/>`],
    ['feel', 'class', '心情', ['喜欢、害怕、感动等情绪', '也可指愿望、想法', '作副组时可指它带来的感受'],
      `<path d="M24 41C6 28 5 19 9 13c4-6 12-5 15 2 3-7 11-8 15-2 4 6 3 15-15 28z"/>`],
    // 颜色花纹（颜色另配不同符号）
    ['bw', 'color', '黑白', ['黑色与白色相间', '也可指反差、对立'], disc(`<path ${F} d="M24 6a18 18 0 0 0 0 36z"/>`)],
    ['stripe', 'color', '条纹', ['一道一道的花纹', '也可指排列、线条'], disc('<path d="M15 9v30M24 6v36M33 9v30"/>')],
    ['spot', 'color', '斑点', ['一点一点的花纹', '也可指颗粒、籽'], disc(`<g ${F}><circle cx="17" cy="18" r="3.500"/><circle cx="30" cy="16" r="2.500"/><circle cx="32" cy="28" r="4"/><circle cx="20" cy="31" r="3"/></g>`)],
    ['red', 'color', '红色', ['红色的外表或内里', '也可指喜庆、警示'], tint('#e8604c', '<path d="M24 15l9 9-9 9-9-9z"/>')],
    ['green', 'color', '绿色', ['绿色的外表', '也可指新鲜、生长'], tint('#5fae6e', '<path d="M24 14l10 17H14z"/>')],
    ['yellow', 'color', '黄色', ['黄色或金色', '也可指明亮、成熟'], tint('#f3c544', '<path d="M24 14v20M14 24h20"/>')],
    ['blue', 'color', '蓝色', ['蓝色的外表', '也可指天空、海洋'], tint('#5b9bd5', '<path d="M15 20h18M15 28h18"/>')],
    ['pink', 'color', '粉色', ['粉红色', '也可指甜美、浪漫'], tint('#f2a0b5', '<circle cx="24" cy="24" r="5"/>')],
    ['clear', 'color', '透明', ['看得穿、没有颜色', '也可指干净、看不见'], disc('<circle cx="24" cy="24" r="11" stroke-dasharray="3 5"/><path d="M20 25l6-6"/>')],
    ['colorful', 'color', '多彩', ['有许多种颜色', '也可指花样多、热闹'], '<g stroke="none"><path fill="#e8604c" d="M24 24V6a18 18 0 0 1 18 18z"/><path fill="#f3c544" d="M24 24h18a18 18 0 0 1-18 18z"/><path fill="#5fae6e" d="M24 24v18A18 18 0 0 1 6 24z"/><path fill="#5b9bd5" d="M24 24H6A18 18 0 0 1 24 6z"/></g><circle cx="24" cy="24" r="18"/><path d="M24 6v36M6 24h36"/>'],
    // 形状
    ['slim', 'shape', '细长', ['又细又长', '也可指杆、绳、丝'], disc('<path d="M15 33L33 15"/><path d="M19 37L37 19" stroke-dasharray="1 5"/>')],
    ['round', 'shape', '圆形', ['圆球或圆盘', '也可指团圆、滚动'], disc('<circle cx="24" cy="24" r="10"/>')],
    ['sharp', 'shape', '尖锐', ['尖头、带刺', '也可指刺激、锋利'], disc('<path d="M10 32l7-16 7 16 7-16 7 16"/>')],
    ['big', 'shape', '高大', ['个头大、位置高', '也可指很多、很重'], disc('<path d="M24 36V13M16 21l8-8 8 8M15 36h18"/>')],
    ['small', 'shape', '小巧', ['个头小、分量轻', '也可指少、年幼'], disc(`<circle cx="24" cy="24" r="3" ${F}/><path d="M12 24h5M31 24h5M24 12v5M24 31v5"/>`)],
    ['curve', 'shape', '弯曲', ['弧形、盘旋', '也可指绕路、柔韧'], disc('<path d="M24 24c0-4 6-3 6 2 0 7-13 7-13-3 0-11 19-11 19 2"/>')],
    ['square', 'shape', '方形', ['四四方方', '也可指盒子、屏幕、规矩'], disc('<path d="M15 15h18v18H15z"/>')],
    ['flat', 'shape', '扁平', ['又平又薄', '也可指平坦、一张一张'], disc('<ellipse cx="24" cy="25" rx="13" ry="4"/>')],
    ['hollow', 'shape', '中空', ['里面是空的', '也可指能装东西、有洞'], disc('<ellipse cx="24" cy="17" rx="8" ry="3.500"/><path d="M16 17v14c0 5 16 5 16 0V17"/>')],
    ['pair', 'shape', '成双', ['两个一对、左右对称', '也可指搭档、重复'], disc('<circle cx="17.500" cy="24" r="5"/><circle cx="30.500" cy="24" r="5"/>')],
    ['many', 'shape', '众多', ['数量很多、一群', '也可指人多、拥挤'], disc('<path d="M15 16h3M22.500 16h3M30 16h3M12 24h3M19 24h3M26 24h3M33 24h3M15 32h3M22.500 32h3M30 32h3"/>')],
    // 质感与动静
    ['fast', 'move', '快速', ['跑得快、动作快', '也可指急、短时间'], disc('<path d="M14 15l9 9-9 9M25 15l9 9-9 9"/>')],
    ['slow', 'move', '缓慢', ['走得慢、过程久', '也可指耐心、等待'], disc('<path d="M24 13v12h-8M12 33h24" /><path d="M15 37h18" stroke-dasharray="1 5"/>')],
    ['cold', 'sense', '寒冷', ['冰凉、低温', '也可指冬天、冷静'], disc('<path d="M24 11v26M13 17.500l22 13M35 17.500l-22 13"/>')],
    ['hot', 'sense', '火热', ['高温、烫', '也可指辛辣、热情'], disc('<path d="M24 11c1 7 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-8 1 3 2 4 4 4 1-4-1-8 1-13z"/>')],
    ['water', 'sense', '水中', ['在水里、含水多', '也可指湿、流动'], disc('<path d="M9 19c5-5 10 5 15 0s10 5 15 0M8 29c5-5 11 5 16 0s11 5 16 0"/>')],
    ['fly', 'move', '有翅', ['有翅膀、在空中', '也可指轻、自由'], disc('<path d="M10 20c6-6 12-3 14 6 2-9 8-12 14-6M17 31c3-3 5-2 7 2 2-4 4-5 7-2"/>')],
    ['soft', 'sense', '柔软', ['摸起来软', '也可指温柔、有弹性'], disc('<path d="M14 29c-4-4 0-9 4-8 1-6 11-6 12 0 5-1 8 4 4 8-2 4-7 4-10 1-3 3-8 3-10-1z"/>')],
    ['hard', 'sense', '坚硬', ['硬、有外壳', '也可指结实、保护'], disc('<path d="M24 11l11 6v14l-11 6-11-6V17zM13 17l11 6 11-6M24 23v14"/>')],
    ['glow', 'sense', '发光', ['会亮、会反光', '也可指耀眼、希望'], disc('<path d="M19 30c-7-6-4-17 5-17s12 11 5 17v3H19zM21 37h6"/>')],
    ['dark', 'sense', '黑暗', ['光线很暗', '也可指夜里、神秘'], disc(`<path ${F} d="M28 11a13.500 13.500 0 1 0 8 20 11.500 11.500 0 0 1-8-20z"/>`)],
    ['electric', 'sense', '带电', ['用电、有电流', '也可指充电、刺激'], disc('<path d="M27 10L15 26h8l-2 12 12-16h-8z"/>')],
    ['spin', 'move', '旋转', ['转圈、转动', '也可指循环、头晕'], disc('<path d="M34 19a11 11 0 1 0 1 8M35 12v8h-8"/>')],
    ['up', 'move', '上升', ['往高处去', '也可指攀登、进步'], disc('<path d="M11 34h7v-6h6v-6h6v-6h6"/>')],
    ['loud', 'move', '有声', ['会响、声音大', '也可指吵闹、说唱'], disc('<path d="M12 20h5l7-6v20l-7-6h-5zM29 19c3 3 3 7 0 10M33 15c5 5 5 13 0 18"/>')],
    ['quiet', 'move', '安静', ['没有声响', '也可指睡眠、专心'], disc('<path d="M14 15h8l-8 9h8M26 24h8l-8 9h8"/>')],
    ['danger', 'move', '危险', ['会让人受伤', '也可指警告、小心'], disc('<path d="M24 11l13 22H11zM24 19v6M24 29v.500"/>')]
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
