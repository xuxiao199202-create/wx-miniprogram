const { trackApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { dateText, distanceText, valueOrDash } = require("../../../utils/format");
const { navigate } = require("../../../utils/nav");

Page({
  data: {
    id: "",
    loading: true,
    error: "",
    detail: {},
    points: [],
    cards: [],
    mapLatitude: 39.9042,
    mapLongitude: 116.4074,
    markers: [],
    polyline: [],
    canShowMap: false
  },

  onLoad(options) {
    this.setData({ id: options.id || "" });
    this.load();
  },

  async load() {
    if (!this.data.id) {
      this.setData({ error: "缺少轨迹ID", loading: false });
      return;
    }
    this.setData({ loading: true, error: "" });
    try {
      const data = await trackApi.detail(this.data.id).catch((error) => guestFallback(error, {}));
      const detail = normalizeDetail(data || {});
      const points = normalizePoints(data);
      const mapState = buildMapState(points);
      this.setData({
        detail,
        points,
        cards: [
          { label: "总里程", value: detail.distanceText },
          { label: "轨迹点", value: detail.pointCountText },
          { label: "时长", value: detail.durationText }
        ],
        ...mapState,
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  async removeTrack() {
    if (!requireLogin("删除轨迹需要登录")) return;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: "删除轨迹",
        content: "确认删除这条轨迹记录？",
        success: (res) => resolve(res.confirm)
      });
    });
    if (!confirmed) return;
    try {
      await trackApi.remove(this.data.id);
      wx.showToast({ title: "轨迹已删除", icon: "success" });
      navigate("track");
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    }
  }
});

function normalizeDetail(data = {}) {
  const points = normalizePoints(data);
  return {
    ...data,
    titleText: data.name || data.trackName || "轨迹详情",
    startTimeText: dateText(data.startTime || data.createTime),
    endTimeText: dateText(data.endTime || data.updateTime),
    distanceText: distanceText(data.distance || data.totalDistance),
    durationText: data.duration ? `${data.duration}分钟` : valueOrDash(data.durationText),
    pointCountText: points.length || valueOrDash(data.pointCount),
    addressText: data.address || data.locationAddress || data.startAddress || "--"
  };
}

function normalizePoints(data = {}) {
  const rows = Array.isArray(data.points) ? data.points :
    Array.isArray(data.tracks) ? data.tracks :
      Array.isArray(data.locations) ? data.locations : [];
  return rows.map((point, index) => ({
    ...point,
    id: point.id || `point-${index}`,
    indexText: index + 1,
    latitude: Number(point.latitude || point.lat || 0),
    longitude: Number(point.longitude || point.lng || 0),
    timeText: dateText(point.createTime || point.time || point.timestamp),
    addressText: point.address || point.locationAddress || point.locationName || "--",
    coordinateText: point.latitude && point.longitude ? `${point.latitude}, ${point.longitude}` : "--"
  }));
}

function buildMapState(points) {
  const valid = points.filter((point) => point.latitude && point.longitude);
  const first = valid[0] || {};
  return {
    canShowMap: Boolean(valid.length),
    mapLatitude: first.latitude || 39.9042,
    mapLongitude: first.longitude || 116.4074,
    markers: valid.map((point, index) => ({
      id: index + 1,
      latitude: point.latitude,
      longitude: point.longitude,
      width: index === 0 ? 26 : 18,
      height: index === 0 ? 34 : 24,
      callout: {
        content: index === 0 ? "起点" : index === valid.length - 1 ? "终点" : String(index + 1),
        color: "#17233f",
        fontSize: 12,
        borderRadius: 8,
        padding: 6,
        bgColor: "#ffffff",
        display: "BYCLICK"
      }
    })),
    polyline: valid.length > 1 ? [{
      points: valid.map((point) => ({ latitude: point.latitude, longitude: point.longitude })),
      color: "#2474ff",
      width: 5,
      dottedLine: false,
      arrowLine: true
    }] : []
  };
}
