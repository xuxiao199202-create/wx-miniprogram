const { markerApi, pageList, taskApi, userApi } = require("../../../utils/api");
const { requireLogin } = require("../../../utils/auth-guard");
const { navigate } = require("../../../utils/nav");
const { mapMarkers } = require("../../../utils/route");
const {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  TASK_TYPE_OPTIONS,
  cleanTaskPayload,
  emptyTaskForm,
  parseAssignUserIds,
  taskId
} = require("../../../utils/task");

Page({
  data: {
    id: "",
    isEdit: false,
    loading: true,
    saving: false,
    error: "",
    users: [],
    markers: [],
    mapMarkerList: [],
    form: emptyTaskForm(),
    typeOptions: TASK_TYPE_OPTIONS,
    priorityOptions: TASK_PRIORITY_OPTIONS,
    statusOptions: TASK_STATUS_OPTIONS,
    typeText: "拜访",
    priorityText: "中",
    statusText: "待分配",
    markerText: "不关联客户",
    assigneeText: "未选择"
  },

  onLoad(options) {
    const id = taskId(options);
    const loc = getApp().globalData.location;
    const seed = emptyTaskForm({
      markerId: options.markerId || "",
      latitude: options.latitude || loc.latitude,
      longitude: options.longitude || loc.longitude,
      locationAddress: decodeOption(options.address) || loc.address,
      locationName: decodeOption(options.name)
    });
    this.setData({
      id,
      isEdit: Boolean(id),
      form: seed
    });
    this.refreshMap();
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const [users, markers] = await Promise.all([
        userApi.list({ pageSize: 100 }).catch(() => []),
        markerApi.list({ pageSize: 100 }).catch(() => [])
      ]);
      const next = {
        users: pageList(users).map((user) => ({ ...user, displayName: user.realName || user.nickname || user.username || user.name || String(user.id) })),
        markers: pageList(markers)
      };
      if (this.data.isEdit) {
        const detail = await taskApi.detail(this.data.id);
        next.form = emptyTaskForm({ ...detail, id: taskId(detail) || this.data.id });
      }
      this.setData({ ...next, loading: false });
      this.syncDisplayText();
      this.syncMarker(false);
      this.refreshMap();
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },

  setType(event) {
    const item = this.data.typeOptions[Number(event.detail.value)];
    this.setData({ "form.type": item.value, typeText: item.label });
  },

  setPriority(event) {
    const item = this.data.priorityOptions[Number(event.detail.value)];
    this.setData({ "form.priority": item.value, priorityText: item.label });
  },

  setStatus(event) {
    const item = this.data.statusOptions[Number(event.detail.value)];
    this.setData({ "form.status": item.value, statusText: item.label });
  },

  setMarker(event) {
    const marker = this.data.markers[Number(event.detail.value)];
    if (!marker) return;
    this.setData({ "form.markerId": marker.id });
    this.syncMarker(true);
  },

  syncMarker(showToast = true) {
    const marker = this.data.markers.find((item) => String(item.id) === String(this.data.form.markerId));
    if (!marker) return;
    this.setData({
      markerText: marker.name || "关联客户",
      "form.locationName": marker.name || this.data.form.locationName,
      "form.locationAddress": marker.address || this.data.form.locationAddress,
      "form.latitude": marker.latitude || this.data.form.latitude,
      "form.longitude": marker.longitude || this.data.form.longitude
    });
    this.refreshMap();
    if (showToast) wx.showToast({ title: "已同步客户位置", icon: "success" });
  },

  onMapTap(event) {
    const { latitude, longitude } = event.detail;
    if (!latitude || !longitude) return;
    this.setData({ "form.latitude": latitude, "form.longitude": longitude });
    this.refreshMap();
  },

  toggleUser(event) {
    const id = String(event.currentTarget.dataset.id);
    const ids = parseAssignUserIds(this.data.form.assignUserIds).map(String);
    const nextIds = ids.includes(id) ? ids.filter((item) => item !== id) : ids.concat(id);
    this.setData({ "form.assignUserIds": nextIds.join(",") });
    this.syncDisplayText();
  },

  syncDisplayText() {
    const form = this.data.form;
    const type = this.data.typeOptions.find((item) => item.value === form.type);
    const priority = this.data.priorityOptions.find((item) => Number(item.value) === Number(form.priority));
    const status = this.data.statusOptions.find((item) => Number(item.value) === Number(form.status));
    const ids = parseAssignUserIds(form.assignUserIds).map(String);
    const assigneeText = this.data.users
      .filter((user) => ids.includes(String(user.id || user.userId)))
      .map((user) => user.displayName)
      .join("、");
    const selected = new Set(ids);
    this.setData({
      typeText: type && type.label || this.data.typeText,
      priorityText: priority && priority.label || this.data.priorityText,
      statusText: status && status.label || this.data.statusText,
      assigneeText: assigneeText || "未选择",
      users: this.data.users.map((user) => ({ ...user, selected: selected.has(String(user.id || user.userId)) }))
    });
  },

  refreshMap() {
    this.setData({ mapMarkerList: mapMarkers([this.data.form]) });
  },

  async submit() {
    if (!requireLogin(this.data.isEdit ? "保存任务需要登录" : "创建任务需要登录")) return;
    const form = this.data.form;
    if (!form.title) {
      wx.showToast({ title: "请输入任务标题", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      const payload = cleanTaskPayload(form);
      const assignUserIds = parseAssignUserIds(form.assignUserIds);
      if (this.data.isEdit) {
        const id = taskId(form) || this.data.id;
        if (!id) {
          wx.showToast({ title: "缺少任务ID", icon: "none" });
          return;
        }
        await taskApi.update({ ...payload, id });
        if (assignUserIds.length) await taskApi.assign({ taskId: id, assignUserIds }).catch(() => null);
      } else {
        const created = await taskApi.create(payload);
        const createdId = taskId(created) || created;
        if (createdId && assignUserIds.length) await taskApi.assign({ taskId: createdId, assignUserIds });
      }
      wx.showToast({ title: this.data.isEdit ? "任务已保存" : "任务已创建", icon: "success" });
      navigate("tasks");
    } catch (error) {
      wx.showToast({ title: error.message || "提交失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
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
