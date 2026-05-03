const { pageList, trackApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { dateText, distanceText, valueOrDash } = require("../../../utils/format");
const { updateCurrentLocation } = require("../../../utils/location");
const { navigate } = require("../../../utils/nav");

Page({
  data: {
    loading: true,
    uploading: false,
    recording: false,
    recordText: "开始采样",
    uploadText: "上传当前位置",
    error: "",
    tracks: [],
    latest: {},
    statistics: {},
    cards: [],
    bufferCount: 0,
    sampleIntervalText: "60秒"
  },

  trackTimer: null,
  trackBuffer: [],

  onLoad() {
    this.load();
  },

  onUnload() {
    this.stopRecorder(false);
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const user = getApp().globalData.user || {};
      const userId = user.id || user.userId || "";
      const [data, latest, statistics] = await Promise.all([
        trackApi.list({ pageSize: 30 }).catch((error) => guestFallback(error, [])),
        userId ? trackApi.latest(userId).catch(() => null) : Promise.resolve(null),
        userId ? trackApi.statistics(userId).catch(() => ({})) : Promise.resolve({})
      ]);
      const tracks = pageList(data).map((item) => ({
        ...item,
        id: item.id || item.trackId || item.routeId,
        timeText: dateText(item.createTime || item.startTime),
        distanceText: distanceText(item.distance),
        durationText: item.duration ? `${item.duration}分钟` : "--",
        addressText: item.address || item.locationAddress || item.startAddress || "轨迹详情"
      }));
      this.setData({
        tracks,
        latest: normalizeLatest(latest || {}),
        statistics: statistics || {},
        cards: [
          { label: "总里程", value: distanceText(statistics && (statistics.totalDistance || statistics.distance)) },
          { label: "轨迹数", value: valueOrDash(statistics && (statistics.totalTracks || statistics.count)) },
          { label: "今日里程", value: distanceText(statistics && (statistics.todayDistance || 0)) }
        ],
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  async uploadCurrentPoint() {
    if (!requireLogin("上传轨迹需要登录")) return;
    this.setData({ uploading: true, uploadText: "上传中" });
    try {
      const location = await updateCurrentLocation();
      await trackApi.upload([{
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        altitude: location.altitude,
        speed: location.speed,
        bearing: location.direction,
        trackTime: new Date().toISOString(),
        deviceId: "wechat-miniprogram"
      }]);
      wx.showToast({ title: "轨迹已上传", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "上传失败", icon: "none" });
    } finally {
      this.setData({ uploading: false, uploadText: "上传当前位置" });
    }
  },

  toggleRecorder() {
    if (this.data.recording) {
      this.stopRecorder(true);
      return;
    }
    this.startRecorder();
  },

  async startRecorder() {
    if (!requireLogin("开启轨迹采样需要登录")) return;
    if (this.trackTimer) return;
    this.trackBuffer = [];
    this.setData({ recording: true, recordText: "停止采样", bufferCount: 0 });
    await this.collectTrackPoint();
    this.trackTimer = setInterval(() => {
      this.collectTrackPoint();
    }, 60000);
  },

  async stopRecorder(shouldUpload) {
    if (this.trackTimer) {
      clearInterval(this.trackTimer);
      this.trackTimer = null;
    }
    this.setData({ recording: false, recordText: "开始采样" });
    if (shouldUpload && this.trackBuffer.length) {
      await this.uploadBufferedTracks();
    }
  },

  async collectTrackPoint() {
    try {
      const location = await updateCurrentLocation();
      const point = {
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        altitude: location.altitude,
        speed: location.speed,
        bearing: location.direction,
        trackTime: new Date().toISOString(),
        deviceId: "wechat-miniprogram",
        address: location.address,
        locationAddress: location.address
      };
      this.trackBuffer = this.trackBuffer.concat(point).slice(-120);
      this.setData({ bufferCount: this.trackBuffer.length, latest: normalizeLatest(point) });
    } catch (error) {
      wx.showToast({ title: error.message || "采样失败", icon: "none" });
    }
  },

  async uploadBufferedTracks() {
    if (!requireLogin("上传轨迹需要登录")) return;
    if (!this.trackBuffer.length) {
      wx.showToast({ title: "暂无采样点", icon: "none" });
      return;
    }
    this.setData({ uploading: true, uploadText: "上传中" });
    try {
      await trackApi.upload(this.trackBuffer);
      const count = this.trackBuffer.length;
      this.trackBuffer = [];
      this.setData({ bufferCount: 0 });
      wx.showToast({ title: `已上传${count}个点`, icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "上传失败", icon: "none" });
    } finally {
      this.setData({ uploading: false, uploadText: "上传当前位置" });
    }
  },

  openDetail(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    navigate("trackDetail", { id });
  }
});

function normalizeLatest(latest) {
  return {
    ...latest,
    timeText: dateText(latest.createTime || latest.time || latest.updateTime),
    addressText: latest.address || latest.locationAddress || latest.locationName || "--",
    coordinateText: latest.latitude && latest.longitude ? `${latest.latitude}, ${latest.longitude}` : "--"
  };
}
