const { pageList, routeApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { dateText, distanceText, valueOrDash } = require("../../../utils/format");
const { navigate } = require("../../../utils/nav");
const { ROUTE_STATUS_OPTIONS, ROUTE_TYPE_OPTIONS, routeStatusName, routeTypeName } = require("../../../utils/route");
const { selectTab } = require("../../../utils/tabbar");

Page({
  data: {
    loading: true,
    error: "",
    saving: false,
    routes: [],
    total: 0,
    pageNum: 1,
    pageSize: 20,
    hasMore: true,
    scope: "all",
    routeType: "",
    status: "",
    batchMode: false,
    selectedIds: [],
    allSelected: false,
    headActionText: "规划",
    scopeOptions: [{ label: "全部路线", value: "all" }, { label: "我的路线", value: "mine" }],
    typeOptions: [{ label: "全部方式", value: "" }].concat(ROUTE_TYPE_OPTIONS),
    statusOptions: [{ label: "全部状态", value: "" }].concat(ROUTE_STATUS_OPTIONS),
    scopeText: "全部路线",
    typeText: "全部方式",
    statusText: "全部状态"
  },

  onShow() {
    selectTab.call(this, 3);
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const query = {
        pageNum: this.data.pageNum,
        pageSize: this.data.pageSize,
        routeType: this.data.routeType,
        status: this.data.status
      };
      const data = await (this.data.scope === "mine" ? routeApi.mine(query) : routeApi.list(query)).catch((error) => guestFallback(error, { list: [], total: 0 }));
      const selected = new Set(this.data.selectedIds);
      const routes = pageList(data).map((route) => ({
        ...route,
        routeNameText: route.routeName || route.name || "未命名路线",
        pointText: `${route.originName || "起点"} → ${route.destName || "终点"}`,
        statusText: routeStatusName(route),
        typeText: routeTypeName(route),
        createdText: dateText(route.createTime),
        distanceText: distanceText(route.totalDistance),
        totalTimeText: valueOrDash(route.totalTime),
        waypointCountText: `${route.waypointCount || 0} 个途经点`,
        selectedClass: selected.has(String(route.id)) ? "selected" : "",
        selected: selected.has(String(route.id))
      }));
      const selectedIds = this.data.selectedIds.filter((id) => routes.some((route) => String(route.id) === String(id)));
      const total = Number((data && data.total) || 0);
      this.setData({
        routes,
        total,
        hasMore: total ? this.data.pageNum * this.data.pageSize < total : routes.length === this.data.pageSize,
        selectedIds,
        allSelected: routes.length > 0 && selectedIds.length === routes.length,
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  setScope(event) {
    const item = this.data.scopeOptions[Number(event.detail.value)];
    this.setData({ scope: item.value, scopeText: item.label, pageNum: 1, selectedIds: [] });
    this.load();
  },

  setType(event) {
    const item = this.data.typeOptions[Number(event.detail.value)];
    this.setData({ routeType: item.value, typeText: item.label, pageNum: 1, selectedIds: [] });
    this.load();
  },

  setStatus(event) {
    const item = this.data.statusOptions[Number(event.detail.value)];
    this.setData({ status: item.value, statusText: item.label, pageNum: 1, selectedIds: [] });
    this.load();
  },

  toggleBatch() {
    const nextBatchMode = !this.data.batchMode;
    this.setData({
      batchMode: nextBatchMode,
      headActionText: nextBatchMode ? "取消" : "规划",
      selectedIds: [],
      allSelected: false,
      routes: this.data.routes.map((route) => ({ ...route, selected: false, selectedClass: "" }))
    });
  },

  setSelection(selectedIds) {
    const selected = new Set(selectedIds.map(String));
    this.setData({
      selectedIds: selectedIds.map(String),
      allSelected: this.data.routes.length > 0 && selectedIds.length === this.data.routes.length,
      routes: this.data.routes.map((route) => {
        const selectedNow = selected.has(String(route.id));
        return { ...route, selected: selectedNow, selectedClass: selectedNow ? "selected" : "" };
      })
    });
  },

  toggleItem(event) {
    const id = String(event.currentTarget.dataset.id);
    const selectedIds = this.data.selectedIds.includes(id)
      ? this.data.selectedIds.filter((item) => item !== id)
      : this.data.selectedIds.concat(id);
    this.setSelection(selectedIds);
  },

  toggleAll() {
    const selectedIds = this.data.selectedIds.length === this.data.routes.length ? [] : this.data.routes.map((route) => String(route.id));
    this.setSelection(selectedIds);
  },

  open(event) {
    if (this.data.batchMode) {
      this.toggleItem(event);
      return;
    }
    navigate("routeDetail", { id: event.currentTarget.dataset.id });
  },

  go(event) {
    const route = event.currentTarget.dataset.route;
    if ((route === "routeCreate" || route === "routePlan") && !requireLogin("路线规划需要登录")) return;
    navigate(route, event.currentTarget.dataset);
  },

  onHeadAction() {
    if (this.data.batchMode) {
      this.toggleBatch();
      return;
    }
    if (!requireLogin("路线规划需要登录")) return;
    navigate("routePlan");
  },

  async updateStatus(event) {
    if (!requireLogin("更新路线状态需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const status = Number(event.currentTarget.dataset.status);
    const ids = id ? [id] : this.data.selectedIds;
    if (!ids.length) {
      wx.showToast({ title: "请先选择路线", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      await Promise.all(ids.map((routeId) => routeApi.updateStatus(routeId, status)));
      wx.showToast({ title: "路线状态已更新", icon: "success" });
      this.setSelection([]);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async removeRoutes(event) {
    if (!requireLogin("删除路线需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const ids = id ? [id] : this.data.selectedIds;
    if (!ids.length) {
      wx.showToast({ title: "请先选择路线", icon: "none" });
      return;
    }
    const confirmed = await new Promise((resolve) => {
      wx.showModal({ title: "确认删除", content: `确认删除 ${ids.length} 条路线？`, success: (res) => resolve(res.confirm) });
    });
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await Promise.all(ids.map((routeId) => routeApi.remove(routeId)));
      wx.showToast({ title: "路线已删除", icon: "success" });
      this.setSelection([]);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  prevPage() {
    if (this.data.pageNum <= 1) return;
    this.setData({ pageNum: this.data.pageNum - 1 });
    this.load();
  },

  nextPage() {
    if (!this.data.hasMore) return;
    this.setData({ pageNum: this.data.pageNum + 1 });
    this.load();
  }
});
