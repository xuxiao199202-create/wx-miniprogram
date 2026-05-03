const { attendanceApi, pageList } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { updateCurrentLocation } = require("../../../utils/location");

Page({
  data: {
    loading: true,
    checking: false,
    checkingText: "立即检查",
    saving: false,
    savingText: "保存区域",
    error: "",
    areas: [],
    activeAreas: [],
    mapMarkers: [],
    mapCircles: [],
    mapLatitude: 39.9042,
    mapLongitude: 116.4074,
    status: {},
    location: {},
    showEditor: false,
    editingId: "",
    editorTitle: "新增考勤区",
    form: {
      name: "",
      address: "",
      radius: 500,
      startTime: "09:00",
      endTime: "18:00",
      latitude: "",
      longitude: ""
    }
  },

  onLoad() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const user = getApp().globalData.user || {};
      const userId = user.id || user.userId || "";
      const [data, activeAreas, status] = await Promise.all([
        attendanceApi.areas({ pageSize: 50 }).catch((error) => guestFallback(error, [])),
        attendanceApi.activeAreas().catch(() => []),
        userId ? attendanceApi.status(userId).catch(() => ({})) : Promise.resolve({})
      ]);
      const areas = pageList(data).map((area) => ({
        ...area,
        nameText: area.name || "未命名区域",
        addressText: area.address || area.typeName || "--",
        timeText: `${area.startTime || "--"} - ${area.endTime || "--"}`,
        radiusText: `${area.radius || 0}m`,
        latitudeValue: Number(area.latitude || 0),
        longitudeValue: Number(area.longitude || 0)
      }));
      const activeRows = pageList(activeAreas).map((area) => ({
        ...area,
        nameText: area.name || area.areaName || "未命名区域",
        radiusText: `${area.radius || 0}m`
      }));
      this.setData({
        areas,
        activeAreas: activeRows,
        ...buildMapState(areas),
        status: normalizeStatus(status || {}),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  async checkNow() {
    if (!requireLogin("考勤检查需要登录")) return;
    this.setData({ checking: true, checkingText: "检查中" });
    try {
      const location = await updateCurrentLocation();
      const user = getApp().globalData.user || {};
      const result = await attendanceApi.check({
        userId: user.id || user.userId,
        latitude: location.latitude,
        longitude: location.longitude,
        checkTime: new Date().toISOString()
      });
      wx.showToast({ title: "考勤状态已更新", icon: "success" });
      this.setData({ location, status: normalizeStatus(result || {}) });
    } catch (error) {
      wx.showToast({ title: error.message || "检查失败", icon: "none" });
    } finally {
      this.setData({ checking: false, checkingText: "立即检查" });
    }
  },

  openCreate() {
    if (!requireLogin("创建考勤区域需要登录")) return;
    this.setData({
      showEditor: true,
      editingId: "",
      editorTitle: "新增考勤区",
      form: {
        name: "",
        type: 1,
        address: "",
        radius: 500,
        startTime: "09:00",
        endTime: "18:00",
        latitude: "",
        longitude: ""
      }
    });
  },

  openEdit(event) {
    if (!requireLogin("编辑考勤区域需要登录")) return;
    const area = this.data.areas.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!area) return;
    this.setData({
      showEditor: true,
      editingId: area.id,
      editorTitle: "编辑考勤区",
      form: {
        name: area.name || area.areaName || "",
        type: area.type || 1,
        address: area.address || "",
        radius: area.radius || 500,
        startTime: area.startTime || "09:00",
        endTime: area.endTime || "18:00",
        latitude: area.latitude || "",
        longitude: area.longitude || ""
      }
    });
  },

  closeEditor() {
    this.setData({ showEditor: false, editingId: "" });
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },

  async fillCurrentLocation() {
    try {
      const location = await updateCurrentLocation();
      this.setData({
        "form.latitude": location.latitude,
        "form.longitude": location.longitude,
        "form.address": location.address
      });
    } catch (error) {
      wx.showToast({ title: error.message || "定位失败", icon: "none" });
    }
  },

  async submitArea() {
    if (!requireLogin("保存考勤区域需要登录")) return;
    const form = this.data.form;
    if (!form.name) {
      wx.showToast({ title: "请输入区域名称", icon: "none" });
      return;
    }
    this.setData({ saving: true, savingText: "保存中" });
    try {
      const payload = {
        id: this.data.editingId || undefined,
        ...form,
        type: Number(form.type || 1),
        radius: Number(form.radius || 0),
        latitude: Number(form.latitude || 0),
        longitude: Number(form.longitude || 0)
      };
      if (this.data.editingId) await attendanceApi.update(payload);
      else await attendanceApi.create(payload);
      wx.showToast({ title: this.data.editingId ? "区域已更新" : "区域已创建", icon: "success" });
      this.setData({ showEditor: false, editingId: "" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false, savingText: "保存区域" });
    }
  },

  async remove(event) {
    if (!requireLogin("删除考勤区域需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({ title: "确认删除", content: "确认删除该考勤区域？", success: (res) => resolve(res.confirm) });
    });
    if (!confirmed) return;
    try {
      await attendanceApi.remove(id);
      wx.showToast({ title: "已删除", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    }
  }
});

function normalizeStatus(status) {
  return {
    ...status,
    statusText: status.statusName || status.statusText || (status.inArea ? "已在考勤区" : "未命中考勤区"),
    areaText: status.areaName || status.name || "--",
    timeText: status.checkTime || status.updateTime || "--"
  };
}

function buildMapState(areas) {
  const valid = areas.filter((area) => area.latitudeValue && area.longitudeValue);
  const first = valid[0] || {};
  return {
    mapLatitude: first.latitudeValue || 39.9042,
    mapLongitude: first.longitudeValue || 116.4074,
    mapMarkers: valid.map((area, index) => ({
      id: index + 1,
      latitude: area.latitudeValue,
      longitude: area.longitudeValue,
      width: 22,
      height: 30,
      callout: {
        content: area.nameText,
        color: "#17233f",
        fontSize: 12,
        borderRadius: 8,
        padding: 6,
        bgColor: "#ffffff",
        display: "BYCLICK"
      }
    })),
    mapCircles: valid.map((area) => ({
      latitude: area.latitudeValue,
      longitude: area.longitudeValue,
      radius: Number(area.radius || 500),
      color: "#2474ff55",
      fillColor: "#2474ff22",
      strokeWidth: 2
    }))
  };
}
