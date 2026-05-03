const DAILY_QUOTES = [
  { cn: "今天多走一步，明天客户就离你更近一步。", en: "One more step today brings tomorrow's customer closer." },
  { cn: "好机会不会等人，主动拜访才会遇见答案。", en: "Opportunity does not wait; answers come from active visits." },
  { cn: "每一次敲门，都是为信任打开一条缝。", en: "Every knock opens a small door to trust." },
  { cn: "地推不是碰运气，是把可能变成确定。", en: "Field sales is not luck; it turns possibility into certainty." },
  { cn: "客户记住的不是话术，而是你持续出现的诚意。", en: "Clients remember not scripts, but the sincerity of showing up." },
  { cn: "把路线走实，把关系走近，把结果走出来。", en: "Walk the route, build the relationship, earn the result." },
  { cn: "今天被拒绝的地方，也可能是下次成交的入口。", en: "A rejection today may be the doorway to a deal next time." },
  { cn: "销售的底气，来自每天真实的行动量。", en: "Sales confidence comes from real daily action." },
  { cn: "别怕慢，怕的是今天没有新增一个机会。", en: "Do not fear slow progress; fear no new opportunity today." },
  { cn: "每一次记录，都是下一次成交的线索。", en: "Every note is a clue for the next deal." },
  { cn: "走出去，市场才会给你反馈。", en: "Step out, and the market will answer." },
  { cn: "把陌生变熟悉，把熟悉变信任。", en: "Turn strangers into contacts, and contacts into trust." },
  { cn: "今天的拜访密度，决定明天的转化速度。", en: "Today's visit density shapes tomorrow's conversion speed." },
  { cn: "优秀的销售，不等客户想起你。", en: "Great salespeople do not wait to be remembered." },
  { cn: "先到现场，才有现场感；先见客户，才有机会感。", en: "Be on site first; meet clients first; opportunity follows." },
  { cn: "成交不是一锤定音，而是每次跟进的复利。", en: "A deal is compound interest from every follow-up." },
  { cn: "你今天走过的路，会变成团队明天的地图。", en: "The road you walk today becomes tomorrow's team map." },
  { cn: "客户不会因为你完美才合作，而是因为你可靠。", en: "Clients choose reliability, not perfection." },
  { cn: "拜访有温度，数据有方向，结果有回声。", en: "Warm visits, directed data, and results that echo." },
  { cn: "把每个点位当成新起点，而不是任务终点。", en: "Treat every location as a new start, not a finish line." },
  { cn: "能复盘的人，下一次一定走得更准。", en: "Those who review will move with sharper aim next time." },
  { cn: "真正的增长，藏在今天多问的一句话里。", en: "Real growth may hide in one extra question today." },
  { cn: "客户的信任，来自你一次次说到做到。", en: "Trust is built when you repeatedly do what you say." },
  { cn: "每一次出发，都让市场边界更清楚。", en: "Every departure makes the market boundary clearer." },
  { cn: "地推的价值，是把地图上的点变成真实关系。", en: "Field work turns map points into real relationships." },
  { cn: "今天沉下去跑市场，明天才有底气谈增长。", en: "Run the market deeply today; speak of growth confidently tomorrow." },
  { cn: "拜访不是打扰，是带着价值去连接。", en: "A visit is not interruption; it is connection with value." },
  { cn: "越了解客户，越接近成交。", en: "The more you understand the client, the closer the deal." },
  { cn: "保持节奏，保持记录，保持跟进。", en: "Keep the rhythm, keep records, keep following up." },
  { cn: "今天的坚持，会在某个客户点位开花。", en: "Today's persistence will bloom at a customer location." }
];

function quoteOfDay(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date - start;
  const day = Math.floor(diff / 86400000);
  return DAILY_QUOTES[day % DAILY_QUOTES.length];
}

function quoteAt(index) {
  const safeIndex = Math.max(0, Math.min(DAILY_QUOTES.length - 1, Number(index) || 0));
  return DAILY_QUOTES[safeIndex];
}

function randomQuote(excludeIndex = -1) {
  if (DAILY_QUOTES.length <= 1) return { quote: DAILY_QUOTES[0], index: 0 };
  let index = Math.floor(Math.random() * DAILY_QUOTES.length);
  if (index === Number(excludeIndex)) index = (index + 1) % DAILY_QUOTES.length;
  return { quote: DAILY_QUOTES[index], index };
}

function quoteIndex(quote) {
  const index = DAILY_QUOTES.findIndex((item) => item.cn === quote.cn && item.en === quote.en);
  return index >= 0 ? index : 0;
}

module.exports = {
  DAILY_QUOTES,
  quoteAt,
  quoteIndex,
  quoteOfDay,
  randomQuote
};
