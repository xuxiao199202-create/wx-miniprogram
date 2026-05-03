const { taskApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { navigate } = require("../../../utils/nav");
const { openLocation } = require("../../../utils/route");
const {
  TASK_ASSIGN_STATUS,
  decorateTask,
  taskId,
  taskFlowState
} = require("../../../utils/task");
const { valueOrDash } = require("../../../utils/format");

Page({
  data: {
    id: "",
    loading: true,
    error: "",
    saving: false,
    task: {},
    assigns: []
  },

  onLoad(options) {
    this.setData({ id: taskId(options) });
    this.load();
  },

  currentUserId() {
    const user = getApp().globalData.user || {};
    return Number(user.id || user.userId || 0) || null;
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const detail = await taskApi.detail(this.data.id).catch((error) => guestFallback(error, {}));
      const task = decorateTask(detail, this.currentUserId());
      this.setData({
        id: taskId(detail) || this.data.id,
        task: {
          ...task,
          id: taskId(detail) || this.data.id,
          contentText: task.content || "暂无任务内容",
          markerNameText: valueOrDash(task.markerName),
          startTimeText: valueOrDash(task.startTime),
          endTimeText: valueOrDash(task.endTime),
          locationText: task.locationAddress || task.locationName || "未填写地点"
        },
        assigns: (detail.assigns || []).map((item) => ({
          ...item,
          displayName: item.userName || item.name || item.userId,
          statusText: item.statusName || ({ 0: "待接受", 1: "已接受", 2: "已拒绝", 3: "已完成" }[Number(item.status)] || "待接受")
        })),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  edit() {
    if (!requireLogin("编辑任务需要登录")) return;
    navigate("taskEdit", { id: this.data.id });
  },

  pickUserId(task = this.data.task) {
    return Number(this.currentUserId() || task.userId || (task.assigns && task.assigns[0] && task.assigns[0].userId) || 0) || null;
  },

  async acceptTask() {
    if (!requireLogin("接受任务需要登录")) return;
    const flow = taskFlowState(this.data.task, this.currentUserId());
    if (!flow.canAccept) {
      wx.showToast({ title: Number(this.data.task.status) === 2 ? "任务已接受" : "当前任务不能接受", icon: "none" });
      return;
    }
    await this.handleAssign(TASK_ASSIGN_STATUS.ACCEPTED, "接受任务", "已接受任务");
  },

  async rejectTask() {
    if (!requireLogin("拒绝任务需要登录")) return;
    const flow = taskFlowState(this.data.task, this.currentUserId());
    if (!flow.canReject) {
      wx.showToast({ title: "当前任务不能拒绝", icon: "none" });
      return;
    }
    const confirmed = await this.confirm("确认拒绝该任务？");
    if (!confirmed) return;
    await this.handleAssign(TASK_ASSIGN_STATUS.REJECTED, "拒绝任务", "已拒绝任务");
  },

  async handleAssign(status, remark, successText) {
    if (!requireLogin("处理任务需要登录")) return;
    const userId = this.pickUserId();
    if (!userId) {
      wx.showToast({ title: "缺少执行人", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      await taskApi.handle(this.data.id, { status, userId, remark });
      wx.showToast({ title: successText, icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async completeTask() {
    if (!requireLogin("完成任务需要登录")) return;
    const flow = taskFlowState(this.data.task, this.currentUserId());
    if (!flow.canComplete) {
      wx.showToast({ title: "请先接受任务，再完成", icon: "none" });
      return;
    }
    const userId = this.pickUserId();
    if (!userId) {
      wx.showToast({ title: "缺少执行人", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      await taskApi.complete(this.data.id, { userId, completeRemark: "小程序完成任务" });
      wx.showToast({ title: "任务已完成", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "完成失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async cancelTask() {
    if (!requireLogin("取消任务需要登录")) return;
    if (Number(this.data.task.status) === 3) {
      wx.showToast({ title: "已完成任务不能取消", icon: "none" });
      return;
    }
    const confirmed = await this.confirm("确认取消该任务？");
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await taskApi.update({ id: this.data.id, status: 4 });
      wx.showToast({ title: "任务已取消", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "取消失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async removeTask() {
    if (!requireLogin("删除任务需要登录")) return;
    const confirmed = await this.confirm("确认删除该任务？");
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await taskApi.remove(this.data.id);
      wx.showToast({ title: "任务已删除", icon: "success" });
      navigate("tasks");
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  navigation() {
    const task = this.data.task;
    const point = {
      latitude: task.latitude || task.lat || task.locationLatitude || task.markerLatitude,
      longitude: task.longitude || task.lng || task.locationLongitude || task.markerLongitude,
      name: task.locationName || task.markerName || task.title,
      address: task.locationAddress
    };
    if (!openLocation(point, point.name || "任务地点")) {
      wx.showToast({ title: "该任务缺少导航坐标", icon: "none" });
    }
  },

  confirm(content) {
    return new Promise((resolve) => {
      wx.showModal({ title: "请确认", content, success: (res) => resolve(res.confirm) });
    });
  }
});
