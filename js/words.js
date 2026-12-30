/* 题库：机器判断用的公开词义资料，对双方都可见，不含本题谜底。
   cls    主类
   attrs  常用属性，机器出题只用这些。每个都至少和同组另一词共有，所以第一版不会一眼看穿
   also   机器猜词时也认、但出题时不用的属性
   links  最多两组主要的相关事物，同一词的物类不重复；note 只在结算后显示
   weak   更多说得通的相关事物，只在机器猜词时用，见下方 MORE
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
      word('animal', '斑马', 'bw stripe fast', 'big many loud',
        [link('place', '草原', 'yellow big', 'green hot'), link('animal', '狮子等天敌', 'sharp fast', 'yellow big')], 'bw stripe place'),
      word('animal', '企鹅', 'bw slow soft', 'cold water fly round small many',
        [link('place', '冰原', 'cold', 'water big'), link('animal', '小鱼', 'water small', 'fast cold')], 'bw place animal'),
      word('animal', '长颈鹿', 'yellow big', 'spot slim slow fast quiet',
        [link('plant', '高处的树叶', 'big green', ''), link('place', '草原', 'yellow big', 'green hot')], 'yellow plant big'),
      word('animal', '老虎', 'stripe yellow big fast', 'sharp soft danger loud quiet',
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
      word('vehicle', '自行车', 'quiet slow slim pair', 'round hollow small hard spin fast',
        [link('person', '蹬车的人', 'hot', 'slow up'), link('tool', '打气筒', 'slim up', 'hard hollow')], 'pair quiet tool'),
      word('vehicle', '飞机', 'fast big loud fly up', 'pair slim danger hard electric hollow',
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
      word('tool', '冰箱', 'cold big electric hard quiet', 'square hollow glow loud',
        [link('food', '新鲜蔬果', 'cold green', 'many colorful'), link('place', '厨房', 'hot', 'square')], 'cold big food'),
      word('tool', '风扇', 'spin round electric cold fast', 'loud big hollow danger quiet',
        [link('time', '夏天', 'hot', 'loud'), link('sky', '一阵风', 'fast cold', '')], 'spin electric time')
    ] },
    { id: 'plant', name: '植物', items: [
      word('plant', '向日葵', 'yellow round big up', 'hot spot many green glow',
        [link('sky', '太阳', 'glow hot', 'round yellow big'), link('food', '瓜子', 'small many', 'bw stripe hard slim')], 'round yellow sky'),
      word('plant', '仙人掌', 'green sharp slow hard', 'danger big water round hot small up',
        [link('place', '沙漠', 'hot yellow', 'big quiet'), link('animal', '骆驼', 'slow big', 'yellow')], 'sharp hard place'),
      word('plant', '荷花', 'pink big round green', 'water flat quiet up soft slim',
        [link('place', '池塘', 'water quiet', 'green'), link('animal', '青蛙', 'green loud', 'small water')], 'pink round place'),
      word('plant', '玫瑰', 'sharp pink small soft', 'red danger green many curve slim',
        [link('feel', '爱情', 'red hot', 'pair pink'), link('time', '情人节', 'pair', 'red')], 'pink sharp feel'),
      word('plant', '蒲公英', 'small soft round many', 'fly yellow up quiet hollow',
        [link('sky', '一阵风', 'fast', 'fly'), link('feel', '吹散时的愿望', 'quiet', 'many soft')], 'soft round sky'),
      word('plant', '松树', 'green big sharp slow', 'cold many hard up slim',
        [link('time', '冬天', 'cold', 'colorful glow quiet'), link('animal', '松鼠', 'small fast', 'soft')], 'green sharp time')
    ] },
    { id: 'place', name: '地点', items: [
      word('place', '图书馆', 'quiet big many square slow indoor', 'flat',
        [link('tool', '书本', 'square flat', 'many'), link('person', '读者', 'quiet', 'slow many')], 'quiet square tool'),
      word('place', '医院', 'quiet danger big square', 'many slow red glow',
        [link('vehicle', '救护车', 'fast loud', 'red glow danger'), link('person', '医护人员', 'fast', 'quiet many')], 'square danger vehicle'),
      word('place', '沙滩', 'hot flat many big', 'yellow water soft loud blue',
        [link('wear', '泳衣', 'small colorful', 'soft water'), link('sky', '太阳', 'hot glow', 'round yellow blue')], 'big hot wear'),
      word('place', '电影院', 'loud big many square cold indoor', 'dark glow',
        [link('food', '爆米花', 'many yellow', 'small soft loud'), link('feel', '又哭又笑', 'loud', 'pair many')], 'loud square food'),
      word('place', '雪山', 'cold up big danger', 'quiet slow bw hard glow sharp soft',
        [link('wear', '羽绒服', 'soft hot', 'big'), link('person', '登山的人', 'slow up', 'small danger')], 'up cold wear'),
      word('place', '游乐园', 'loud many up', 'spin colorful fast big glow danger hot round',
        [link('feel', '兴奋', 'hot fast', 'loud up'), link('person', '孩子们', 'small loud', 'fast many')], 'many up feel')
    ] },
    { id: 'person', name: '人物', items: [
      word('person', '消防员', 'fast danger hot up', 'red water loud hard',
        [link('vehicle', '消防车', 'red loud', 'fast big water'), link('tool', '水枪', 'water slim', 'big')], 'danger fast vehicle'),
      word('person', '厨师', 'hot fast', 'loud sharp colorful bw danger',
        [link('food', '一桌饭菜', 'hot colorful', 'many'), link('wear', '高帽子', 'bw big', 'up soft')], 'hot fast food'),
      word('person', '宇航员', 'up danger quiet slow', 'fly cold dark bw big glow',
        [link('vehicle', '火箭', 'up fast', 'hot loud big slim danger'), link('sky', '星空', 'dark glow', 'many big quiet')], 'up quiet sky'),
      word('person', '渔夫', 'water quiet slow', 'many cold up',
        [link('animal', '鱼', 'water many', 'fast small'), link('vehicle', '小渔船', 'small water', 'slow')], 'quiet slow animal'),
      word('person', '魔术师', 'fast colorful dark glow watch', 'bw fly hollow quiet',
        [link('animal', '兔子或鸽子', 'bw small', 'soft fast fly'), link('tool', '扑克牌', 'flat square', 'bw red many')], 'dark colorful tool'),
      word('person', '歌手', 'loud glow colorful watch', 'dark many hot electric',
        [link('tool', '话筒', 'loud small', 'electric slim round'), link('feel', '感动', 'hot', 'loud many quiet')], 'glow loud feel')
    ] },
    { id: 'sky', name: '天象', items: [
      word('sky', '彩虹', 'curve big quiet up', 'colorful water round pair glow clear',
        [link('time', '雨停以后', 'water', 'glow quiet'), link('place', '像一座桥', 'curve big', 'colorful')], 'curve quiet place'),
      word('sky', '闪电', 'fast glow danger loud dark', 'electric sharp curve',
        [link('feel', '害怕', 'loud', 'fast cold dark'), link('time', '暴雨的夜里', 'dark', 'water loud')], 'glow danger feel'),
      word('sky', '台风', 'loud fast danger big', 'spin water curve cold round hollow dark up',
        [link('place', '海边城市', 'water big', 'danger'), link('tool', '吹跑的招牌', 'flat fly', 'danger')], 'loud big tool'),
      word('sky', '月亮', 'round glow quiet dark', 'curve cold big slow up yellow',
        [link('food', '月饼', 'round', 'yellow small soft'), link('time', '中秋夜', 'dark quiet', 'round')], 'dark round food'),
      word('sky', '流星', 'fast glow dark small', 'danger many hot quiet slim sharp up',
        [link('feel', '许愿', 'quiet', 'hot fast'), link('place', '空旷的野外', 'dark big', 'quiet')], 'fast small feel'),
      word('sky', '大雪', 'cold quiet slow small', 'soft many bw big fly',
        [link('person', '堆出的雪人', 'cold round', 'big bw'), link('time', '冬天', 'cold', 'slow quiet')], 'cold slow person')
    ] },
    // 以下为第 6 轮新增。新题组只能接在末尾，旧存档按当时的题组数读取
    { id: 'wear', name: '衣物', items: [
      word('wear', '围巾', 'slim soft hot', 'colorful stripe flat big curve red',
        [link('time', '冬天', 'cold', 'quiet'), link('animal', '绵羊的毛', 'soft', 'bw curve many')], 'slim soft time'),
      word('wear', '手套', 'pair soft hot small', 'hollow colorful',
        [link('sky', '下雪天', 'cold', 'bw quiet'), link('person', '滑雪的人', 'fast', 'cold danger')], 'pair hot person'),
      word('wear', '高跟鞋', 'pair hard up', 'small sharp slim loud danger red glow curve',
        [link('person', '走红毯的明星', 'glow', 'slow many'), link('feel', '自信', 'up', 'glow hot')], 'pair hard person'),
      word('wear', '草帽', 'round yellow big', 'flat hollow curve up soft',
        [link('plant', '麦秆', 'yellow slim', 'many'), link('sky', '大太阳', 'hot glow', 'round yellow')], 'round yellow plant'),
      word('wear', '雨靴', 'pair hollow yellow', 'water colorful hard soft up',
        [link('sky', '下雨天', 'water', 'cold dark'), link('place', '水坑', 'water small', 'round flat')], 'pair hollow place'),
      word('wear', '墨镜', 'pair small hard', 'dark glow round flat bw',
        [link('sky', '刺眼的阳光', 'glow hot', 'yellow'), link('place', '沙滩', 'hot flat', 'yellow big')], 'pair hard place')
    ] },
    { id: 'festival', name: '节日', items: [
      word('time', '春节', 'red loud many hot', 'colorful glow cold danger',
        [link('food', '饺子', 'hot many', 'small curve soft'), link('tool', '鞭炮', 'loud red', 'many danger fast')], 'loud red tool'),
      word('time', '中秋节', 'round quiet glow', 'dark yellow many cold',
        [link('sky', '满月', 'round glow', 'big yellow quiet'), link('food', '月饼', 'round', 'yellow small soft')], 'quiet round sky'),
      word('time', '端午节', 'fast loud many', 'water hot green danger',
        [link('vehicle', '龙舟', 'slim fast', 'water loud'), link('food', '粽子', 'sharp green', 'soft hot')], 'loud fast vehicle'),
      word('time', '万圣节', 'dark danger loud', 'many colorful small fly',
        [link('wear', '扮鬼的衣服', 'dark', 'colorful bw'), link('plant', '南瓜灯', 'round yellow', 'hollow glow')], 'dark danger wear'),
      word('time', '圣诞节', 'cold glow colorful quiet', 'red green many hot',
        [link('plant', '挂满彩灯的树', 'sharp green', 'glow big colorful'), link('person', '白胡子老人', 'red', 'big soft slow')], 'cold glow person'),
      word('time', '生日', 'glow loud round', 'small many colorful hot fast',
        [link('food', '蛋糕', 'soft round', 'colorful glow'), link('feel', '许愿', 'quiet', 'glow hot')], 'loud glow feel')
    ] },
    { id: 'music', name: '乐器', items: [
      word('tool', '钢琴', 'big loud hard', 'bw many square slow quiet',
        [link('person', '十指飞快的琴手', 'fast', 'pair quiet'), link('place', '音乐厅', 'big quiet', 'many loud')], 'big hard place'),
      word('tool', '大鼓', 'round loud big hollow', 'red hard fast',
        [link('time', '热闹的节日', 'red loud', 'many hot'), link('animal', '绷鼓面的牛皮', 'flat', 'hard big bw')], 'big round time'),
      word('tool', '吉他', 'slim hollow curve', 'loud hard electric yellow quiet big',
        [link('place', '营火旁', 'hot glow', 'dark quiet'), link('feel', '浪漫', 'soft hot', 'pink quiet')], 'curve hollow place'),
      word('tool', '笛子', 'slim hollow small quiet', 'loud hard green spot',
        [link('plant', '竹子', 'slim green', 'hard hollow'), link('animal', '像鸟叫', 'fly', 'small loud')], 'slim small plant'),
      word('tool', '小提琴', 'slim curve small loud', 'sharp yellow hollow quiet hard',
        [link('animal', '琴弓上的马尾', 'slim many', 'fast soft'), link('feel', '忧伤', 'slow', 'quiet cold')], 'curve small feel'),
      word('tool', '铃铛', 'small round loud', 'hollow spin glow hard yellow',
        [link('animal', '戴项圈的小猫', 'small soft', 'quiet'), link('time', '圣诞夜', 'cold', 'glow quiet')], 'round small animal')
    ] },
    { id: 'tiny', name: '小生灵', items: [
      word('animal', '蝴蝶', 'fly colorful small', 'pair soft quiet slow spot curve',
        [link('plant', '花丛', 'colorful soft', 'pink many'), link('time', '春天', 'green', 'hot colorful')], 'fly colorful plant'),
      word('animal', '蜜蜂', 'fly small many', 'stripe yellow loud fast danger sharp',
        [link('plant', '花朵', 'pink', 'colorful small soft'), link('food', '蜂蜜', 'yellow slow', 'soft')], 'fly many food'),
      word('animal', '萤火虫', 'glow fly small', 'quiet many slow dark',
        [link('time', '夏天的夜晚', 'dark hot', 'quiet'), link('plant', '草丛', 'green', 'dark many')], 'glow fly time'),
      word('animal', '水母', 'glow soft quiet', 'water clear round danger slow hollow up many',
        [link('place', '深海', 'dark water', 'cold big blue'), link('tool', '像一把伞', 'round', 'hollow big')], 'glow soft tool'),
      word('animal', '章鱼', 'soft many slow', 'curve water fast round red danger',
        [link('place', '海底洞穴', 'dark hollow', 'water cold'), link('tool', '像一排吸盘', 'many', 'round')], 'soft many place'),
      word('animal', '金鱼', 'small slow colorful', 'water quiet yellow red round pair soft',
        [link('place', '鱼缸', 'clear round', 'water small'), link('plant', '水草', 'green curve', 'water soft')], 'slow colorful place')
    ] }
  ];

  /* 第 7 轮增补：同一个词的更多合理联想，机器只在猜词时承认，出题不用。
     格式「属性 属性 | 物类:属性 属性 | …」。首段并入 also；物类若已是上面的相关事物，属性并入那一组；
     其余成为弱关联 weak：对上只加一点分，没列出的属性不倒扣 */
  const MORE = {
    熊猫: 'love | food:green slim | person:many watch love',
    斑马: '| tool:stripe bw flat | food:green',
    企鹅: 'love | sky:cold bw | food:water small | wear:bw',
    长颈鹿: 'watch | food:green up | tool:slim up',
    老虎: '| food:red many | feel:danger fast | plant:green big',
    蜗牛: '| place:small hard hollow indoor | time:slow | feel:slow quiet',
    西瓜: 'tasty | time:hot | tool:sharp hard | place:hot flat | feel:cold love',
    香蕉: 'tasty smell | place:hot | person:fast | time:hot',
    辣椒: 'tasty smell | feel:hot danger | tool:hot hollow | person:hot | place:hot indoor',
    冰淇淋: 'tasty love | time:hot | tool:cold sharp | place:cold | person:small love | feel:love soft | food:sharp hollow',
    面条: 'tasty smell | food:hot water | time:party slow | person:hot | place:hot indoor',
    汤圆: 'tasty love party | time:party round cold glow | person:many love | feel:love soft | tool:hot hollow',
    自行车: '| place:slim flat | feel:fast | time:slow',
    飞机: 'store | place:big many flat | person:many fast up | tool:spin hot loud | feel:fast danger | time:fast',
    轮船: 'surface store | person:many | sky:water fast | animal:water many | feel:spin | place:surface',
    高铁: '| person:many | time:fast | feel:fast',
    热气球: 'watch love | place:big quiet | person:small up | time:slow glow | feel:up quiet love',
    潜水艇: 'under secret | person:quiet many | tool:watch slim up | feel:dark quiet | place:under secret | animal:under',
    雨伞: '| person:slow pair | place:water | tool:slim hard | plant:round flat | feel:love quiet',
    剪刀: '| tool:flat | place:indoor | plant:small green | time:red party | animal:hard pair',
    闹钟: 'indoor | person:quiet slow | place:indoor quiet | animal:loud | tool:soft',
    蜡烛: 'party | feel:quiet love secret | sky:dark | place:quiet indoor | tool:small hot | food:party tasty',
    冰箱: 'store indoor | sky:cold bw | time:cold slow | plant:green | tool:cold square | food:tasty store | place:indoor',
    风扇: 'indoor | feel:cold soft | place:indoor hot | vehicle:spin fast',
    向日葵: 'watch | place:big yellow | time:hot | feel:up hot love | tool:flat colorful | animal:small fly | food:tasty',
    仙人掌: 'store | sky:hot | feel:danger sharp | time:slow | tool:sharp small',
    荷花: 'surface smell watch | time:hot | sky:water | food:hollow slim | feel:quiet love | place:surface',
    玫瑰: 'love smell | person:love pair | food:smell | place:many | animal:small fly | tool:hollow clear | feel:love | time:love',
    蒲公英: '| place:green big | person:small | time:hot green | tool:round up | feel:love secret',
    松树: 'smell | place:cold up | food:small hard | sky:cold bw | tool:colorful glow party | time:party',
    图书馆: 'read indoor store | feel:quiet | time:slow | tool:read | person:read',
    医院: 'indoor smell | feel:danger slow | tool:sharp slim | wear:bw | food:small round | time:slow',
    沙滩: 'surface | animal:small hard water | time:hot | person:many | food:cold round | tool:small hollow | feel:love hot | vehicle:water surface',
    电影院: 'watch indoor music | tool:square big glow flat watch | person:many quiet watch | time:dark | food:tasty | feel:love',
    雪山: 'watch | sky:cold bw soft | tool:sharp slim | feel:danger cold | time:cold | vehicle:fast slim',
    游乐园: 'party love | tool:spin big up | vehicle:fast up curve spin | time:party | food:cold colorful tasty',
    消防员: '| wear:hard red | place:hot danger | feel:danger love',
    厨师: 'smell tasty | tool:sharp hot | place:hot indoor | plant:green | food:tasty smell',
    宇航员: '| wear:bw big hard | place:quiet dark big | tool:up electric | feel:quiet up',
    渔夫: 'surface | tool:slim curve | place:water quiet surface | wear:round | time:slow | sky:water cold | food:water tasty | vehicle:surface',
    魔术师: 'secret watch | wear:bw up | place:many loud | feel:secret fast | person:many watch | tool:secret',
    歌手: 'music watch | place:big many loud | wear:colorful glow | person:many loud | animal:fly small | tool:music | feel:love music',
    彩虹: 'watch | sky:water | feel:up love | tool:colorful',
    闪电: '| sky:dark water loud | tool:electric sharp | plant:big hot',
    台风: '| sky:water | feel:danger loud | time:hot | plant:big | vehicle:danger',
    月亮: 'watch love | person:up | animal:small bw | feel:quiet love | place:quiet | vehicle:up | sky:glow small many | food:tasty',
    流星: 'watch | time:dark quiet | sky:glow many | person:quiet pair watch | feel:secret love',
    大雪: 'watch | wear:hot soft | place:cold bw | vehicle:slow | feel:quiet | tool:flat | plant:green cold',
    围巾: 'love | person:love | tool:slim | feel:hot love | sky:cold',
    手套: '| time:cold | tool:hard | feel:hot love | animal:soft',
    高跟鞋: 'party | place:flat indoor party | time:party',
    草帽: '| person:slow hot | place:hot flat | time:hot',
    雨靴: '| person:small | time:water',
    墨镜: 'secret | person:secret glow | time:hot | feel:cold | tool:clear',
    春节: 'party love tasty | person:many love | wear:red | feel:love hot | vehicle:many fast | animal:loud big | sky:glow loud | place:many | food:tasty | tool:party',
    中秋节: 'party love watch tasty | person:many love | animal:small bw | feel:quiet love | place:quiet | tool:glow | sky:watch | food:tasty',
    端午节: 'party surface tasty smell | plant:green smell | person:loud many | place:water | tool:loud round | vehicle:surface | food:tasty smell',
    万圣节: 'party secret | food:small colorful | feel:danger dark | person:small | animal:fly dark | sky:dark | place:dark | wear:secret',
    圣诞节: 'party love music secret | animal:fast | sky:cold | tool:square colorful small | vehicle:fast fly | wear:red soft | food:soft tasty | feel:love',
    生日: 'party love music tasty | tool:glow slim square | person:many love | wear:sharp colorful | food:tasty party | feel:love secret',
    钢琴: 'music indoor | feel:quiet soft | tool:many bw | person:music | place:music indoor',
    大鼓: 'music party | person:hard hot | tool:slim pair | sky:loud | feel:loud hot | vehicle:slim fast | time:party',
    吉他: 'music love | person:loud music | tool:slim many | time:dark | feel:love',
    笛子: 'music | place:quiet up | person:slow small | feel:quiet',
    小提琴: 'music | person:quiet pair music | place:big indoor music | plant:hard',
    铃铛: 'music party | feel:loud | place:quiet | vehicle:small | time:party',
    蝴蝶: 'love watch | animal:slow small soft | feel:love pair | wear:pair small | place:green | plant:smell',
    蜜蜂: 'smell store | place:many hollow | person:many | feel:danger | tool:sharp small | time:hot | plant:smell | food:tasty',
    萤火虫: 'watch love | sky:glow many small | tool:glow small | feel:quiet love | place:dark quiet',
    水母: 'under watch | feel:danger | food:cold | sky:round | place:under',
    章鱼: 'under secret | food:round hot tasty | person:many | place:under secret',
    金鱼: 'watch indoor love | feel:love quiet | person:slow | food:small | tool:clear round | place:indoor'
  };
  /* 第 10 轮随新图标增补：格式同 MORE，已有的弱关联会并入，不另起一条 */
  const MORE_NEW = {
    熊猫: 'white', 斑马: 'white', 企鹅: 'white fall', 长颈鹿: '| plant:fall', 老虎: 'tail', 蜗牛: 'tail | sky:fall | feel:wish',
    西瓜: '| feel:joy', 香蕉: '| animal:tail | person:fall', 辣椒: '| feel:sad', 冰淇淋: 'white vanish | feel:joy | time:vanish', 面条: 'white | tool:old pair | time:wish', 汤圆: 'white joy | sky:wish white | plant:white | feel:wish',
    自行车: '| person:fall', 飞机: 'tail white | feel:wish sad | place:wish', 轮船: 'tail old white | feel:wish sad', 高铁: 'white tail', 热气球: 'old | feel:joy wish', 潜水艇: 'vanish fall old',
    雨伞: '| sky:fall | person:sad', 剪刀: 'old', 闹钟: 'old | feel:sad joy', 蜡烛: 'old vanish twinkle white | feel:wish sad | food:joy wish', 冰箱: 'white', 风扇: 'old white',
    向日葵: '| feel:wish joy', 荷花: 'white', 玫瑰: 'white | feel:joy wish | time:joy wish | person:joy', 蒲公英: 'white vanish fall | feel:wish joy | sky:vanish', 松树: 'old | sky:fall white',
    图书馆: 'old', 医院: 'white sad | person:white | feel:sad wish | wear:white | food:white', 沙滩: '| sky:twinkle | feel:joy', 电影院: 'joy sad | feel:joy sad', 雪山: 'white old twinkle fall | sky:white fall', 游乐园: 'joy fall | feel:joy | vehicle:fall',
    厨师: 'white | wear:white', 宇航员: 'wish | wear:white | sky:twinkle | feel:wish', 渔夫: 'old wish | feel:wish', 魔术师: 'vanish joy | animal:white vanish | feel:joy', 歌手: 'twinkle joy | feel:joy sad | wear:twinkle',
    彩虹: 'vanish joy wish | sky:vanish | feel:joy wish', 闪电: 'twinkle vanish | sky:fall twinkle', 台风: '| feel:sad | plant:fall', 月亮: 'white old twinkle | feel:sad wish | sky:twinkle', 流星: 'fall tail twinkle vanish wish joy | feel:wish joy | sky:twinkle fall | time:twinkle', 大雪: 'white fall vanish joy | person:white vanish joy | place:white | feel:joy',
    围巾: 'tail | animal:white', 手套: '| sky:white fall', 高跟鞋: 'twinkle | person:twinkle joy', 雨靴: '| sky:fall', 墨镜: '| sky:twinkle',
    春节: 'old joy wish | feel:joy wish | sky:twinkle | person:old joy', 中秋节: 'old wish | sky:white | feel:wish sad | person:old', 端午节: 'old | food:old', 万圣节: 'joy old | feel:joy', 圣诞节: 'white wish joy old twinkle | person:old white joy | sky:white fall | feel:joy wish | plant:twinkle', 生日: 'wish joy | feel:wish joy',
    钢琴: 'old white', 大鼓: 'old | time:joy', 吉他: '| feel:sad', 笛子: 'old | person:old | feel:sad', 小提琴: 'old | feel:sad | animal:tail white', 铃铛: 'twinkle old | feel:joy',
    蝴蝶: 'white', 蜜蜂: '', 萤火虫: 'twinkle tail vanish wish | sky:twinkle | time:twinkle | feel:wish', 水母: 'white tail | tool:tail', 章鱼: 'tail vanish', 金鱼: 'tail | feel:wish'
  };
  const mix = (list, extra, but = []) => { extra.forEach(a => { if (!list.includes(a) && !but.includes(a)) list.push(a); }); };
  GROUPS.forEach(g => g.items.forEach(w => {
    w.weak = [];
    [MORE, MORE_NEW].forEach(book => {
      const [own, ...rest] = (book[w.name] || '').split('|');
      mix(w.also, L(own), w.attrs);
      rest.forEach(part => {
        const [cls, attrs] = part.trim().split(':'), strong = w.links.find(l => l.cls === cls), weak = w.weak.find(l => l.cls === cls);
        if (strong) mix(strong.also, L(attrs), strong.attrs); else if (weak) mix(weak.attrs, L(attrs)); else w.weak.push({ cls, attrs: L(attrs) });
      });
    });
  }));
  GROUPS.forEach(g => { g.words = g.items.map(w => w.name); });
  const BOOK = Object.fromEntries(GROUPS.flatMap(g => g.items.map(w => [w.name, w])));

  const api = { GROUPS, BOOK };
  root.TY = Object.assign(root.TY || {}, { words: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
