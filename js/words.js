/* 题库：机器判断用的公开词义资料，对双方都可见，不含本题谜底。
   cls    主类
   attrs  常用属性，机器出题只用这些。每个都至少和同组另一词共有，所以第一版不会一眼看穿
   also   机器猜词时也认、但出题时不用的属性
   loose  also 里后来补认的那些，说得通但多半要绕一下，例如用「爱意」说熊猫。只在挑示范说法时排到后面，算分不看
   far    说得通但不典型的属性，机器猜词时只加 1 分，见下方 FAR
   links  最多两组主要的相关事物，同一词的物类不重复；note 只在结算后显示
   rel    谜底和这组相关事物的关系，见下方 REL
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
    ] },
    // 以下为第 11 轮新增
    { id: 'job', name: '职业', items: [
      word('person', '医生', 'white quiet read', 'danger slow love sad',
        [link('place', '诊室', 'white quiet', 'indoor smell square'), link('tool', '听诊器', 'slim pair', 'quiet loud hard')], 'white quiet tool'),
      word('person', '老师', 'loud read love indoor', 'white old slow many',
        [link('place', '教室', 'square many', 'indoor loud quiet read'), link('person', '学生', 'small many', 'loud quiet read')], 'loud read place'),
      word('person', '农民', 'slow hot quiet store', 'green yellow old water many',
        [link('plant', '庄稼', 'yellow many', 'green'), link('sky', '田里的大太阳', 'hot glow', 'round water')], 'slow hot plant'),
      word('person', '警察', 'fast danger loud', 'hard blue many secret watch',
        [link('vehicle', '警车', 'fast loud', 'twinkle blue red'), link('person', '坏人', 'dark fast', 'danger secret')], 'danger fast vehicle'),
      word('person', '画家', 'slow quiet watch', 'read colorful old indoor love',
        [link('tool', '画笔', 'slim colorful', 'small soft'), link('place', '写生的野外', 'green quiet', 'big watch')], 'watch slow tool'),
      word('person', '快递员', 'fast many store', 'loud hot',
        [link('vehicle', '电动车', 'electric fast', 'small'), link('tool', '包裹', 'square many', 'store hard')], 'store fast tool')
    ] },
    { id: 'craft', name: '老物件', items: [
      word('tool', '灯笼', 'red round glow hollow', 'up old party joy many hot soft twinkle',
        [link('time', '元宵夜', 'dark many', 'party joy colorful'), link('place', '大门口', 'up red', 'big old pair')], 'red round time'),
      word('tool', '毛笔', 'slim soft read quiet', 'old bw dark small sharp',
        [link('animal', '做笔头的羊毛', 'soft white', 'many'), link('person', '写字的人', 'quiet slow', 'old read')], 'slim soft animal'),
      word('tool', '折扇', 'flat slim cold quiet', 'old read curve soft many',
        [link('sky', '一阵凉风', 'cold', 'fast soft'), link('plant', '做扇骨的竹子', 'slim', 'hard green')], 'flat cold plant'),
      word('tool', '风筝', 'up colorful slim flat', 'fly tail old joy soft big fast',
        [link('sky', '大风天', 'fast', 'up blue big'), link('animal', '老鹰', 'fly big', 'fast')], 'up slim sky'),
      word('tool', '象棋', 'round hard quiet many small', 'flat red bw old slow read',
        [link('person', '对坐的两个人', 'pair quiet', 'slow old'), link('animal', '棋子里的马和象', 'big fast', 'many')], 'round hard person'),
      word('tool', '花瓶', 'hard hollow cold round', 'white blue colorful quiet old clear danger glow store red',
        [link('plant', '插着的花', 'colorful soft', 'green pink'), link('place', '烧制它的窑', 'hot', 'red')], 'hollow hard plant')
    ] },
    { id: 'mood', name: '心情', items: [
      word('feel', '想家', 'sad love slow quiet', 'old wish dark',
        [link('place', '老家的屋子', 'old', 'hot small love indoor'), link('food', '家里的饭菜', 'hot tasty', 'love')], 'love quiet food'),
      word('feel', '暗恋', 'love secret quiet', 'wish sad joy slow hot pink watch',
        [link('person', '偷偷看的那个人', 'love', 'quiet secret watch'), link('plant', '没送出去的花', 'pink', 'red love secret')], 'secret love plant'),
      word('feel', '紧张', 'fast hot loud', 'up cold wish quiet many secret danger',
        [link('place', '考场', 'quiet many', 'square indoor read'), link('person', '台下的观众', 'many', 'loud watch quiet')], 'hot fast place'),
      word('feel', '后悔', 'sad old slow', 'quiet wish vanish secret dark cold',
        [link('time', '回不去的昨天', 'old vanish', 'fast sad'), link('food', '世上没有的后悔药', 'small round', 'wish vanish')], 'old sad time'),
      word('feel', '得意', 'joy up loud', 'fast glow hot party many colorful wish',
        [link('person', '鼓掌的人', 'loud many', 'joy'), link('animal', '昂着头的公鸡', 'up loud', 'tail colorful')], 'up loud animal'),
      word('feel', '寂寞', 'quiet dark sad cold', 'slow wish old hollow big secret',
        [link('time', '一个人的深夜', 'dark quiet', 'cold slow'), link('sky', '远远的月亮', 'cold round', 'glow quiet')], 'dark quiet sky')
    ] },
    { id: 'sea', name: '海洋', items: [
      word('animal', '鲸鱼', 'big slow loud water', 'blue white tail quiet round up old surface under',
        [link('food', '成群的小虾', 'small many', 'water pink'), link('place', '深海', 'blue dark', 'under big water quiet cold')], 'big loud food'),
      word('animal', '海豚', 'fast loud up water', 'blue slim tail surface curve joy small',
        [link('person', '海洋馆的观众', 'many joy', 'watch loud small love'), link('place', '表演的水池', 'blue round', 'water many joy loud')], 'fast up person'),
      word('animal', '鲨鱼', 'fast danger sharp big', 'water blue white quiet tail dark surface slim hard',
        [link('food', '带血的肉', 'red', 'smell tasty water'), link('feel', '害怕', 'danger cold', 'fast dark up')], 'fast danger feel'),
      word('animal', '海龟', 'hard round old', 'slow green water big quiet flat surface',
        [link('place', '埋蛋的沙滩', 'yellow hot', 'flat soft dark surface'), link('time', '很长的寿命', 'old slow', 'many wish')], 'hard place round'),
      word('animal', '螃蟹', 'hard small red sharp', 'danger pair flat fast many water round surface',
        [link('tool', '一对大钳子', 'sharp pair', 'hard danger big'), link('food', '蒸好的蟹黄', 'yellow tasty', 'hot smell red')], 'red hard tool'),
      word('animal', '海星', 'small flat sharp slow quiet', 'red colorful many hard soft yellow under water',
        [link('sky', '天上的星星', 'glow many', 'twinkle small up white'), link('place', '退潮后的礁石', 'hard surface', 'water sharp')], 'flat quiet sky')
    ] },
    { id: 'home', name: '居家', items: [
      word('tool', '洗衣机', 'electric spin loud square', 'water white big hollow round fast hard',
        [link('wear', '脏衣服', 'soft many', 'colorful water old'), link('place', '阳台', 'water', 'indoor small square hot')], 'electric spin wear'),
      word('tool', '电视机', 'electric glow square flat watch', 'loud colorful big hard',
        [link('person', '围坐的一家人', 'quiet many', 'love joy watch'), link('time', '晚饭后', 'dark', 'slow joy party')], 'electric glow person'),
      word('tool', '吹风机', 'electric hot loud small', 'fast hollow curve spin hard',
        [link('sky', '一阵热风', 'hot fast', 'soft loud'), link('person', '刚洗完头的人', 'water', 'soft slim quiet')], 'electric hot sky'),
      word('tool', '台灯', 'electric glow small quiet', 'hot curve round yellow slim hard old white soft read',
        [link('tool', '摊开的书本', 'flat read', 'square many quiet'), link('time', '深夜', 'dark quiet', 'slow cold')], 'glow small time'),
      word('tool', '沙发', 'soft big quiet square', 'slow hard flat old many',
        [link('animal', '蜷着的猫', 'soft small', 'quiet slow love'), link('feel', '放松', 'slow quiet', 'soft joy love')], 'soft big feel'),
      word('tool', '镜子', 'flat hard quiet watch', 'square clear twinkle glow round cold secret danger pair',
        [link('person', '一模一样的人', 'pair', 'watch quiet love'), link('wear', '试穿的新衣服', 'colorful', 'twinkle pink joy watch')], 'flat watch person')
    ] },
    { id: 'land', name: '地貌', items: [
      word('place', '火山', 'hot danger up big', 'red loud dark glow smell old quiet',
        [link('feel', '发脾气', 'hot loud', 'red danger fast'), link('sky', '冲天的浓烟', 'dark up', 'hot fast loud big')], 'big danger feel'),
      word('place', '沙漠', 'hot big danger yellow quiet', 'flat many old soft slow',
        [link('animal', '骆驼', 'slow big', 'yellow up many'), link('plant', '仙人掌', 'sharp green', 'hard hot slow store')], 'hot quiet animal'),
      word('place', '瀑布', 'big loud fast up', 'water fall white cold danger blue slim clear',
        [link('sky', '水雾里的彩虹', 'colorful curve', 'watch up water'), link('wear', '游客的雨衣', 'water', 'clear colorful')], 'loud fast sky'),
      word('place', '山洞', 'dark quiet cold danger', 'hollow secret hard under small water old curve',
        [link('animal', '倒挂的蝙蝠', 'dark fly', 'many small danger quiet'), link('tool', '手电筒', 'glow slim', 'electric small')], 'dark quiet tool'),
      word('place', '草原', 'green big flat quiet', 'yellow many fast hot soft',
        [link('animal', '成群的牛羊', 'many white', 'fast slow soft'), link('sky', '蓝天白云', 'blue big', 'white up soft')], 'flat big animal'),
      word('place', '小岛', 'small green quiet hot', 'water round yellow surface blue danger',
        [link('vehicle', '过去要坐的船', 'water slow', 'small surface'), link('plant', '椰子树', 'up curve', 'green slim round big')], 'small quiet vehicle')
    ] },
    { id: 'bird', name: '鸟类', items: [
      word('animal', '孔雀', 'colorful tail big slow', 'blue green fly watch love spot up joy quiet round',
        [link('tool', '开屏像一把大扇子', 'flat colorful', 'big curve round'), link('person', '围观的游客', 'watch many', 'joy love loud')], 'colorful tool tail'),
      word('animal', '鹦鹉', 'colorful loud small', 'green red fly sharp joy fast love yellow indoor tail curve',
        [link('person', '教它说话的人', 'loud', 'joy read love slow'), link('tool', '挂着的笼子', 'hollow', 'small up round indoor hard')], 'loud person small'),
      word('animal', '猫头鹰', 'quiet watch sharp', 'dark fly round big glow soft slow danger spin up secret',
        [link('time', '深夜', 'dark quiet', 'cold secret'), link('animal', '田鼠', 'small fast', 'dark under quiet')], 'quiet time watch'),
      word('animal', '公鸡', 'loud red up', 'colorful sharp tail yellow fast old fly joy',
        [link('time', '天刚亮', 'glow', 'quiet cold up fast red loud'), link('food', '院子里的米粒', 'small yellow', 'many')], 'up time loud'),
      word('animal', '鸽子', 'white fast small', 'many quiet fly love soft wish up round old',
        [link('place', '广场', 'big flat', 'many old joy'), link('tool', '腿上绑的信', 'small read', 'love secret flat old slim')], 'white tool fast'),
      word('animal', '天鹅', 'white slow quiet big', 'water surface curve slim soft love pair fly watch up',
        [link('place', '湖面', 'water quiet', 'blue flat surface big cold'), link('person', '跳芭蕾的人', 'white slim', 'soft music spin love quiet up')], 'white place slow')
    ] },
    { id: 'toy', name: '玩具', items: [
      word('tool', '积木', 'square hard colorful small', 'many store joy up fall indoor',
        [link('place', '搭出来的城堡', 'up square', 'small colorful hard old big fall'), link('person', '小朋友', 'small quiet', 'joy slow')], 'hard place square'),
      word('tool', '气球', 'round colorful up soft', 'hollow fly big red clear joy party small danger vanish loud pink',
        [link('time', '生日会', 'party joy', 'loud colorful many'), link('sky', '它飘进的天空', 'blue up', 'fast vanish big fly')], 'round sky up'),
      word('tool', '陀螺', 'spin fast hard small', 'round sharp old loud joy colorful electric glow',
        [link('tool', '抽它的鞭子', 'slim fast', 'soft loud'), link('place', '冬天的冰面', 'flat cold', 'hard big')], 'spin tool fast'),
      word('tool', '魔方', 'square colorful spin hard', 'small quiet many fast read slow',
        [link('person', '转得飞快的高手', 'fast', 'quiet joy watch many'), link('feel', '拼不回去的着急', 'hot fast', 'sad slow loud')], 'square feel spin'),
      word('tool', '布娃娃', 'soft small quiet', 'love pink old joy white round indoor secret',
        [link('wear', '给它换的小裙子', 'pink small', 'colorful soft flat'), link('person', '抱着它睡的孩子', 'small love', 'quiet dark soft')], 'soft wear quiet'),
      word('tool', '遥控车', 'fast electric loud small', 'hard spin red colorful square joy',
        [link('vehicle', '真正的汽车', 'fast big', 'loud hot red hard'), link('tool', '手里的遥控器', 'square small', 'electric hard flat')], 'fast vehicle loud')
    ] },
    { id: 'story', name: '故事人物', items: [
      word('person', '孙悟空', 'fast up joy danger', 'red yellow loud fly hot hard tail old spin vanish',
        [link('animal', '猴子', 'fast', 'joy loud small tail up soft yellow'), link('tool', '金箍棒', 'slim hard', 'yellow glow big danger fast')], 'fast tool up'),
      word('person', '嫦娥', 'fly quiet sad', 'white love old cold up slow glow wish secret vanish soft',
        [link('sky', '月亮', 'round glow', 'cold white quiet dark up'), link('animal', '玉兔', 'white soft', 'small quiet love')], 'quiet sky sad'),
      word('person', '哪吒', 'small fast danger red', 'loud fly hot joy up water old spin',
        [link('vehicle', '风火轮', 'hot round', 'fast spin red pair fly'), link('plant', '重生用的莲藕莲花', 'pink', 'water hollow white round surface green')], 'fast vehicle small'),
      word('person', '灰姑娘', 'sad love joy wish', 'old quiet secret fast party slow twinkle white',
        [link('wear', '水晶鞋', 'clear', 'twinkle pair small hard glow'), link('time', '午夜十二点', 'dark', 'fast vanish danger loud quiet')], 'love wear joy'),
      word('person', '小红帽', 'red small danger', 'joy soft slow love quiet store',
        [link('animal', '大灰狼', 'danger big', 'sharp dark fast secret'), link('place', '去外婆家的森林', 'green', 'dark big quiet danger')], 'red animal small'),
      word('person', '美人鱼', 'water love sad quiet', 'slim tail blue wish vanish under music curve old secret',
        [link('animal', '鱼', 'water', 'tail slim fast soft'), link('place', '海底', 'blue under', 'dark water cold quiet big')], 'sad place water')
    ] },
    // 以下为第 16 轮新增：给原先只有六个词的物类补词，进阶时候选词才换得开
    { id: 'meal', name: '三餐', items: [
      word('food', '鸡蛋', 'round hard small', 'white yellow soft hollow tasty hot many',
        [link('animal', '下蛋的母鸡', 'small loud', 'yellow slow love red'), link('place', '鸡窝', 'soft small', 'hot many indoor')], 'round animal small'),
      word('food', '豆腐', 'white soft square', 'cold hot water flat quiet tasty old small',
        [link('plant', '黄豆', 'small yellow', 'many round'), link('tool', '磨盘', 'round spin', 'hard slow old big')], 'soft plant white'),
      word('food', '巧克力', 'dark hard small', 'soft love tasty hot vanish square joy secret',
        [link('feel', '甜蜜', 'love', 'joy soft hot pink'), link('time', '情人节', 'pair', 'love pink wish joy')], 'dark feel small'),
      word('food', '咖啡', 'hot dark water', 'tasty smell quiet hollow round',
        [link('time', '犯困的早上', 'slow', 'quiet up glow fast'), link('person', '赶着上班的人', 'fast', 'quiet many read slow')], 'hot time dark'),
      word('food', '汉堡', 'round soft hot', 'flat fast big tasty many smell red',
        [link('animal', '做肉饼的牛', 'big bw', 'slow'), link('place', '快餐店', 'fast many', 'loud indoor hot tasty')], 'round place soft'),
      word('food', '苹果', 'red round hard', 'green small tasty fall smell cold water',
        [link('plant', '果树', 'up green', 'big many'), link('person', '被它砸到头的人', 'read', 'fall small joy fast')], 'red plant round')
    ] },
    { id: 'ride', name: '出行', items: [
      word('vehicle', '公交车', 'big many loud', 'square slow green electric indoor hard',
        [link('place', '站牌下', 'many flat', 'slow loud'), link('person', '挤在一起的乘客', 'many', 'fast loud quiet slow')], 'big person loud'),
      word('vehicle', '摩托车', 'fast loud small', 'pair hot danger hard twinkle spin smell',
        [link('wear', '头盔', 'hard round', 'colorful hollow'), link('person', '送外卖的人', 'fast', 'hot danger')], 'fast wear loud'),
      word('vehicle', '直升机', 'up spin loud', 'fly fast danger small hard electric',
        [link('animal', '像蜻蜓一样', 'fly slim', 'small fast'), link('place', '楼顶的停机坪', 'up flat', 'round square big')], 'loud animal spin'),
      word('vehicle', '马车', 'old slow pair', 'loud hollow round hard love white',
        [link('animal', '拉车的马', 'fast big', 'tail loud pair'), link('person', '坐在里面的贵族', 'old', 'quiet twinkle up love')], 'slow animal old'),
      word('vehicle', '帆船', 'quiet slow old', 'water surface white big wish sharp blue flat',
        [link('sky', '推着它走的海风', 'fast', 'blue big loud'), link('place', '海面', 'blue water', 'big surface quiet')], 'quiet sky old'),
      word('vehicle', '缆车', 'up slow quiet', 'hollow small watch electric square danger many',
        [link('place', '山顶', 'up cold', 'big green watch danger'), link('tool', '吊着它的钢索', 'slim hard', 'up')], 'up tool quiet')
    ] },
    { id: 'wood', name: '花木', items: [
      word('plant', '樱花', 'pink many soft', 'white small fall vanish love smell watch joy up',
        [link('time', '短短的春天', 'fast', 'green hot love vanish joy soft'), link('person', '树下赏花的人', 'watch many', 'joy love party')], 'soft person pink'),
      word('plant', '枫树', 'red big many', 'yellow fall flat sharp old colorful sad up watch hard',
        [link('time', '秋天', 'cold', 'yellow quiet fall sad red'), link('food', '枫糖', 'yellow', 'slow soft tasty water')], 'many time red'),
      word('plant', '柳树', 'green slim soft', 'curve big many fall tail water slow quiet sad old',
        [link('place', '河岸', 'water', 'quiet green surface'), link('sky', '春风', 'soft', 'fast hot green')], 'soft place slim'),
      word('plant', '蘑菇', 'small round soft', 'white red danger tasty spot many quiet dark colorful',
        [link('sky', '雨后', 'water', 'cold quiet'), link('tool', '像一把伞', 'round', 'small up hollow')], 'small tool soft'),
      word('plant', '椰子树', 'big up slim', 'hard round hollow curve green water fall tasty',
        [link('place', '热带海边', 'hot', 'water yellow flat blue'), link('food', '清甜的椰汁', 'white water', 'cold tasty clear')], 'slim food up'),
      word('plant', '含羞草', 'small green quiet', 'fast sharp soft pink secret danger slim flat',
        [link('feel', '害羞', 'quiet pink', 'secret love hot'), link('person', '碰它一下的人', 'soft', 'small fast joy')], 'green feel small')
    ] },
    // 以下为第 17 轮新增：天象、衣物、时间、心情也补到十二个词；「说不清」专收抽象的心情
    { id: 'weather', name: '天色', items: [
      word('sky', '太阳', 'round glow up big', 'hot yellow red wish old danger love',
        [link('plant', '追着它的向日葵', 'yellow round', 'up hot many'), link('wear', '墨镜', 'dark pair', 'clear hot small')], 'glow plant round'),
      word('sky', '冰雹', 'cold round danger', 'hard fall small white loud many clear fast',
        [link('vehicle', '被砸坏的车', 'hard', 'loud danger fall flat'), link('food', '像冰块', 'cold clear', 'hard small square')], 'cold vehicle round'),
      word('sky', '大雾', 'white quiet slow', 'soft secret vanish dark water cold big danger hollow',
        [link('vehicle', '不敢开快的车', 'slow glow', 'danger quiet'), link('feel', '看不清前路', 'secret', 'dark danger slow vanish')], 'slow feel white'),
      word('sky', '龙卷风', 'fast danger loud', 'spin big up slim dark tail curve hollow old',
        [link('tool', '像个漏斗', 'hollow slim', 'spin up sharp round'), link('place', '被卷走的房顶', 'fly up', 'danger vanish fall square')], 'danger tool fast'),
      word('sky', '极光', 'glow quiet slow', 'green colorful cold dark twinkle curve wish watch big joy blue',
        [link('place', '北极', 'cold', 'white big dark quiet'), link('wear', '像飘动的绸带', 'soft slim', 'colorful green curve')], 'quiet place glow'),
      word('sky', '乌云', 'dark big slow', 'soft sad water many fly bw danger',
        [link('feel', '心情不好', 'sad', 'dark slow quiet'), link('time', '快下雨的时候', 'water dark', 'fast danger quiet')], 'dark feel big')
    ] },
    { id: 'outfit', name: '穿戴', items: [
      word('wear', '领带', 'slim quiet colorful', 'up stripe soft tail read hard spot curve blue sharp',
        [link('person', '上班的人', 'quiet read', 'many slow fast up'), link('place', '写字楼', 'up square', 'big hard indoor many')], 'slim person quiet'),
      word('wear', '戒指', 'round small love', 'hard glow twinkle hollow wish yellow party secret',
        [link('person', '新娘', 'love white', 'pair joy twinkle'), link('time', '求婚那天', 'joy love', 'wish party fast secret')], 'round person small'),
      word('wear', '泳衣', 'small soft colorful', 'water pink hot joy surface fast flat blue',
        [link('place', '游泳池', 'water', 'blue square big surface under'), link('time', '夏天', 'hot', 'water joy')], 'small time soft'),
      word('wear', '睡衣', 'soft quiet big', 'indoor dark slow love pink spot colorful old',
        [link('time', '晚上', 'dark quiet', 'slow indoor'), link('tool', '枕头和被子', 'soft', 'white flat square hot indoor')], 'quiet time soft'),
      word('wear', '羽绒服', 'big hot soft', 'white hollow store dark fly round red smell',
        [link('animal', '鸭子的绒毛', 'white soft', 'small fly many'), link('sky', '寒潮', 'cold', 'white fast danger fall')], 'soft animal hot'),
      word('wear', '旗袍', 'slim red old', 'curve soft colorful love slow watch twinkle flat pink party',
        [link('person', '老上海的小姐', 'old', 'slim slow love quiet'), link('tool', '绣花针', 'sharp small', 'slim hard colorful')], 'slim tool old')
    ] },
    { id: 'days', name: '日子', items: [
      word('time', '情人节', 'love pair joy', 'pink party secret wish red sad tasty hot',
        [link('plant', '一束玫瑰', 'red', 'love many pink smell sharp'), link('food', '巧克力', 'dark small', 'love tasty square soft')], 'joy food love'),
      word('time', '清明节', 'sad quiet old slow', 'green love water up fly wish',
        [link('sky', '细雨', 'water', 'sad slim cold quiet fall'), link('person', '去世的亲人', 'old', 'love sad quiet vanish under')], 'quiet person slow'),
      word('time', '暑假', 'hot joy slow', 'big many loud wish vanish green party',
        [link('person', '学生', 'small joy', 'many read loud'), link('place', '游泳池和海边', 'water', 'hot blue surface joy')], 'joy place slow'),
      word('time', '周末', 'joy slow quiet pair', 'vanish wish indoor love soft watch tasty',
        [link('tool', '不用响的闹钟', 'quiet', 'round loud vanish'), link('place', '商场', 'many', 'indoor loud big colorful joy')], 'pair tool slow'),
      word('time', '午夜', 'quiet secret danger', 'dark cold vanish round old slow',
        [link('sky', '满天星星', 'twinkle', 'many small glow dark'), link('feel', '睡不着', 'quiet sad', 'dark slow wish danger')], 'quiet sky danger'),
      word('time', '愚人节', 'joy secret loud', 'danger fast many party fall colorful',
        [link('person', '上当的朋友', 'joy', 'sad loud secret fast'), link('tool', '整人的盒子', 'secret square', 'joy danger small hollow')], 'secret tool joy')
    ] },
    { id: 'knot', name: '说不清', items: [
      word('feel', '拖延', 'slow wish quiet', 'sad many secret fall old',
        [link('time', '最后一天', 'fast', 'vanish danger loud hot'), link('tool', '没动的作业本', 'read flat', 'white many square quiet')], 'slow tool wish'),
      word('feel', '尴尬', 'hot red quiet', 'secret hard cold vanish slow danger',
        [link('person', '盯着你的人', 'many watch', 'quiet loud joy'), link('place', '想钻的地缝', 'under small', 'dark slim secret hollow')], 'quiet place hot'),
      word('feel', '吃醋', 'hot sad love', 'red secret pair loud watch sharp pink danger',
        [link('food', '一瓶醋', 'sharp', 'smell dark water old'), link('person', '和别人说笑的恋人', 'pair love', 'joy watch pink')], 'hot food love'),
      word('feel', '犹豫', 'slow quiet pair', 'spin wish curve many secret soft',
        [link('place', '岔路口', 'pair', 'slim sharp curve many'), link('time', '半天过去了', 'slow', 'vanish quiet')], 'quiet place slow'),
      word('feel', '幸福', 'love hot quiet', 'joy soft wish glow tasty party pink pair',
        [link('person', '一家人', 'many love', 'pair joy old small'), link('place', '家', 'indoor', 'hot small love soft')], 'hot person love'),
      word('feel', '着急', 'hot loud danger', 'fast red spin up wish many',
        [link('animal', '热锅上的蚂蚁', 'small many', 'hot fast spin'), link('time', '快迟到了', 'fast', 'loud danger vanish')], 'hot animal loud')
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
    金鱼: 'watch indoor love | feel:love quiet | person:slow | food:small | tool:clear round | place:indoor',
    // 第 11 轮的三组
    医生: 'indoor smell | person:sad slow | wear:white | feel:danger wish | food:small white | time:slow',
    老师: 'watch wish | tool:read square flat | feel:love wish | time:slow | plant:colorful many',
    农民: 'wish joy | tool:sharp slim old | animal:big slow | place:green big flat | food:yellow many tasty | time:hot wish | wear:round yellow | feel:joy wish | vehicle:slow loud',
    警察: '| wear:blue dark hard | tool:electric hard | place:danger dark | animal:fast loud | feel:danger | time:dark',
    画家: 'secret joy | person:quiet watch slow | plant:colorful soft | feel:joy love sad | sky:colorful twinkle | wear:colorful old',
    快递员: 'wish joy | person:wish joy many | place:many | feel:joy wish | wear:blue yellow | food:hot tasty | time:fast',
    灯笼: '| sky:round glow dark | tool:glow slim | feel:joy party | person:small joy | food:round tasty | plant:red round',
    毛笔: '| tool:dark flat square | feel:quiet | plant:slim hard | time:old slow | place:indoor quiet',
    折扇: 'watch secret | person:old quiet hot | time:hot old | feel:quiet cold | tool:flat soft | place:hot',
    风筝: 'wish | person:small fast joy | place:green big flat | time:green fast | tool:slim | feel:joy wish | plant:slim',
    象棋: '| tool:flat square | place:quiet green | time:slow old | feel:quiet joy | vehicle:fast',
    花瓶: 'indoor watch | place:indoor | tool:hard round | person:watch love | feel:love quiet | time:old',
    想家: '| person:old love | time:party dark quiet | vehicle:fast many slow | sky:round glow | tool:old love | plant:old',
    暗恋: '| time:slow | place:quiet many read | tool:read secret flat | sky:dark twinkle | food:tasty | animal:small fast',
    紧张: '| tool:loud spin | time:fast slow | sky:dark loud | animal:small fast',
    后悔: '| person:sad | sky:water dark | tool:vanish | place:dark quiet | vehicle:fast vanish',
    得意: '| tool:glow up | place:up many | time:joy party | wear:glow colorful | food:tasty | plant:up',
    寂寞: '| person:quiet slow | place:big hollow quiet | animal:small quiet | tool:glow small | plant:slow quiet | food:cold',
    // 第 12 轮的三组
    鲸鱼: 'watch love | vehicle:big slow water | person:watch small joy | feel:quiet love | sky:up water',
    海豚: 'watch love | food:small water | vehicle:fast water | feel:joy love | sky:up',
    鲨鱼: '| place:blue under dark | person:fast watch | vehicle:fast water | tool:sharp curve',
    海龟: 'love | wear:hard round | food:clear soft | plant:green water | feel:quiet slow',
    螃蟹: 'tasty | place:yellow surface hollow | wear:hard | time:round party | feel:danger | person:tasty joy',
    海星: 'watch | animal:hard small | person:small joy | tool:flat sharp | feel:quiet joy',
    洗衣机: 'store indoor | sky:spin loud water | time:slow loud | person:quiet slow | food:white soft',
    电视机: 'indoor music joy | place:indoor | feel:joy sad | tool:small electric | food:small tasty',
    吹风机: 'indoor | place:indoor water | tool:slim electric | feel:hot | wear:soft water',
    台灯: 'indoor | place:indoor quiet | person:read quiet | sky:round glow | animal:small fly | feel:quiet',
    沙发: 'indoor love store | place:indoor | person:many slow quiet | tool:square soft | time:slow dark | food:tasty small',
    镜子: 'indoor | place:indoor | feel:joy sad love | tool:clear | time:old | sky:clear quiet | animal:small watch',
    火山: 'watch vanish | person:fast danger | time:old | tool:hot | food:hot red',
    沙漠: 'vanish | sky:hot glow | person:slow wish | feel:hot wish | time:hot old | vehicle:slow | food:water',
    瀑布: 'watch joy | person:watch small | feel:joy | plant:green | animal:water fast | tool:clear slim',
    山洞: 'indoor | person:secret small old | feel:danger quiet | sky:dark | time:old dark | place:under small',
    草原: 'watch joy | person:fast joy | vehicle:fast | plant:green many small | feel:quiet joy | time:green hot',
    小岛: 'joy wish secret | person:quiet small | feel:quiet joy wish | sky:hot blue glow | animal:water small | food:round water | wear:small colorful',
    // 第 14 轮的三组
    孔雀: '| place:green big | feel:joy love | plant:colorful | wear:colorful twinkle big | time:green joy | animal:colorful',
    鹦鹉: '| place:green hot | plant:green up | feel:joy | food:small hard | wear:colorful | animal:colorful fly',
    猫头鹰: '| place:green dark up | plant:big dark up | feel:quiet danger | sky:dark round | person:watch quiet read | tool:round glow clear',
    公鸡: '| place:green flat old | person:old quiet slow | sky:red glow up | feel:joy loud | wear:colorful red | tool:loud small | animal:small yellow',
    鸽子: '| person:old love many | sky:white blue | feel:love wish quiet | food:small yellow many | time:party joy | plant:green',
    天鹅: '| feel:love quiet | sky:blue white | wear:white soft | plant:green water | food:small green water | time:cold | animal:small yellow',
    积木: '| plant:hard | feel:joy quiet | tool:square small store | time:slow',
    气球: '| person:small joy | feel:joy wish | place:party many joy | food:round | animal:small curve',
    陀螺: '| person:small joy fast | feel:joy | time:old cold | plant:hard | sky:fast spin',
    魔方: '| tool:square small | time:fast slow | place:indoor quiet',
    布娃娃: '| feel:love quiet joy | animal:soft small | place:indoor small | time:dark quiet | plant:soft white | tool:soft slim',
    遥控车: '| person:small joy | place:flat big indoor | feel:joy fast | time:party joy',
    孙悟空: '| sky:white fast up | person:quiet slow many | place:up green water | feel:joy hot | plant:pink round | food:round pink tasty | wear:yellow round | time:old | vehicle:fast fly',
    嫦娥: '| time:dark quiet party round | feel:sad cold | place:cold quiet | food:round tasty small | person:sad love | wear:white soft slim | plant:smell old | vehicle:fly up',
    哪吒: '| wear:red soft slim | place:water blue | animal:water big danger | feel:hot loud joy | person:small loud | tool:round sharp slim | sky:hot fast | time:old',
    灰姑娘: '| vehicle:round yellow | person:love party up | plant:round yellow | place:party big many | feel:wish love sad | animal:small white | tool:twinkle old | sky:dark',
    小红帽: '| food:tasty small store | wear:red soft | person:old love slow | feel:danger joy | tool:store hollow | plant:colorful green | time:old',
    美人鱼: '| person:love up | sky:water fast loud | feel:love sad wish | tool:sharp | food:water | wear:slim twinkle | time:old | vehicle:surface danger',
    // 第 16 轮的三组
    鸡蛋: '| time:quiet glow | person:small hot | food:soft hot white | tool:hot round | sky:round yellow | feel:danger soft',
    豆腐: '| food:hot red tasty | person:old slow | time:old quiet | place:old indoor water | feel:quiet soft',
    巧克力: '| person:love small pair | plant:small hard | food:soft tasty white | tool:square small | place:indoor cold | sky:dark',
    咖啡: '| plant:small dark hard | place:quiet indoor smell | tool:hollow round hot | feel:up joy quiet | food:white soft tasty | animal:up fast',
    汉堡: '| food:red cold slim | person:fast small joy many | time:fast | plant:green flat small | feel:joy | tool:flat round',
    苹果: '| tool:sharp square electric | animal:small | food:tasty cold water | time:cold quiet | place:green many | feel:love danger | sky:cold',
    公交车: '| time:fast slow | feel:hot | tool:small flat | animal:big slow',
    摩托车: '| feel:fast danger joy | place:slim flat | sky:fast | animal:fast | tool:hard small | food:hot',
    直升机: '| tool:spin | person:danger fast watch up | sky:up loud fast | feel:danger fast | time:fast danger',
    马车: '| place:old slim | time:old dark party | feel:love slow | plant:round yellow | tool:round pair hard | food:green',
    帆船: '| animal:white fly up | person:slow quiet up | time:old | feel:wish quiet joy | tool:slim flat white | wear:white soft',
    缆车: '| person:watch pair small | feel:danger up love | sky:cold white up | animal:slim | time:slow cold',
    樱花: '| sky:pink fall soft | place:pink many up | feel:love sad wish | food:pink soft round | wear:pink old',
    枫树: '| place:red up watch | person:watch old | sky:fast cold | feel:sad old | animal:small tail | tool:flat small read',
    柳树: '| person:sad slim | time:green hot | feel:sad quiet | tool:slim soft | animal:small loud up | wear:slim soft',
    蘑菇: '| food:tasty hot soft | place:green dark quiet | person:small slow | feel:danger tasty | animal:small slow | time:water | wear:round',
    椰子树: '| person:up watch | animal:up fast hard | sky:hot glow fast | feel:slow joy | tool:hard round hollow | time:hot',
    含羞草: '| animal:small secret | time:fast | tool:slim | place:green small | sky:fast soft | food:small',
    // 第 17 轮的四组
    太阳: '| time:hot glow up | person:hot old | place:yellow hot flat | feel:hot joy wish love | tool:round glow hot | food:round yellow | animal:loud up red | sky:blue white',
    冰雹: '| tool:hard round white loud | plant:fall danger | feel:danger loud | person:danger fast | time:hot fast | sky:cold loud dark | place:white cold',
    大雾: '| place:white up vanish | person:slow quiet vanish | time:cold white quiet | wear:white soft | tool:clear glow loud | sky:white soft flat | animal:quiet secret | food:white soft water',
    龙卷风: '| vehicle:up fly fall | feel:danger loud | animal:fly fall slim | person:danger fast | time:fast danger | sky:dark loud | plant:fall up',
    极光: '| person:watch joy pair | feel:joy wish quiet love | time:dark cold quiet | sky:dark twinkle | tool:glow electric colorful | animal:white big',
    乌云: '| person:fast sad | wear:dark soft | tool:hollow round up | sky:water loud fall | place:dark | food:soft | animal:dark big slow',
    领带: '| tool:slim flat | feel:up hard quiet | time:love old | wear:white square | animal:slim tail',
    戒指: '| feel:love joy wish | tool:round hollow | place:quiet twinkle | wear:white | food:round hollow | animal:round glow',
    泳衣: '| person:fast water small | sky:hot glow | feel:joy | tool:round clear | animal:water fast | wear:small clear',
    睡衣: '| person:quiet slow indoor | place:indoor quiet soft | feel:quiet joy soft | sky:dark quiet round | animal:soft small',
    羽绒服: '| time:cold | place:cold white up | person:cold round | feel:hot | tool:round soft | plant:white soft | food:round white',
    旗袍: '| time:old party | place:old | feel:love quiet | plant:pink many red | sky:quiet | food:old quiet water | wear:up pair',
    情人节: '| person:love pair joy | feel:love joy wish | wear:twinkle round small | place:dark quiet watch tasty | sky:twinkle dark | tool:secret read glow',
    清明节: '| place:up green quiet old | plant:green slim soft white | feel:sad quiet love old | food:green soft round small | tool:hot vanish slim | animal:slow big',
    暑假: '| sky:hot glow loud | food:cold round red green | feel:joy wish quiet | animal:loud small | tool:read many cold spin | vehicle:fast up | wear:small round',
    周末: '| person:many love pair joy | feel:joy quiet soft | food:tasty hot | sky:up glow | vehicle:slow many | wear:soft',
    午夜: '| person:quiet slow secret | place:dark quiet hollow | animal:dark quiet fly watch | tool:round loud old | food:hot tasty | vehicle:slow vanish | wear:soft twinkle',
    愚人节: '| feel:joy fast danger | food:sharp secret hot | animal:fast small water | place:many read loud | wear:colorful sharp',
    拖延: '| person:quiet slow | feel:danger sad joy | place:indoor soft | animal:slow hard small | sky:dark | food:tasty many',
    尴尬: '| feel:red hot sad | time:slow quiet | sky:cold bw | plant:red round | food:hot red | animal:bw fly quiet | wear:pair red hollow | tool:quiet vanish',
    吃醋: '| feel:sad hot danger | place:sharp hot | time:love dark | plant:red sharp | animal:sharp hot loud | sky:dark',
    犹豫: '| person:quiet slow spin | feel:danger sad wish | tool:pair spin flat round | food:many pair | animal:slow | vehicle:slow',
    幸福: '| food:tasty hot love | time:slow old party | animal:soft small love | sky:glow hot colorful | feel:joy soft | tool:hot soft | plant:pink colorful',
    着急: '| person:fast loud hot | tool:loud fast round | feel:danger hot | vehicle:slow many fast | sky:fast loud | place:fast many | food:hot'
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
  /* 第 13 轮：逐类、逐图标把题库过了两遍。MORE_LINK 是玩家可能会用、此前整组都不认的相关事物，格式同 MORE。
     FAR 按图标列词：说得通但不典型的属性，机器猜词时加 1 分，比常用的 2 分少，典型的词仍然领先 */
  const MORE_LINK = {
    斑马: '| person:watch many | place:stripe bw', 企鹅: '| person:slow small love', 长颈鹿: '| person:watch small', 老虎: '| person:danger', 蜗牛: '| animal:soft slow | tool:hard round',
    西瓜: '| person:joy many', 香蕉: '| tool:curve', 辣椒: '| sky:hot', 汤圆: '| place:indoor hot', 轮船: '| time:slow', 高铁: '| animal:fast slim', 雨伞: '| time:water', 剪刀: '| food:sharp', 闹钟: '| sky:glow',
    蜡烛: '| person:old wish', 冰箱: '| person:many | feel:cold', 风扇: '| tool:spin electric | person:hot', 向日葵: '| person:watch joy', 仙人掌: '| person:danger', 荷花: '| person:watch | plant:green round', 玫瑰: '| plant:sharp green', 蒲公英: '| animal:small fly', 松树: '| person:old',
    医院: '| place:white', 沙滩: '| plant:up big', 电影院: '| place:dark | wear:pair', 雪山: '| animal:white | plant:cold', 游乐园: '| animal:joy colorful',
    消防员: '| person:danger | sky:hot | time:fast', 厨师: '| person:many | feel:joy', 宇航员: '| time:slow', 歌手: '| time:party dark',
    彩虹: '| person:watch joy', 闪电: '| person:danger | place:dark | animal:fast', 台风: '| person:danger', 月亮: '| tool:round glow', 流星: '| tool:glow | vehicle:fast', 大雪: '| animal:cold white',
    围巾: '| wear:cold hot | place:cold', 手套: '| wear:hot cold | place:cold', 高跟鞋: '| wear:pink | tool:sharp slim', 草帽: '| wear:hot', 雨靴: '| feel:joy | tool:water', 墨镜: '| wear:hot',
    端午节: '| animal:big fast', 万圣节: '| tool:sharp fly', 圣诞节: '| place:indoor hot', 生日: '| time:party | place:indoor', 大鼓: '| place:loud many', 吉他: '| sky:dark | plant:hard', 笛子: '| time:old | tool:slim', 小提琴: '| time:old | tool:slim', 铃铛: '| person:small joy',
    蝴蝶: '| person:watch', 萤火虫: '| person:small joy watch', 水母: '| person:danger watch', 章鱼: '| feel:danger | animal:small', 金鱼: '| animal:small',
    医生: '| vehicle:fast white', 农民: '| person:many old', 画家: '| time:old slow', 快递员: '| sky:hot water', 毛笔: '| place:water dark', 折扇: '| wear:old', 风筝: '| vehicle:fly up', 花瓶: '| food:water', 想家: '| wear:hot love', 得意: '| sky:up',
    海豚: '| animal:many', 鲨鱼: '| animal:small many | time:old', 海龟: '| tool:hard round | person:love', 小岛: '| time:slow hot'
  };
  const FAR = {
    bw: '鲸鱼 蝴蝶 电视机 折扇 冰箱', stripe: '彩虹 雨伞 手套 折扇 吉他 钢琴 热气球 蝴蝶 沙发 沙漠 瀑布', spot: '冰淇淋 章鱼 海星 雨伞 香蕉 仙人掌 大雪 月亮 海龟 鲸鱼 金鱼 水母 手套 雨靴',
    red: '警察 厨师 沙发 雨靴 折扇 电影院 轮船 手套 雨伞 生日 歌手 紧张 暗恋 魔术师 自行车 沙漠', green: '蜗牛 蒲公英 医生 萤火虫 雨靴 台灯 沙发 瀑布 高铁', yellow: '蜡烛 灯笼 萤火虫 雨伞 闪电 流星 快递员 蝴蝶 玫瑰 消防员 万圣节 辣椒 折扇 笛子',
    blue: '飞机 轮船 潜水艇 高铁 医生 雨伞 雪山 水母 蝴蝶 海龟 寂寞 闪电 渔夫 宇航员 企鹅 台风 风扇 雨靴 快递员 洗衣机 草原 冰箱', pink: '蝴蝶 汤圆 围巾 手套 高跟鞋 生日 水母 雨伞 海星 沙发 吹风机 章鱼',
    clear: '墨镜 金鱼 台灯 洗衣机 电视机', colorful: '沙滩 灯笼 水母 折扇 自行车 汤圆 高跟鞋 玫瑰 蜡烛 大鼓 端午节 沙发 瀑布 草原', twinkle: '宇航员 魔术师 沙滩 春节 生日 警察 消防员 游乐园 海星 电视机 大雪 瀑布',
    round: '面条 剪刀 玫瑰 圣诞节 春节 火山 山洞 吹风机 蜜蜂 围巾 大雪', sharp: '企鹅 飞机 渔夫 医生 风筝 火山 圣诞节 端午节 镜子', big: '消防员 闪电 春节 灯笼 山洞 章鱼 花瓶', small: '花瓶 灯笼 折扇 章鱼 水母 海龟 雨靴 镜子', flat: '面条 画家 冰箱 电影院 手套 风扇',
    hollow: '荷花 高铁 高跟鞋 火山 电影院 台灯', pair: '企鹅 玫瑰 暗恋 大鼓 沙发 海豚', many: '西瓜 金鱼 海豚 蝴蝶 冰箱 吉他 洗衣机 电视机 消防员 厨师 风筝 仙人掌 鲨鱼', slow: '小提琴 笛子 毛笔 蒲公英 荷花 风筝 折扇 沙滩 小岛 洗衣机',
    fast: '企鹅 金鱼 吉他 钢琴 彩虹 火山 医生', tail: '斑马 蒲公英', spin: '向日葵 蜗牛 雨伞 海豚 宇航员 飞机 灯笼 月亮', curve: '雨伞 鲸鱼 蒲公英',
    cold: '雨伞 雨靴 围巾 手套 潜水艇 水母 鲸鱼 蜗牛', hot: '荷花 萤火虫 香蕉 草帽 墨镜 玫瑰 大鼓 斑马 长颈鹿 蜜蜂 电视机 台风', water: '吹风机 闪电 大雪 雪山 花瓶 游乐园 画家', fly: '台风 流星 圣诞节 山洞',
    soft: '月亮 向日葵 小提琴 吉他 想家 暗恋 海豚 彩虹', hard: '图书馆 医院 雨伞 折扇 宇航员 火山 小岛', glow: '沙滩 消防员 万圣节 沙漠 警察 台风', dark: '蜡烛 台灯 水母 章鱼 灯笼 春节 圣诞节 鲸鱼 暗恋 电视机 警察', electric: '灯笼 电影院 警察 游乐园 水母 快递员',
    up: '熊猫 蜗牛 萤火虫 蝴蝶 蜜蜂 闹钟 长颈鹿', loud: '圣诞节 草原 剪刀', quiet: '仙人掌 玫瑰 松树 向日葵 章鱼 雨伞 墨镜 灯笼 风筝 老师', danger: '热气球 轮船 自行车 吹风机 鲸鱼 大雪 渔夫 魔术师 台灯', old: '面条 汤圆 自行车 雨伞 镜子 鲨鱼 瀑布 厨师',
    joy: '沙滩 冰淇淋 热气球 中秋节 端午节 大鼓 吉他 铃铛 蝴蝶 西瓜 老师', sad: '小提琴 笛子 蜡烛 月亮 歌手 玫瑰 镜子', wish: '蜡烛 月亮 灯笼 蒲公英 热气球 医院 医生 海星 飞机', fall: '闪电 飞机 热气球 花瓶 风筝 台风 山洞', vanish: '玫瑰 万圣节 水母 小岛 暗恋 台风 月亮',
    watch: '墨镜 熊猫 老虎 企鹅 春节 端午节 灯笼 闹钟 玫瑰 小岛 象棋 宇航员 风筝 医生 图书馆 游乐园', read: '春节 灯笼 紧张 钢琴 暗恋 快递员 闹钟', music: '春节 游乐园 闹钟 鲸鱼 老师', smell: '蜡烛 毛笔 西瓜 冰淇淋 汤圆 螃蟹 花瓶 渔夫 鲨鱼 春节 想家', tasty: '章鱼 冰箱 万圣节 圣诞节 蜜蜂 渔夫 荷花 向日葵 想家 农民',
    store: '高铁 渔夫 圣诞节 山洞 潜水艇', surface: '企鹅 水母 雨靴 瀑布', under: '鲨鱼 海龟 金鱼 螃蟹 火山', indoor: '象棋 毛笔 蜡烛 厨师 歌手 魔术师 小提琴 生日 春节 圣诞节 紧张 剪刀',
    love: '向日葵 钢琴 小提琴 歌手 彩虹 流星 沙滩 花瓶 荷花 小岛 电影院 雨伞 镜子', secret: '月亮 水母 宇航员 生日 流星 蜗牛 海龟 螃蟹 玫瑰 鲸鱼 蜡烛', party: '吉他 歌手 魔术师 热气球 沙滩 玫瑰 西瓜 冰淇淋'
  };
  /* 第 14 轮起，新词的不典型属性按词列出，并入 FAR */
  Object.entries({
    孔雀: 'loud party twinkle', 鹦鹉: 'blue watch up music', 猫头鹰: 'white old read', 公鸡: 'many watch hot', 鸽子: 'loud party store', 天鹅: 'round cold tail sad old',
    积木: 'yellow read party', 气球: 'curve store many', 陀螺: 'watch danger curve', 魔方: 'joy secret flat watch', 布娃娃: 'sad watch', 遥控车: 'watch slow danger',
    孙悟空: 'sharp glow secret small party', 嫦娥: 'big watch slim', 哪吒: 'round wish sad electric', 灰姑娘: 'glow vanish', 小红帽: 'sad secret tasty old', 美人鱼: 'fall soft small',
    鸡蛋: 'fall indoor', 豆腐: 'fall smell love', 巧克力: 'yellow wish party', 咖啡: 'joy music read', 汉堡: 'square yellow joy', 苹果: 'love wish yellow danger', 公交车: 'store watch blue yellow', 摩托车: 'red tail joy', 直升机: 'watch big round', 马车: 'twinkle party spin wish', 帆船: 'up joy pair', 缆车: 'glow joy slim cold',
    樱花: 'party wish old', 枫树: 'hot vanish spin', 柳树: 'love hot watch', 蘑菇: 'secret hollow smell up fast', 椰子树: 'hot old watch', 含羞草: 'love vanish watch',
    太阳: 'twinkle joy spin', 冰雹: 'twinkle vanish electric', 大雾: 'smell slim', 龙卷风: 'watch vanish sharp', 极光: 'vanish pink slim secret', 乌云: 'loud wish flat',
    领带: 'red love party', 戒指: 'old pair white', 泳衣: 'slim watch', 睡衣: 'hot stripe joy', 羽绒服: 'cold slow square', 旗袍: 'hard quiet secret',
    情人节: 'music smell watch soft', 清明节: 'cold fall white tasty', 暑假: 'fast read colorful watch', 周末: 'party loud music hot', 午夜: 'sad glow love wish twinkle', 愚人节: 'hollow tasty small',
    拖延: 'vanish joy danger read', 尴尬: 'sad joy small bw', 吃醋: 'smell dark tasty', 犹豫: 'sad hard danger', 幸福: 'colorful old music smell', 着急: 'electric small sad'
  }).forEach(([w, ids]) => L(ids).forEach(id => { FAR[id] = FAR[id] ? `${FAR[id]} ${w}` : w; }));
  /* 第 15 轮：同组里原先只靠一个属性分得开的词，各补一个区分点，格式同 MORE。
     香蕉皮会滑倒，礼服配白手套，毛笔蘸墨，象棋两人对下，想家想的是屋里，后悔像被刺了一下，公鸡好斗，春节烟花升空，哪吒是莲花化身 */
  const EDGE = { 香蕉: 'fall', 手套: 'white', 毛笔: 'water', 象棋: 'pair', 想家: 'indoor', 后悔: 'sharp', 公鸡: 'danger', 春节: 'up', 哪吒: 'pink' };
  /* 第 22 轮：按 tests/sim.js 的新手出题逐词查过，这些属性本来列在 FAR，谜底只加 1 分，同组别的词却加 2 分，说得越直白 AI 越往别处猜。
     确实典型的移到 also。sure 另外记下来，算候选词有多像时（ai.js 的 alike）不看它，进阶的候选词和发出去的链接才不会变 */
  const SURE = {
    老虎: 'watch', 熊猫: 'watch', 斑马: 'tail', 天鹅: 'tail', 鹦鹉: 'up', 金鱼: 'many', 章鱼: 'quiet', 螃蟹: 'under',
    辣椒: 'yellow', 香蕉: 'hot', 汉堡: 'yellow', 豆腐: 'smell', 松树: 'quiet', 仙人掌: 'many', 柳树: 'watch',
    闪电: 'water', 乌云: 'loud', 极光: 'vanish', 火山: 'fast hard', 山洞: 'big', 图书馆: 'watch', 直升机: 'big', 帆船: 'up',
    中秋节: 'joy', 端午节: 'joy colorful', 万圣节: 'glow', 灰姑娘: 'vanish glow', 警察: 'red', 尴尬: 'sad', 犹豫: 'hard',
    象棋: 'indoor watch', 灯笼: 'watch colorful', 笛子: 'yellow', 铃铛: 'joy', 草帽: 'hot', 领带: 'red'
  };
  /* 第 24 轮：六个节日都热闹、惊喜、要庆祝，共有的属性太多，各补一个别的节日没有的，同样记进 sure。
     春节贴春联，中秋思乡，端午粽子有尖角，万圣节南瓜掏空，圣诞节袜子装礼物，生日吹灭蜡烛 */
  const SIGN = { 春节: 'read', 中秋节: 'sad', 端午节: 'sharp', 万圣节: 'hollow', 圣诞节: 'store', 生日: 'vanish' };
  Object.entries(SIGN).forEach(([w, ids]) => { SURE[w] = SURE[w] ? `${SURE[w]} ${ids}` : ids; });
  Object.keys(FAR).forEach(id => { FAR[id] = L(FAR[id]).filter(w => !L(SURE[w] || '').includes(id)).join(' '); });
  /* 第 11 轮：谜底和两组主要相关事物的关系，按 links 的顺序写，几种都说得通时用 / 隔开，- 是没有合适的。
     第一种供机器出题时写上，全部供机器猜词时承认 */
  const REL = Object.fromEntries(`熊猫 need at;斑马 at -;企鹅 at need;长颈鹿 need at;老虎 at need;蜗牛 at need/at;西瓜 from at/use;香蕉 from use;辣椒 from use/at;冰淇淋 from at/use;面条 from need;汤圆 like/at from/inside
    自行车 need/use need;飞机 at like;轮船 at inside/need;高铁 at need;热气球 at need/inside;潜水艇 like at;雨伞 use/at -;剪刀 use use/need;闹钟 at/use use;蜡烛 use at/use;冰箱 inside/use at;风扇 at/use like
    向日葵 like/need inside;仙人掌 at like;荷花 at -;玫瑰 use at/use;蒲公英 need use;松树 at inside;图书馆 inside inside/use;医院 inside inside;沙滩 need at;电影院 inside inside;雪山 need inside;游乐园 inside inside/use
    消防员 need need;厨师 - need;宇航员 need at;渔夫 need need/at;魔术师 need need;歌手 need -;彩虹 at/from like;闪电 - at;台风 at -;月亮 like at;流星 use at;大雪 - at
    围巾 at/use from;手套 at/use use;高跟鞋 use -;草帽 from use/at;雨靴 use/at at/use;墨镜 use/at at;春节 inside/need inside/need;中秋节 at/inside inside/need;端午节 inside/need inside/need;万圣节 need/inside inside/need;圣诞节 inside/need inside/need;生日 need/inside inside
    钢琴 need/use at;大鼓 at/use from;吉他 at -;笛子 from like;小提琴 from/inside/need -;铃铛 use at;蝴蝶 need/at at;蜜蜂 need/at need;萤火虫 at at;水母 at like;章鱼 at like/inside;金鱼 at at/need
    医生 at need;老师 at need/use;农民 need at;警察 need use;画家 need at;快递员 need need/inside;灯笼 at at;毛笔 from use/need;折扇 like from;风筝 need/at like;象棋 need/use inside;花瓶 inside/use from
    想家 - need;暗恋 need -;紧张 at from;后悔 from need;得意 from like;寂寞 at like/at
    鲸鱼 need at;海豚 at at;鲨鱼 need -;海龟 at -;螃蟹 inside inside;海星 like at;洗衣机 use at;电视机 use at;吹风机 like use;台灯 use at;沙发 at/use -;镜子 inside/use use
    火山 like inside;沙漠 inside inside;瀑布 at need;山洞 inside need;草原 inside at;小岛 need inside
    孔雀 like at;鹦鹉 like/need at;猫头鹰 at need;公鸡 at need;鸽子 at use;天鹅 at like;积木 like use;气球 at at;陀螺 need at;魔方 use -;布娃娃 need/inside use;遥控车 like need
    孙悟空 from/like need;嫦娥 at at/need;哪吒 need from;灰姑娘 need at;小红帽 - at;美人鱼 like/from at
    鸡蛋 from at;豆腐 from need;巧克力 like at/use;咖啡 at/use use;汉堡 from at;苹果 from -;公交车 at use/inside;摩托车 need use/need;直升机 like at;马车 need use/inside;帆船 need at;缆车 at need
    樱花 at -;枫树 at -;柳树 at at;蘑菇 at like;椰子树 at inside;含羞草 like -
    太阳 use -;冰雹 at/use like;大雾 at -;龙卷风 like at;极光 at like;乌云 like/from at;领带 use at;戒指 use at/use;泳衣 at/use at;睡衣 at/use need/at;羽绒服 from at/use;旗袍 use from/need
    情人节 inside/need inside/need;清明节 at need;暑假 use/inside at;周末 - at;午夜 at/inside at;愚人节 need need/inside;拖延 at at/from;尴尬 from need;吃醋 like from;犹豫 at/from like;幸福 need at/need;着急 like at/from`
    .split(/[;\n]/).map(x => L(x.trim())).map(([w, ...r]) => [w, r.map(x => (x === '-' ? [] : x.split('/')))]));
  /* 弱关联只认最稳妥的几种：地点、时间、天象是「常在」，动物的食物是「需要」，物品给人是「用于」 */
  const weakRel = (main, cls) => (['place', 'time', 'sky'].includes(cls) ? ['at'] : main === 'animal' && cls === 'food' ? ['need'] : ['tool', 'wear', 'food', 'vehicle'].includes(main) && cls === 'person' ? ['use'] : []);
  const mix = (list, extra, but = []) => { extra.forEach(a => { if (!list.includes(a) && !but.includes(a)) list.push(a); }); };
  GROUPS.forEach(g => g.items.forEach(w => {
    const plain = w.also.slice();
    w.weak = [];
    [MORE, MORE_NEW, MORE_LINK, EDGE].forEach(book => {
      const [own, ...rest] = (book[w.name] || '').split('|');
      mix(w.also, L(own), w.attrs);
      rest.forEach(part => {
        const [cls, attrs] = part.trim().split(':'), strong = w.links.find(l => l.cls === cls), weak = w.weak.find(l => l.cls === cls);
        if (strong) mix(strong.also, L(attrs), strong.attrs); else if (weak) mix(weak.attrs, L(attrs)); else w.weak.push({ cls, attrs: L(attrs), rel: weakRel(w.cls, cls) });
      });
    });
    w.sure = L(SURE[w.name] || '');
    w.sign = L(SIGN[w.name] || '');
    mix(w.also, w.sure, w.attrs);
    w.loose = w.also.filter(id => !plain.includes(id) && !w.sure.includes(id));
    w.links.forEach((l, i) => { l.rel = REL[w.name][i]; });
    w.far = Object.keys(FAR).filter(id => L(FAR[id]).includes(w.name) && !w.attrs.includes(id) && !w.also.includes(id));
  }));
  /* 题包：每包至少六组，一局六题才能取自六个不同题组。bank 是题包出现时的题组数，更早的口令和存档没有题包 */
  const DECKS = [
    { id: 'nature', name: '自然', groups: L('animal plant sky tiny sea land bird wood weather') },
    { id: 'life', name: '生活', groups: L('food vehicle tool place wear home toy meal ride outfit') },
    { id: 'people', name: '人文', groups: L('person festival music job craft mood story days knot') }
  ];
  const DECK_BANK = 18;
  /* 每周主题：写法和题包一样，只是范围按场景凑，一个题组可以属于几个主题。bank 是用得到的题组数。
     已经发布的主题不能改题组，改了旧链接、旧存档和正在进行的那一周都会换题；新主题接在末尾，再到 calendar.js 的 WEEKS 添一行 */
  const THEMES = [
    { id: 'festive', name: '过年过节', groups: L('festival days meal craft toy wear outfit') },
    { id: 'office', name: '上班的日子', groups: L('job person ride outfit mood knot') },
    { id: 'seaside', name: '海边假日', groups: L('sea sky land vehicle bird tiny') },
    { id: 'childhood', name: '童年', groups: L('toy story tiny animal music food') },
    { id: 'trip', name: '出门旅行', groups: L('vehicle ride place land weather outfit') },
    { id: 'hike', name: '山野散步', groups: L('animal plant wood tiny bird land sky') },
    { id: 'indoors', name: '宅在家', groups: L('home tool meal food music toy') },
    { id: 'oldtimes', name: '老时光', groups: L('craft music story days wood festival') }
  ].map(t => ({ ...t, bank: 28 }));
  GROUPS.forEach(g => { g.words = g.items.map(w => w.name); });
  const BOOK = Object.fromEntries(GROUPS.flatMap(g => g.items.map(w => [w.name, w])));

  const api = { GROUPS, BOOK, DECKS, DECK_BANK, THEMES, FAR };
  root.TY = Object.assign(root.TY || {}, { words: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
