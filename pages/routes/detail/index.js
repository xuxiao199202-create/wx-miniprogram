const { mapApi, routeApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { dateText, distanceText, valueOrDash } = require("../../../utils/format");
const { navigate } = require("../../../utils/nav");
const {
  buildDirectionParams,
  directionMetrics,
  directionPathData,
  directionToMapPolyline,
  fetchRouteDirection,
  hasRealRoutePolyline,
  mapMarkers,
  normalizeRoutePoints,
  openAmapRoute,
  routePolyline,
  routeStatusName,
  routeTypeName
} = require("../../../utils/route");

Page({
  data: {
    id: "",
    loading: true,
    error: "",
    saving: false,
    route: {},
    points: [],
    markers: [],
    polyline: [],
    routeHint: "",
    routing: false,
    metrics: [],
    centerLatitude: 31.2304,
    centerLongitude: 121.4737
  },

  onLoad(options) {
    this.setData({ id: options.id || "" });
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const route = await routeApi.detail(this.data.id).catch((error) => guestFallback(error, {}));
      const points = normalizeRoutePoints(route);
      const savedPathData = route.polyline || route.pathData || "";
      const savedRouteData = savedPathData ? { polyline: savedPathData } : null;
      const hasSavedRealRoute = savedRouteData && hasRealRoutePolyline(savedRouteData);
      this.setData({
        route: {
          ...route,
          routeNameText: route.routeName || route.name || "未命名路线",
          typeText: routeTypeName(route),
          statusText: routeStatusName(route),
          createdText: dateText(route.createTime)
        },
        points,
        markers: mapMarkers(points),
        polyline: hasSavedRealRoute ? directionToMapPolyline(savedRouteData, points) : routePolyline(points),
        routeHint: hasSavedRealRoute ? "已生成真实道路路线和优化顺序" : "已使用后端优化顺序，未返回道路轨迹",
        centerLatitude: points[0] && points[0].latitude || 31.2304,
        centerLongitude: points[0] && points[0].longitude || 121.4737,
        metrics: [
          { key: "路线方式", value: routeTypeName(route) },
          { key: "状态", value: routeStatusName(route) },
          { key: "总距离", value: distanceText(route.totalDistance) },
          { key: "预计时间", value: `${valueOrDash(route.totalTime)}分钟` },
          { key: "红绿灯", value: valueOrDash(route.trafficLights) },
          { key: "创建时间", value: dateText(route.createTime) }
        ],
        loading: false
      });
      if (!hasSavedRealRoute && points.length > 1) this.fetchDirection(points, route.routeType);
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  async fetchDirection(points, routeType) {
    const params = buildDirectionParams(points, routeType);
    if (!params) return;
    this.setData({ routing: true, routeHint: "正在向后端获取道路规划轨迹..." });
    try {
      const direction = await fetchRouteDirection(points, routeType, (directionParams, type) => mapApi.direction(directionParams, type));
      if (!hasRealRoutePolyline(direction)) {
        this.setData({ routeHint: "后端未返回道路轨迹，已显示拓店顺序预览" });
        return;
      }
      const metrics = directionMetrics(direction);
      const pathData = directionPathData(direction);
      const route = {
        ...this.data.route,
        polyline: pathData || this.data.route.polyline || "",
        totalDistance: metrics.totalDistance || this.data.route.totalDistance,
        totalTime: metrics.totalTime || this.data.route.totalTime
      };
      this.setData({
        route,
        polyline: directionToMapPolyline(direction, points),
        routeHint: "已从后端获取真实道路路线",
        metrics: [
          { key: "路线方式", value: routeTypeName(route) },
          { key: "状态", value: routeStatusName(route) },
          { key: "总距离", value: distanceText(route.totalDistance) },
          { key: "预计时间", value: `${valueOrDash(route.totalTime)}分钟` },
          { key: "红绿灯", value: valueOrDash(route.trafficLights) },
          { key: "创建时间", value: dateText(route.createTime) }
        ]
      });
    } catch (error) {
      this.setData({ routeHint: "后端道路规划失败，已显示拓店顺序预览" });
    } finally {
      this.setData({ routing: false });
    }
  },

  edit() {
    if (!requireLogin("修改路线需要登录")) return;
    navigate("routePlan", { id: this.data.id });
  },

  navigation() {
    if (!openAmapRoute(this.data.points, this.data.route.routeType)) {
      wx.showToast({ title: "路线至少需要起点和终点", icon: "none" });
    }
  },

  async updateStatus(event) {
    if (!requireLogin("更新路线状态需要登录")) return;
    const status = Number(event.currentTarget.dataset.status);
    this.setData({ saving: true });
    try {
      await routeApi.updateStatus(this.data.id, status);
      wx.showToast({ title: "路线状态已更新", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async remove() {
    if (!requireLogin("删除路线需要登录")) return;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({ title: "确认删除", content: "确认删除该路线？", success: (res) => resolve(res.confirm) });
    });
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await routeApi.remove(this.data.id);
      wx.showToast({ title: "路线已删除", icon: "success" });
      navigate("routes");
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  }
});
