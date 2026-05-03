const { checkinApi, markerApi, pageList, reportApi, routeApi, taskApi, userApi } = require("../../utils/api");
const { guestFallback } = require("../../utils/auth-guard");
const { quoteIndex, quoteOfDay, randomQuote } = require("../../utils/daily-quotes");
const { chineseDateTime, valueOrDash } = require("../../utils/format");
const { navigate } = require("../../utils/nav");
const { selectTab } = require("../../utils/tabbar");

const TODAY_QUOTE = quoteOfDay();

Page({
  data: {
    loading: true,
    error: "",
    overview: {},
    user: {},
    checkin: {},
    markers: [],
    tasks: [],
    routeTotal: 0,
    dateTime: chineseDateTime(),
    helloText: "早上好，伙伴 ●",
    dailyQuote: TODAY_QUOTE,
    dailyQuoteIndex: quoteIndex(TODAY_QUOTE),
    stats: []
  },

  onShow() {
    selectTab.call(this, 0);
    this.load();
    this.updateClock();
  },

  onUnload() {
    if (this.clockTimer) clearInterval(this.clockTimer);
  },

  updateClock() {
    if (this.clockTimer) clearInterval(this.clockTimer);
    this.setData({ dateTime: chineseDateTime() });
    this.clockTimer = setInterval(() => this.setData({ dateTime: chineseDateTime() }), 30000);
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const optional = (promise, fallback) => promise.catch((error) => guestFallback(error, fallback));
      const [overview, user, checkin, markers, tasks, routes, schools] = await Promise.all([
        optional(reportApi.overview(), {}),
        optional(userApi.info(), getApp().globalData.user || {}),
        optional(checkinApi.today(), {}),
        optional(markerApi.list({ pageSize: 3 }), []),
        optional(taskApi.list({ pageSize: 3, viewMode: "my" }), []),
        optional(routeApi.list({ pageNum: 1, pageSize: 1 }), { total: 0 }),
        markerApi.list({ pageNum: 1, pageSize: 1, keyword: "学校" }).catch(() => ({ total: 0 }))
      ]);
      getApp().globalData.user = user || getApp().globalData.user;
      const routeTotal = Number((routes && routes.total) || pageList(routes).length || 0);
      const schoolTotal = Number((schools && schools.total) || pageList(schools).length || 0);
      const stats = [
        { label: "标记", value: valueOrDash(overview && overview.totalMarkers), icon: "/assets/icons/marker-red.svg", route: "markerList", tone: "tone-red" },
        { label: "路线", value: valueOrDash(routeTotal), icon: "/assets/icons/route-violet.svg", route: "routes", tone: "tone-violet" },
        { label: "任务", value: valueOrDash(overview && overview.totalTasks), icon: "/assets/icons/task-green.svg", route: "tasks", tone: "tone-green" },
        { label: "学校", value: "1.5w+", icon: "/assets/icons/school.svg", route: "schools", tone: "tone-orange" }
      ];
      this.setData({
        overview: overview || {},
        user: user || {},
        helloText: `早上好，${user && (user.realName || user.username) || "伙伴"} ●`,
        checkin: {
          ...(checkin || {}),
          signinText: valueOrDash(checkin && checkin.signinCount),
          visitText: valueOrDash(checkin && checkin.visitCount),
          actionText: checkin && checkin.hasSignin ? "拜访" : "签到"
        },
        markers: pageList(markers).map((item) => ({
          ...item,
          addressText: item.address || item.typeName || "未填写地址",
          visitText: valueOrDash(item.visitCount)
        })),
        tasks: pageList(tasks).map((item) => ({ ...item, statusText: item.statusName || "待处理" })),
        routeTotal,
        stats,
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  go(event) {
    navigate(event.currentTarget.dataset.route, event.currentTarget.dataset);
  },

  refreshQuote() {
    const next = randomQuote(this.data.dailyQuoteIndex);
    this.setData({
      dailyQuote: next.quote,
      dailyQuoteIndex: next.index
    });
  },

  openQuote() {
    navigate("dailyQuote", { index: this.data.dailyQuoteIndex });
  },

  openMarker(event) {
    navigate("markerDetail", { id: event.currentTarget.dataset.id });
  },

  openTask(event) {
    navigate("taskDetail", { id: event.currentTarget.dataset.id });
  },

  quickCheck() {
    navigate("checkin", { mode: this.data.checkin.hasSignin ? "visit" : "signin" });
  }
});
