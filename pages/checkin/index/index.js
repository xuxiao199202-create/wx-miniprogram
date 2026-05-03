const { checkinApi, markerApi, pageList, taskApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { dateText } = require("../../../utils/format");
const { updateCurrentLocation } = require("../../../utils/location");
const { navigate } = require("../../../utils/nav");
const { taskId, taskPriorityName, taskStatusName } = require("../../../utils/task");

Page({
  data: {
    loading: true,
    error: "",
    locating: false,
    saving: false,
    today: {},
    records: [],
    marker: null,
    mode: "signin",
    modeText: "签到",
    remark: "",
    photos: [],
    location: {},
    markerAddressText: "未填写地址",
    locationLine: "当前位置",
    todayDateText: "",
    signinText: "0",
    visitText: "0",
    modeSigninActive: true,
    modeVisitActive: false,
    modeSignoutActive: false,
    hasPhoto: false,
    photoPreview: "",
    selectedTaskId: "",
    taskOptions: [{ id: "", titleText: "不关联任务", descText: "拜访记录不绑定具体任务" }],
    taskText: "不关联任务",
    taskDesc: "拜访时可选择关联任务",
    taskPickerIndex: 0,
    signinClass: "active",
    visitClass: "",
    signoutClass: "",
    locationDisplayText: "当前位置",
    taskCountText: "0 个可选",
    submitText: "提交"
  },

  onLoad(options) {
    this.options = options || {};
    this.setData({
      mode: options.mode || "signin",
      selectedTaskId: options.taskId || ""
    });
    this.syncModeText();
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "", locating: true, locationDisplayText: "正在定位..." });
    try {
      const location = await updateCurrentLocation().catch((error) => {
        wx.showToast({ title: error.message || "定位失败", icon: "none" });
        return getApp().globalData.location;
      });
      const [today, taskData, marker] = await Promise.all([
        checkinApi.today().catch((error) => guestFallback(error, {})),
        taskApi.list({ pageNum: 1, pageSize: 50, viewMode: "my" }).catch(() => []),
        this.options.markerId ? markerApi.detail(this.options.markerId).catch(() => null) : Promise.resolve(null)
      ]);
      const taskOptions = this.buildTaskOptions(taskData);
      const taskState = this.resolveSelectedTask(taskOptions, this.data.selectedTaskId);
      const locationLine = marker && marker.address || location.address || "当前位置";
      this.setData({
        today: today || {},
        records: (today && today.todayRecords || []).map((record) => this.normalizeRecord(record)),
        marker: marker ? { ...marker, nameInitial: (marker.name || "客").slice(0, 1) } : null,
        location,
        markerAddressText: marker && marker.address || "未填写地址",
        locationLine,
        locationDisplayText: locationLine,
        todayDateText: today && today.date || "",
        signinText: String(today && today.signinCount || 0),
        visitText: String(today && today.visitCount || 0),
        taskOptions,
        taskCountText: `${Math.max(0, taskOptions.length - 1)} 个可选`,
        ...taskState,
        loading: false,
        locating: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false, locating: false });
    }
  },

  setMode(event) {
    this.setData({ mode: event.currentTarget.dataset.mode });
    this.syncModeText();
  },

  syncLocatingText() {
    this.setData({ locationDisplayText: this.data.locating ? "正在定位..." : this.data.locationLine });
  },

  normalizeRecord(record = {}) {
    return {
      ...record,
      timeText: dateText(record.createTime),
      addressText: this.recordAddress(record),
      typeText: record.typeName || "记录",
      remarkText: record.remark || "--"
    };
  },

  recordAddress(record = {}) {
    return record.locationAddress ||
      record.formattedAddress ||
      record.formatted_address ||
      record.checkinAddress ||
      record.address ||
      record.locationName ||
      record.markerAddress ||
      record.markerName ||
      "--";
  },

  buildTaskOptions(data) {
    const currentMarkerId = this.options && this.options.markerId;
    const available = pageList(data)
      .filter((item) => ![3, 4].includes(Number(item.status)))
      .map((item) => {
        const id = taskId(item);
        const markerText = item.markerName || item.locationName || item.locationAddress || "未关联客户";
        return {
          ...item,
          id,
          sortWeight: currentMarkerId && String(item.markerId) === String(currentMarkerId) ? 0 : 1,
          titleText: item.title || "未命名任务",
          descText: `${taskStatusName(item)} · ${taskPriorityName(item)}优先级 · ${markerText}`
        };
      })
      .sort((a, b) => a.sortWeight - b.sortWeight);
    return [{ id: "", titleText: "不关联任务", descText: "拜访记录不绑定具体任务" }].concat(available);
  },

  resolveSelectedTask(taskOptions, selectedTaskId) {
    const id = selectedTaskId || "";
    const index = Math.max(0, taskOptions.findIndex((item) => String(item.id) === String(id)));
    const task = taskOptions[index] || taskOptions[0];
    return {
      selectedTaskId: task.id || "",
      taskPickerIndex: index,
      taskText: task.titleText,
      taskDesc: task.descText
    };
  },

  setTask(event) {
    const index = Number(event.detail.value || 0);
    const task = this.data.taskOptions[index] || this.data.taskOptions[0];
    this.setData({
      selectedTaskId: task.id || "",
      taskPickerIndex: index,
      taskText: task.titleText,
      taskDesc: task.descText
    });
  },

  syncModeText() {
    this.setData({
      modeText: { signin: "签到", visit: "拜访", signout: "签退" }[this.data.mode] || "签到",
      modeSigninActive: this.data.mode === "signin",
      modeVisitActive: this.data.mode === "visit",
      modeSignoutActive: this.data.mode === "signout",
      signinClass: this.data.mode === "signin" ? "active" : "",
      visitClass: this.data.mode === "visit" ? "active" : "",
      signoutClass: this.data.mode === "signout" ? "active" : ""
    });
  },

  setRemark(event) {
    this.setData({ remark: event.detail.value });
  },

  choosePhoto() {
    if (!requireLogin("上传打卡照片需要登录")) return;
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["camera", "album"],
      success: (res) => {
        const photos = (res.tempFiles || []).map((file) => file.tempFilePath);
        this.setData({ photos, hasPhoto: Boolean(photos[0]), photoPreview: photos[0] || "" });
      }
    });
  },

  async submit() {
    if (!requireLogin("提交打卡需要登录")) return;
    const location = this.data.location || getApp().globalData.location;
    const locationAddress = this.resolveSubmitAddress(location);
    const payload = {
      latitude: location.latitude,
      longitude: location.longitude,
      address: locationAddress,
      formattedAddress: locationAddress,
      locationAddress,
      locationName: locationAddress,
      checkinAddress: locationAddress,
      markerId: this.data.marker && this.data.marker.id,
      taskId: this.data.mode === "visit" ? this.data.selectedTaskId : "",
      remark: this.data.remark,
      photos: this.data.photos,
      deviceInfo: "WechatMiniProgram"
    };
    Object.keys(payload).forEach((key) => {
      if (payload[key] === "" || payload[key] === undefined || payload[key] === null) delete payload[key];
    });
    this.setData({ saving: true, submitText: "提交中" });
    try {
      if (this.data.mode === "signout") await checkinApi.signout(payload);
      else if (this.data.mode === "visit") await checkinApi.visit(payload);
      else await checkinApi.signin(payload);
      wx.showToast({ title: "提交成功", icon: "success" });
      this.setData({ remark: "", photos: [], hasPhoto: false, photoPreview: "" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "提交失败", icon: "none" });
    } finally {
      this.setData({ saving: false, submitText: "提交" });
    }
  },

  resolveSubmitAddress(location = {}) {
    return this.data.marker && this.data.marker.address ||
      location.formattedAddress ||
      location.formatted_address ||
      location.address ||
      location.name ||
      this.data.locationLine ||
      "当前位置";
  },

  recordsPage() {
    navigate("checkinRecords");
  }
});
