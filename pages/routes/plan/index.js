const { mapApi, markerApi, pageList, routeApi } = require("../../../utils/api");
const { isLoggedIn, requireLogin } = require("../../../utils/auth-guard");
const { distanceText, valueOrDash } = require("../../../utils/format");
const { updateCurrentLocation } = require("../../../utils/location");
const { navigate } = require("../../../utils/nav");
const {
  ROUTE_TYPE_OPTIONS,
  applyOptimizeResult,
  buildDirectionParams,
  buildOptimizePayload,
  directionMetrics,
  directionPathData,
  directionToMapPolyline,
  fetchRouteDirection,
  hasRealRoutePolyline,
  mapMarkers,
  normalizePlanPoints,
  normalizeRoutePoints,
  openAmapRoute,
  optimizePathData,
  routePolyline,
  routeSavePayload
} = require("../../../utils/route");

Page({
  data: {
    id: "",
    loading: false,
    saving: false,
    optimizing: false,
    routeName: "今日拓店路线",
    routeType: 1,
    routeTypeText: "驾车",
    routeTypes: ROUTE_TYPE_OPTIONS,
    points: [],
    markers: [],
    markerText: "从标记添加",
    currentPoint: {
      name: "",
      address: "",
      latitude: 31.2304,
      longitude: 121.4737
    },
    mapMarkerList: [],
    polyline: [],
    pathData: "",
    routing: false,
    routeStatusText: "添加两个以上地点后生成后端优化顺序",
    routeHint: "添加两个以上地点后生成后端优化顺序",
    totalDistance: "",
    totalTime: "",
    distanceText: "--",
    totalTimeText: "--",
    pointCount: 0,
    optimizeText: "生成拓店顺序",
    saveText: "保存路线"
  },

  onLoad(options) {
    const loc = getApp().globalData.location;
    const points = this.pointsFromOptions(options);
    if (options.latitude && options.longitude) {
      points.push({
        id: `marker-${options.markerId || Date.now()}`,
        markerId: options.markerId || "",
        name: decodeOption(options.name) || "拓店点",
        address: decodeOption(options.address),
        latitude: Number(options.latitude),
        longitude: Number(options.longitude),
        order: 2
      });
    }
    if (points.length) points.forEach((point, index) => point.order = index + 1);
    this.setData({
      id: options.id || "",
      currentPoint: {
        name: "",
        address: "",
        latitude: points[0] && points[0].latitude || loc.latitude,
        longitude: points[0] && points[0].longitude || loc.longitude
      },
      points
    });
    this.refreshRouteSync();
    this.init();
  },

  pointsFromOptions(options = {}) {
    if (options.seed === "selectedMarkers") {
      const seed = wx.getStorageSync("route_plan_seed_points") || [];
      wx.removeStorageSync("route_plan_seed_points");
      return normalizePlanPoints(seed).map((point, index) => ({
        ...point,
        id: point.id || `marker-${point.markerId || index}`,
        order: index + 1
      }));
    }
    if (!options.points) return [];
    try {
      const decoded = JSON.parse(decodeURIComponent(options.points));
      return normalizePlanPoints(decoded).map((point, index) => ({
        ...point,
        id: point.id || `marker-${point.markerId || index}`,
        order: index + 1
      }));
    } catch (error) {
      return [];
    }
  },

  async init() {
    this.setData({ loading: true });
    try {
      const markers = await markerApi.list({ pageSize: 200 }).then(pageList).catch(() => []);
      this.setData({ markers });
      if (this.data.id) await this.loadExisting();
      else if (!this.data.points.length) await this.locate(true);
    } catch (error) {
      wx.showToast({ title: error.message || "初始化失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadExisting() {
    const route = await routeApi.detail(this.data.id);
    this.setData({
      routeName: route.routeName || route.name || this.data.routeName,
      routeType: Number(route.routeType || 1),
      routeTypeText: (ROUTE_TYPE_OPTIONS.find((item) => Number(item.value) === Number(route.routeType)) || ROUTE_TYPE_OPTIONS[0]).label,
      points: normalizeRoutePoints(route),
      totalDistance: route.totalDistance || "",
      totalTime: route.totalTime || "",
      pathData: route.polyline || route.pathData || ""
    });
    await this.refreshRoute();
  },

  async locate(silent = false) {
    try {
      const location = await updateCurrentLocation();
      this.setData({
        "currentPoint.latitude": location.latitude,
        "currentPoint.longitude": location.longitude,
        "currentPoint.address": location.address
      });
      if (!this.data.currentPoint.name) this.setData({ "currentPoint.name": "当前位置" });
      if (!silent) wx.showToast({ title: "定位已更新", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "定位失败", icon: "none" });
    }
  },

  setRouteName(event) {
    this.setData({ routeName: event.detail.value });
  },

  setPointField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`currentPoint.${field}`]: event.detail.value });
  },

  setRouteType(event) {
    const item = this.data.routeTypes[Number(event.detail.value)] || ROUTE_TYPE_OPTIONS[0];
    this.setData({ routeType: item.value, routeTypeText: item.label, pathData: "" });
    this.refreshRoute();
  },

  setMarker(event) {
    const marker = this.data.markers[Number(event.detail.value)];
    if (!marker) return;
    this.setData({
      markerText: marker.name || "已选标记",
      currentPoint: {
        name: marker.name || "",
        address: marker.address || "",
        latitude: Number(marker.latitude),
        longitude: Number(marker.longitude),
        markerId: marker.id
      }
    });
  },

  onMapTap(event) {
    const { latitude, longitude } = event.detail;
    if (!latitude || !longitude) return;
    this.setData({ "currentPoint.latitude": latitude, "currentPoint.longitude": longitude });
  },

  addPoint() {
    if (!requireLogin("添加路线地点需要登录")) return;
    const point = this.data.currentPoint;
    if (!point.name) {
      wx.showToast({ title: "请输入地点名称", icon: "none" });
      return;
    }
    const points = this.data.points.concat({
      id: `point-${Date.now()}`,
      markerId: point.markerId || "",
      name: point.name,
      address: point.address,
      latitude: Number(point.latitude),
      longitude: Number(point.longitude),
      order: this.data.points.length + 1
    });
    this.setData({
      points,
      currentPoint: { name: "", address: "", latitude: point.latitude, longitude: point.longitude },
      pathData: ""
    });
    this.refreshRoute();
  },

  removePoint(event) {
    if (!requireLogin("删除路线地点需要登录")) return;
    const index = Number(event.currentTarget.dataset.index);
    const points = this.data.points.slice();
    points.splice(index, 1);
    this.setData({ points: this.reorder(points), pathData: "" });
    this.refreshRoute();
  },

  movePoint(event) {
    if (!requireLogin("调整路线顺序需要登录")) return;
    const index = Number(event.currentTarget.dataset.index);
    const offset = Number(event.currentTarget.dataset.offset);
    const next = index + offset;
    if (next < 0 || next >= this.data.points.length) return;
    const points = this.data.points.slice();
    const item = points.splice(index, 1)[0];
    points.splice(next, 0, item);
    this.setData({ points: this.reorder(points), pathData: "" });
    this.refreshRoute();
  },

  reorder(points) {
    return points.map((point, index) => decoratePoint({ ...point, order: index + 1 }, index, points.length));
  },

  async optimize() {
    if (!requireLogin("生成拓店顺序需要登录")) return;
    const points = normalizePlanPoints(this.data.points);
    if (points.length < 2) {
      wx.showToast({ title: "至少需要起点和一个拓店点", icon: "none" });
      return;
    }
    this.setData({ optimizing: true });
    this.syncActionTexts();
    try {
      const data = await routeApi.optimize(buildOptimizePayload(points));
      const optimizedPoints = applyOptimizeResult(points, data);
      const direction = await this.fetchDirectionData(optimizedPoints);
      const pathData = directionPathData(direction) || optimizePathData(data);
      const metrics = directionMetrics(direction);
      const optimizeMetrics = directionMetrics(data);
      this.setData({
        points: optimizedPoints,
        totalDistance: metrics.totalDistance || optimizeMetrics.totalDistance || data && data.totalDistance || this.data.totalDistance,
        totalTime: metrics.totalTime || optimizeMetrics.totalTime || data && (data.estimatedTime || data.totalTime) || this.data.totalTime,
        pathData
      });
      this.refreshRouteSync();
      wx.showToast({ title: "拓店顺序已生成", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "生成失败", icon: "none" });
    } finally {
      this.setData({ optimizing: false });
      this.syncActionTexts();
    }
  },

  async save() {
    if (!requireLogin("保存路线需要登录")) return;
    let points = normalizePlanPoints(this.data.points);
    if (points.length < 2) {
      wx.showToast({ title: "至少添加起点和终点", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    this.syncActionTexts();
    try {
      const data = await routeApi.optimize(buildOptimizePayload(points));
      points = applyOptimizeResult(points, data);
      const direction = await this.fetchDirectionData(points);
      const pathData = directionPathData(direction) || optimizePathData(data);
      const metrics = directionMetrics(direction);
      const optimizeMetrics = directionMetrics(data);
      this.setData({
        points,
        pathData,
        totalDistance: metrics.totalDistance || optimizeMetrics.totalDistance || data && data.totalDistance || this.data.totalDistance,
        totalTime: metrics.totalTime || optimizeMetrics.totalTime || data && (data.estimatedTime || data.totalTime) || this.data.totalTime
      });
      const payload = routeSavePayload(this.data.routeName, this.data.routeType, points, {
        id: this.data.id ? Number(this.data.id) : undefined,
        pathData,
        totalDistance: Number(metrics.totalDistance || optimizeMetrics.totalDistance || data && data.totalDistance || this.data.totalDistance || 0),
        totalTime: Number(metrics.totalTime || optimizeMetrics.totalTime || data && (data.estimatedTime || data.totalTime) || this.data.totalTime || 0)
      });
      const saved = await routeApi.save(payload);
      const id = saved && saved.id || saved || this.data.id;
      wx.showToast({ title: "路线已保存", icon: "success" });
      navigate(id ? "routeDetail" : "routes", id ? { id } : {});
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
      this.syncActionTexts();
    }
  },

  navigation() {
    if (!openAmapRoute(this.data.points, this.data.routeType)) {
      wx.showToast({ title: "至少添加起点和终点", icon: "none" });
    }
  },

  refreshRouteSync() {
    const points = normalizePlanPoints(this.data.points);
    const savedRouteData = this.data.pathData ? { polyline: this.data.pathData } : null;
    const hasSavedRealRoute = savedRouteData && hasRealRoutePolyline(savedRouteData);
    this.setData({
      points: points.map((point, index) => decoratePoint(point, index, points.length)),
      mapMarkerList: mapMarkers(points),
      polyline: hasSavedRealRoute ? directionToMapPolyline(savedRouteData, points) : routePolyline(points),
      pointCount: points.length,
      distanceText: distanceText(this.data.totalDistance),
      totalTimeText: valueOrDash(this.data.totalTime),
      routeHint: points.length < 2 ? "添加两个以上地点后生成后端优化顺序" : hasSavedRealRoute ? "已生成真实道路路线和优化顺序" : "当前为顺序预览，生成后使用后端优化顺序",
      routeStatusText: this.data.routing ? "路线计算中..." : points.length < 2 ? "添加两个以上地点后生成后端优化顺序" : hasSavedRealRoute ? "已生成真实道路路线和优化顺序" : "当前为顺序预览，生成后使用后端优化顺序"
    });
  },

  async refreshRoute() {
    this.refreshRouteSync();
    const points = normalizePlanPoints(this.data.points);
    if (points.length < 2) return;
    if (this.data.pathData && hasRealRoutePolyline({ polyline: this.data.pathData })) {
      this.setData({ routeHint: "已生成真实道路路线和优化顺序" });
      return;
    }
    await this.fetchOptimizedRoute(points);
  },

  async fetchOptimizedRoute(points) {
    if (!isLoggedIn()) {
      this.setData({
        polyline: routePolyline(points),
        routeHint: "当前为顺序预览，登录后可生成后端优化顺序",
        routeStatusText: "当前为顺序预览，登录后可生成后端优化顺序"
      });
      return;
    }
    const payload = buildOptimizePayload(points);
    if (!payload) return;
    this.setData({ routing: true, routeHint: "正在生成后端优化顺序", routeStatusText: "路线计算中..." });
    try {
      const data = await routeApi.optimize(payload);
      const optimizedPoints = applyOptimizeResult(points, data);
      const direction = await this.fetchDirectionData(optimizedPoints);
      const pathData = directionPathData(direction) || optimizePathData(data);
      const metrics = directionMetrics(direction);
      const optimizeMetrics = directionMetrics(data);
      const hasRealRoute = hasRealRoutePolyline(direction) || hasRealRoutePolyline(data);
      this.setData({
        points: optimizedPoints.map((point, index) => decoratePoint(point, index, optimizedPoints.length)),
        mapMarkerList: mapMarkers(optimizedPoints),
        pathData,
        polyline: directionToMapPolyline(direction || data, optimizedPoints),
        totalDistance: metrics.totalDistance || optimizeMetrics.totalDistance || this.data.totalDistance,
        totalTime: metrics.totalTime || optimizeMetrics.totalTime || this.data.totalTime,
        distanceText: distanceText(metrics.totalDistance || optimizeMetrics.totalDistance || this.data.totalDistance),
        totalTimeText: valueOrDash(metrics.totalTime || optimizeMetrics.totalTime || this.data.totalTime),
        routeHint: hasRealRoute ? "已生成真实道路路线和优化顺序" : "已使用后端优化顺序，未返回道路轨迹",
        routeStatusText: hasRealRoute ? "已生成真实道路路线和优化顺序" : "已使用后端优化顺序，未返回道路轨迹"
      });
    } catch (error) {
      this.setData({
        polyline: routePolyline(points),
        routeHint: "后端优化失败，已使用当前顺序预览",
        routeStatusText: "后端优化失败，已使用当前顺序预览"
      });
    } finally {
      this.setData({ routing: false });
    }
  },

  async fetchDirectionData(points) {
    const params = buildDirectionParams(points, this.data.routeType);
    if (!params) return null;
    try {
      return await fetchRouteDirection(points, this.data.routeType, (directionParams, routeType) => mapApi.direction(directionParams, routeType));
    } catch (error) {
      return null;
    }
  }
,

  syncActionTexts() {
    this.setData({
      optimizeText: this.data.optimizing ? "生成中" : "生成拓店顺序",
      saveText: this.data.saving ? "保存中" : "保存路线"
    });
  }
});

function decodeOption(value) {
  if (value === undefined || value === null) return "";
  try {
    return decodeURIComponent(String(value));
  } catch (error) {
    return String(value);
  }
}

function decoratePoint(point, index, total) {
  const address = point.address || `${point.longitude}, ${point.latitude}`;
  return {
    ...point,
    orderText: String(index + 1),
    addressText: address,
    isFirst: index === 0,
    isLast: index === total - 1
  };
}
