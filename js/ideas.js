/* 自由出题用的灵感词：不想自己想时随手抽一个。机器不认识这些词，也不参与算分。
   范围会告诉猜者，所以只分大类。 */
(function (root) {
  'use strict';
  const L = s => s.split(' ');
  const ANY = '不限';
  const TOPICS = [
    { name: '物品', words: L('闹钟 洗衣机 充电宝 行李箱 望远镜 指甲刀 遥控器 存钱罐 拼图 牙刷 灭火器 风筝') },
    { name: '吃喝', words: L('火锅 珍珠奶茶 爆米花 粽子 煎饼 榴莲 棉花糖 方便面 豆腐脑 烤红薯 酸梅汤 荷包蛋') },
    { name: '地方', words: L('游乐园 理发店 菜市场 温泉 沙漠 加油站 动物园 电梯 健身房 机场 夜市 幼儿园') },
    { name: '成语', words: L('画蛇添足 守株待兔 对牛弹琴 井底之蛙 雪中送炭 掩耳盗铃 狐假虎威 亡羊补牢 水落石出 一箭双雕 鸡飞狗跳 叶公好龙') },
    { name: '故事', words: L('西游记 嫦娥奔月 白雪公主 龟兔赛跑 灰姑娘 小红帽 牛郎织女 丑小鸭 哪吒闹海 三只小猪 愚公移山 海的女儿') },
    { name: '心情', words: L('想家 尴尬 失眠 暗恋 松一口气 起床气 嫉妒 惊喜 选择困难 怀旧 紧张 无聊') },
    { name: '生活', words: L('堵车 搬家 加班 赶火车 相亲 减肥 钓鱼 露营 抢红包 忘带钥匙 排队 晒被子') }
  ];
  /* 词表的指纹：默契挑战的同题链接带上它，词表改过后旧链接会失效，不会悄悄换成别的词 */
  const PRINT = [...TOPICS.map(t => t.name + t.words.join()).join()].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 1000003, 7);
  const isTopic = x => x === ANY || TOPICS.some(t => t.name === x);
  /* 随机抽一个，尽量避开 used；random 返回 0 到 1 */
  function pick(topic, used, random) {
    const all = TOPICS.filter(t => topic === ANY || t.name === topic).flatMap(t => t.words.map(word => ({ word, topic: t.name })));
    const fresh = all.filter(x => !used.includes(x.word)), pool = fresh.length ? fresh : all;
    return pool[Math.floor(random() * pool.length)];
  }

  const api = { ANY, TOPICS, PRINT, isTopic, pick };
  root.TY = Object.assign(root.TY || {}, { ideas: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
