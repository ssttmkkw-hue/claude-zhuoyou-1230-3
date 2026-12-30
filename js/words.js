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
      word('animal', '熊猫', 'bw slow soft', 'big round quiet',
        [link('plant', '竹子', 'slim green', 'hard big'), link('place', '山林', 'green big', '')], 'bw plant slow'),
      word('animal', '斑马', 'bw stripe fast', 'big many',
        [link('place', '草原', 'yellow big', 'green hot'), link('animal', '狮子等天敌', 'sharp fast', 'yellow big')], 'bw stripe place'),
      word('animal', '企鹅', 'bw slow soft', 'cold water fly round small many',
        [link('place', '冰原', 'cold', 'water big'), link('animal', '小鱼', 'water small', 'fast cold')], 'bw place animal'),
      word('animal', '长颈鹿', 'yellow big', 'spot slim slow fast quiet',
        [link('plant', '高处的树叶', 'big green', ''), link('place', '草原', 'yellow big', 'green hot')], 'yellow plant big'),
      word('animal', '老虎', 'stripe yellow big fast', 'sharp soft danger loud',
        [link('place', '山林', 'green big', ''), link('animal', '猎物', 'fast', 'small soft')], 'stripe yellow place'),
      word('animal', '蜗牛', 'slow soft', 'small curve hard round water quiet hollow',
        [link('sky', '下雨天', 'water', 'cold'), link('plant', '菜叶', 'green small', 'soft')], 'slow sky plant')
    ] },
    { id: 'food', name: '食物', items: [
      word('food', '西瓜', 'red green round cold', 'stripe spot big water hard',
        [link('plant', '瓜藤', 'curve green', 'slim'), link('sky', '夏天', 'hot', '')], 'red round plant'),
      word('food', '香蕉', 'yellow curve soft slim', 'green many',
        [link('plant', '高大的蕉树', 'big green', ''), link('animal', '猴子', 'fast', 'small yellow')], 'yellow curve plant'),
      word('food', '辣椒', 'red green slim hot curve', 'sharp small danger hollow',
        [link('plant', '小株的菜苗', 'small green', ''), link('food', '火锅', 'hot red', 'water')], 'red slim plant'),
      word('food', '冰淇淋', 'cold soft yellow round', 'sharp small water colorful pink',
        [link('animal', '奶牛', 'bw big', 'spot'), link('sky', '夏天', 'hot', '')], 'cold soft animal'),
      word('food', '面条', 'slim soft hot yellow curve', 'water fast many',
        [link('plant', '麦子', 'yellow slim', 'small'), link('tool', '筷子', 'slim', 'hard')], 'slim hot tool'),
      word('food', '汤圆', 'round soft hot', 'small water bw many',
        [link('sky', '元宵的满月', 'round yellow', 'bw big'), link('plant', '芝麻与糯米', 'small bw', 'spot')], 'round hot sky')
    ] },
    { id: 'vehicle', name: '交通', items: [
      word('vehicle', '自行车', 'quiet slow slim pair', 'round hollow small hard spin',
        [link('person', '蹬车的人', 'hot', 'slow up'), link('tool', '打气筒', 'slim up', 'hard hollow')], 'pair quiet tool'),
      word('vehicle', '飞机', 'fast big loud fly up', 'pair slim danger hard electric',
        [link('sky', '云层之上', 'blue big', 'up cold'), link('animal', '像鸟一样', 'fly', 'small fast')], 'fly fast animal'),
      word('vehicle', '轮船', 'water big slow loud', 'hard hollow many',
        [link('place', '港口', 'water big', 'blue many'), link('tool', '船锚', 'hard sharp', 'big water')], 'water loud tool'),
      word('vehicle', '高铁', 'fast slim loud electric', 'big many sharp hard quiet',
        [link('place', '车站', 'big many', 'loud'), link('tool', '铁轨', 'slim pair', 'hard')], 'fast electric place'),
      word('vehicle', '热气球', 'up round slow fly quiet', 'big colorful hot hollow soft glow',
        [link('sky', '晴朗的清晨', 'blue quiet', 'cold glow big'), link('tool', '火焰喷嘴', 'hot', 'loud glow')], 'fly slow tool'),
      word('vehicle', '潜水艇', 'water quiet slow round', 'dark hard danger slim electric big hollow',
        [link('animal', '深海鱼群', 'water many', 'dark fast'), link('place', '海底', 'dark water', 'cold blue quiet')], 'water quiet place')
    ] },
    { id: 'tool', name: '器具', items: [
      word('tool', '雨伞', 'round slim big', 'water sharp colorful soft up hollow clear',
        [link('sky', '下雨天', 'water', 'cold dark'), link('wear', '雨衣雨鞋', 'water', 'pair colorful')], 'round slim sky'),
      word('tool', '剪刀', 'hard danger small slim', 'sharp pair fast flat',
        [link('wear', '裁衣服', 'soft flat', 'colorful'), link('person', '理发师', 'fast', 'quiet')], 'hard small wear'),
      word('tool', '闹钟', 'loud round spin small', 'electric hard fast glow',
        [link('time', '清晨', 'glow', 'fast cold quiet up'), link('feel', '没睡够的困意', 'slow', 'loud dark')], 'round loud time'),
      word('tool', '蜡烛', 'glow slim quiet small', 'hot soft danger red slow round',
        [link('food', '生日蛋糕', 'round soft', 'colorful'), link('time', '停电的夜晚', 'dark quiet', '')], 'glow slim food'),
      word('tool', '冰箱', 'cold big electric hard quiet', 'square hollow glow',
        [link('food', '新鲜蔬果', 'cold green', 'many colorful'), link('place', '厨房', 'hot', 'square')], 'cold big food'),
      word('tool', '风扇', 'spin round electric cold fast', 'loud big hollow danger',
        [link('time', '夏天', 'hot', 'loud'), link('sky', '一阵风', 'fast cold', '')], 'spin electric time')
    ] },
    { id: 'plant', name: '植物', items: [
      word('plant', '向日葵', 'yellow round big up', 'hot spot many green glow',
        [link('sky', '太阳', 'glow hot', 'round yellow big'), link('food', '瓜子', 'small many', 'bw stripe hard slim')], 'round yellow sky'),
      word('plant', '仙人掌', 'green sharp slow hard', 'danger big water round hot',
        [link('place', '沙漠', 'hot yellow', 'big quiet'), link('animal', '骆驼', 'slow big', 'yellow')], 'sharp hard place'),
      word('plant', '荷花', 'pink big round green', 'water flat quiet up',
        [link('place', '池塘', 'water quiet', 'green'), link('animal', '青蛙', 'green loud', 'small water')], 'pink round place'),
      word('plant', '玫瑰', 'sharp pink small soft', 'red danger green many curve',
        [link('feel', '爱情', 'red hot', 'pair pink'), link('time', '情人节', 'pair', 'red')], 'pink sharp feel'),
      word('plant', '蒲公英', 'small soft round many', 'fly yellow up quiet hollow',
        [link('sky', '一阵风', 'fast', 'fly'), link('feel', '吹散时的愿望', 'quiet', 'many soft')], 'soft round sky'),
      word('plant', '松树', 'green big sharp slow', 'cold many hard up',
        [link('time', '冬天', 'cold', 'colorful glow quiet'), link('animal', '松鼠', 'small fast', 'soft')], 'green sharp time')
    ] },
    { id: 'place', name: '地点', items: [
      word('place', '图书馆', 'quiet big many square slow', 'flat',
        [link('tool', '书本', 'square flat', 'many'), link('person', '读者', 'quiet', 'slow many')], 'quiet square tool'),
      word('place', '医院', 'quiet danger big square', 'many slow red glow',
        [link('vehicle', '救护车', 'fast loud', 'red glow danger'), link('person', '医护人员', 'fast', 'quiet many')], 'square danger vehicle'),
      word('place', '沙滩', 'hot flat many big', 'yellow water soft loud blue',
        [link('wear', '泳衣', 'small colorful', 'soft water'), link('sky', '太阳', 'hot glow', 'round yellow blue')], 'big hot wear'),
      word('place', '电影院', 'loud big many square cold', 'dark glow',
        [link('food', '爆米花', 'many yellow', 'small soft loud'), link('feel', '又哭又笑', 'loud', 'pair many')], 'loud square food'),
      word('place', '雪山', 'cold up big danger', 'quiet slow bw hard glow sharp',
        [link('wear', '羽绒服', 'soft hot', 'big'), link('person', '登山的人', 'slow up', 'small danger')], 'up cold wear'),
      word('place', '游乐园', 'loud many up', 'spin colorful fast big glow danger hot',
        [link('feel', '兴奋', 'hot fast', 'loud up'), link('person', '孩子们', 'small loud', 'fast many')], 'many up feel')
    ] },
    { id: 'person', name: '人物', items: [
      word('person', '消防员', 'fast danger hot up', 'red water loud hard',
        [link('vehicle', '消防车', 'red loud', 'fast big water'), link('tool', '水枪', 'water slim', 'big')], 'danger fast vehicle'),
      word('person', '厨师', 'hot fast', 'loud sharp colorful bw',
        [link('food', '一桌饭菜', 'hot colorful', 'many'), link('wear', '高帽子', 'bw big', 'up soft')], 'hot fast food'),
      word('person', '宇航员', 'up danger quiet slow', 'fly cold dark bw big glow',
        [link('vehicle', '火箭', 'up fast', 'hot loud big slim danger'), link('sky', '星空', 'dark glow', 'many big quiet')], 'up quiet sky'),
      word('person', '渔夫', 'water quiet slow', 'many cold up',
        [link('animal', '鱼', 'water many', 'fast small'), link('vehicle', '小渔船', 'small water', 'slow')], 'quiet slow animal'),
      word('person', '魔术师', 'fast colorful dark glow', 'bw fly hollow quiet',
        [link('animal', '兔子或鸽子', 'bw small', 'soft fast fly'), link('tool', '扑克牌', 'flat square', 'bw red many')], 'dark colorful tool'),
      word('person', '歌手', 'loud glow colorful', 'dark many hot electric',
        [link('tool', '话筒', 'loud small', 'electric slim round'), link('feel', '感动', 'hot', 'loud many quiet')], 'glow loud feel')
    ] },
    { id: 'sky', name: '天象', items: [
      word('sky', '彩虹', 'curve big quiet up', 'colorful water round pair glow clear',
        [link('time', '雨停以后', 'water', 'glow quiet'), link('place', '像一座桥', 'curve big', 'colorful')], 'curve quiet place'),
      word('sky', '闪电', 'fast glow danger loud dark', 'electric sharp curve',
        [link('feel', '害怕', 'loud', 'fast cold dark'), link('time', '暴雨的夜里', 'dark', 'water loud')], 'glow danger feel'),
      word('sky', '台风', 'loud fast danger big', 'spin water curve cold round hollow dark',
        [link('place', '海边城市', 'water big', 'danger'), link('tool', '吹跑的招牌', 'flat fly', 'danger')], 'loud big tool'),
      word('sky', '月亮', 'round glow quiet dark', 'curve cold big slow up yellow',
        [link('food', '月饼', 'round', 'yellow small soft'), link('time', '中秋夜', 'dark quiet', 'round')], 'dark round food'),
      word('sky', '流星', 'fast glow dark small', 'danger many hot quiet slim sharp',
        [link('feel', '许愿', 'quiet', 'hot fast'), link('place', '空旷的野外', 'dark big', 'quiet')], 'fast small feel'),
      word('sky', '大雪', 'cold quiet slow small', 'soft many bw big fly',
        [link('person', '堆出的雪人', 'cold round', 'big bw'), link('time', '冬天', 'cold', 'slow quiet')], 'cold slow person')
    ] }
  ];
  GROUPS.forEach(g => { g.words = g.items.map(w => w.name); });
  const BOOK = Object.fromEntries(GROUPS.flatMap(g => g.items.map(w => [w.name, w])));

  const api = { GROUPS, BOOK };
  root.TY = Object.assign(root.TY || {}, { words: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
