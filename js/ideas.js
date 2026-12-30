/* 自由出题用的灵感词：不想自己想时随手抽一个。机器不认识这些词，也不参与算分。
   范围会告诉猜者，所以只分大类。 */
(function (root) {
  'use strict';
  const L = s => s.split(' ');
  const ANY = '不限';
  const TOPICS = [
    { name: '物品', words: L('闹钟 洗衣机 充电宝 行李箱 望远镜 指甲刀 遥控器 存钱罐 拼图 牙刷 灭火器 风筝 雨刷 体温计 订书机 口红 骰子 摇椅 蚊香 算盘 鼠标 睡袋 锅铲 创可贴') },
    { name: '吃喝', words: L('火锅 珍珠奶茶 爆米花 粽子 煎饼 榴莲 棉花糖 方便面 豆腐脑 烤红薯 酸梅汤 荷包蛋 臭豆腐 糖葫芦 麻婆豆腐 寿司 柠檬茶 月饼 小笼包 口香糖 烤鸭 薯条 凉皮 蛋挞') },
    { name: '地方', words: L('游乐园 理发店 菜市场 温泉 沙漠 加油站 动物园 电梯 健身房 机场 夜市 幼儿园 图书馆 地铁站 水族馆 寺庙 停车场 天台 法庭 网吧 灯塔 果园 南极 洗手间') },
    { name: '成语', words: L('画蛇添足 守株待兔 对牛弹琴 井底之蛙 雪中送炭 掩耳盗铃 狐假虎威 亡羊补牢 水落石出 一箭双雕 鸡飞狗跳 叶公好龙 刻舟求剑 杯弓蛇影 如鱼得水 半途而废 一石二鸟 鹤立鸡群 望梅止渴 纸上谈兵 井井有条 胆小如鼠 热锅蚂蚁 锦上添花') },
    { name: '故事', words: L('西游记 嫦娥奔月 白雪公主 龟兔赛跑 灰姑娘 小红帽 牛郎织女 丑小鸭 哪吒闹海 三只小猪 愚公移山 海的女儿 卖火柴的小女孩 孔融让梨 后羿射日 司马光砸缸 武松打虎 睡美人 阿拉丁神灯 草船借箭 花木兰 皇帝的新装 乌鸦喝水 大闹天宫') },
    { name: '心情', words: L('想家 尴尬 失眠 暗恋 松一口气 起床气 嫉妒 惊喜 选择困难 怀旧 紧张 无聊 后悔 害羞 委屈 期待 心疼 孤独 着急 感动 生气 自豪 犹豫 心虚') },
    { name: '生活', words: L('堵车 搬家 加班 赶火车 相亲 减肥 钓鱼 露营 抢红包 忘带钥匙 排队 晒被子 熬夜 迟到 理发 看牙医 打针 做噩梦 考驾照 遛狗 养猫 停电 逛超市 拍合照') }
  ];
  /* 词表分版：每一版是各范围的前几个词。默契挑战只在自己那一版里抽，所以加词不会改动旧链接和旧存档。
     新词只能接在各范围末尾，并在 DEALS 后面添上新的个数；中途改动或删掉旧词，旧指纹就对不上，链接会失效 */
  const DEALS = [12, 24], DEAL = DEALS[DEALS.length - 1];
  const print = deal => [...TOPICS.map(t => t.name + t.words.slice(0, deal).join()).join()].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 1000003, 7);
  const PRINTS = Object.fromEntries(DEALS.map(n => [n, print(n)]));
  /* 玩家自己的词包也能当范围，写作「我的·名字」，名字最多四个字。label 是给人看的说法 */
  const OWN = '我的·', own = name => OWN + name, isOwn = x => typeof x === 'string' && x.startsWith(OWN) && x.slice(OWN.length).trim().length > 0 && [...x.slice(OWN.length)].length <= 4;
  const label = x => (isOwn(x) ? x.slice(OWN.length) : x);
  const isTopic = x => x === ANY || TOPICS.some(t => t.name === x) || isOwn(x);
  /* 随机抽一个，尽量避开这一局的 used 和前几局写过的 past，避不开时先放宽 past；random 返回 0 到 1。topic 是自己的词包时，词由 mine 给出 */
  function pick(topic, used, random, mine, past = []) {
    const all = mine ? mine.map(word => ({ word, topic })) : TOPICS.filter(t => topic === ANY || t.name === topic).flatMap(t => t.words.map(word => ({ word, topic: t.name })));
    const fresh = all.filter(x => !used.includes(x.word)), rare = fresh.filter(x => !past.includes(x.word)), pool = [rare, fresh, all].find(x => x.length);
    return pool[Math.floor(random() * pool.length)];
  }

  const api = { ANY, TOPICS, DEALS, DEAL, PRINTS, own, isOwn, label, isTopic, pick };
  root.TY = Object.assign(root.TY || {}, { ideas: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
