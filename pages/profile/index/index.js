const { authApi, checkinApi, reportApi, userApi } = require("../../../utils/api");
const { guestFallback, isLoggedIn } = require("../../../utils/auth-guard");
const { clearSession } = require("../../../utils/http");
const { percent, valueOrDash } = require("../../../utils/format");
const { navigate } = require("../../../utils/nav");
const { selectTab } = require("../../../utils/tabbar");

Page({
  data: {
    loading: true,
    error: "",
    user: {},
    overview: {},
    checkin: {},
    isGuest: true,
    logoutText: "登录账号",
    stats: [],
    commonMenus: [
      { label: "我的任务", route: "tasks", icon: "/assets/icons/task-white.svg", color: "indigo" },
      { label: "打卡记录", route: "checkinRecords", icon: "/assets/icons/checkin-white.svg", color: "green" },
      { label: "轨迹记录", route: "track", icon: "/assets/icons/track-white.svg", color: "blue" },
      { label: "考勤区域", route: "attendance", icon: "/assets/icons/attendance-white.svg", color: "orange" }
    ],
    manageMenus: [
      { label: "团队管理", route: "teams", icon: "/assets/icons/team.svg" },
      { label: "合作学校", route: "schools", icon: "/assets/icons/school.svg" },
      { label: "数据统计", route: "reports", icon: "/assets/icons/report.svg" },
      { label: "系统设置", route: "settings", icon: "/assets/icons/settings.svg" }
    ],
    toolMenus: [
      { label: "我的路线", route: "routes", icon: "/assets/icons/route.svg" },
      { label: "路线规划", route: "routePlan", icon: "/assets/icons/plan.svg" },
      { label: "标记列表", route: "markerList", icon: "/assets/icons/marker.svg" },
      { label: "帮助中心", route: "help", icon: "/assets/icons/help.svg" }
    ],
    featureMenus: [
      { label: "标签管理", route: "tagManager", icon: "/assets/icons/marker.svg" },
      { label: "分组管理", route: "groupManager", icon: "/assets/icons/team.svg" },
      { label: "附近工作台", route: "nearbyWorkbench", icon: "/assets/icons/plan.svg" },
      { label: "任务分配", route: "taskAssign", icon: "/assets/icons/task.svg" }
    ]
  },

  onShow() {
    selectTab.call(this, 4);
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const optional = (promise, fallback) => promise.catch((error) => guestFallback(error, fallback));
      const [user, overview, checkin] = await Promise.all([
        optional(userApi.info(), {}),
        optional(reportApi.overview(), {}),
        optional(checkinApi.today(), {})
      ]);
      getApp().globalData.user = user || getApp().globalData.user;
      const loggedIn = isLoggedIn();
      this.setData({
        isGuest: !loggedIn,
        logoutText: loggedIn ? "退出登录" : "登录账号",
        user: {
          ...(user || {}),
          avatarText: ((user && (user.realName || user.username)) || "访").slice(0, 1),
          displayName: (user && (user.realName || user.username)) || "游客浏览",
          contactText: loggedIn ? ((user && (user.phone || user.email)) || "未填写联系方式") : "登录后可编辑、添加、生成内容",
          roleText: loggedIn ? (user && user.roles && user.roles[0] || "成员") : "未登录"
        },
        overview: overview || {},
        checkin: checkin || {},
        stats: [
          { label: "客户标记", value: valueOrDash(overview && overview.totalMarkers) },
          { label: "完成任务", value: valueOrDash(overview && overview.completedTasks) },
          { label: "完成率", value: percent(overview && overview.taskCompletionRate) }
        ],
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  go(event) {
    navigate(event.currentTarget.dataset.route);
  },

  async logout() {
    if (!isLoggedIn()) {
      wx.navigateTo({ url: "/pages/login/index" });
      return;
    }
    try {
      await authApi.logout();
    } catch (error) {
      // 退出失败也清理本地态。
    } finally {
      clearSession();
      getApp().clearSession();
      wx.reLaunch({ url: "/pages/login/index" });
    }
  }
});
