const { pageList, taskApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { navigate } = require("../../../utils/nav");
const { selectTab } = require("../../../utils/tabbar");
const {
  TASK_ASSIGN_STATUS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  TASK_TYPE_OPTIONS,
  decorateTask,
  taskId,
  taskFlowState
} = require("../../../utils/task");

const statusTabs = [{ label: "全部", value: "" }].concat(TASK_STATUS_OPTIONS);

Page({
  data: {
    loading: true,
    error: "",
    saving: false,
    items: [],
    total: 0,
    pageNum: 1,
    pageSize: 20,
    hasMore: true,
    title: "",
    status: "",
    type: "",
    priority: "",
    viewMode: "my",
    batchMode: false,
    selectedIds: [],
    allSelected: false,
    headActionText: "批量",
    allSelectedClass: "",
    pageInfoText: "",
    statusTabs,
    typeOptions: [{ label: "全部类型", value: "" }].concat(TASK_TYPE_OPTIONS),
    priorityOptions: [{ label: "全部优先级", value: "" }].concat(TASK_PRIORITY_OPTIONS),
    statusText: "全部",
    typeText: "全部类型",
    priorityText: "全部优先级"
  },

  onShow() {
    selectTab.call(this, 2);
    this.load();
  },

  currentUserId() {
    const user = getApp().globalData.user || {};
    return Number(user.id || user.userId || 0) || null;
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const data = await taskApi.list(this.queryParams()).catch((error) => guestFallback(error, { list: [], total: 0 }));
      const selected = new Set(this.data.selectedIds);
      const items = pageList(data).map((task) => ({
        ...decorateTask(task, this.currentUserId()),
        id: taskId(task),
        ...decorateTaskListItem(decorateTask(task, this.currentUserId()), selected, taskId(task), this.data.batchMode)
      }));
      const total = Number((data && data.total) || 0);
      const selectedIds = this.data.selectedIds.filter((id) => items.some((item) => String(taskId(item)) === String(id)));
      const allSelected = items.length > 0 && selectedIds.length === items.length;
      this.setData({
        items,
        total,
        hasMore: total ? this.data.pageNum * this.data.pageSize < total : items.length === this.data.pageSize,
        selectedIds,
        allSelected,
        allSelectedClass: allSelected ? "active" : "",
        pageInfoText: buildPageInfo(this.data.pageNum, this.data.pageSize, total),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  queryParams() {
    return {
      pageNum: this.data.pageNum,
      pageSize: this.data.pageSize,
      title: this.data.title,
      status: this.data.status,
      type: this.data.type,
      priority: this.data.priority,
      viewMode: this.data.viewMode
    };
  },

  setTitle(event) {
    this.setData({ title: event.detail.value });
  },

  setStatus(event) {
    const item = this.data.statusTabs[Number(event.detail.value)];
    this.setData({ status: item.value, statusText: item.label, pageNum: 1, selectedIds: [] });
    this.load();
  },

  setType(event) {
    const item = this.data.typeOptions[Number(event.detail.value)];
    this.setData({ type: item.value, typeText: item.label, pageNum: 1, selectedIds: [] });
    this.load();
  },

  setPriority(event) {
    const item = this.data.priorityOptions[Number(event.detail.value)];
    this.setData({ priority: item.value, priorityText: item.label, pageNum: 1, selectedIds: [] });
    this.load();
  },

  resetAndLoad() {
    this.setData({ pageNum: 1, selectedIds: [] });
    this.load();
  },

  toggleBatch() {
    const nextBatchMode = !this.data.batchMode;
    this.setData({
      batchMode: nextBatchMode,
      headActionText: nextBatchMode ? "取消" : "批量",
      selectedIds: [],
      allSelected: false,
      allSelectedClass: "",
      items: this.data.items.map((item) => ({ ...item, selected: false, selectedClass: "", selectClass: "", mainClass: nextBatchMode ? "task-main-offset" : "" }))
    });
  },

  setSelection(selectedIds) {
    const selected = new Set(selectedIds.map(String));
    const allSelected = this.data.items.length > 0 && selectedIds.length === this.data.items.length;
    this.setData({
      selectedIds: selectedIds.map(String),
      allSelected,
      allSelectedClass: allSelected ? "active" : "",
      items: this.data.items.map((item) => {
        const selectedNow = selected.has(String(taskId(item)));
        return { ...item, selected: selectedNow, selectedClass: selectedNow ? "selected" : "", selectClass: selectedNow ? "active" : "" };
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
    const selectedIds = this.data.selectedIds.length === this.data.items.length ? [] : this.data.items.map((item) => String(taskId(item)));
    this.setSelection(selectedIds);
  },

  open(event) {
    if (this.data.batchMode) {
      this.toggleItem(event);
      return;
    }
    navigate("taskDetail", { id: event.currentTarget.dataset.id });
  },

  go(event) {
    const route = event.currentTarget.dataset.route;
    if ((route === "taskCreate" || route === "taskEdit" || route === "checkin") && !requireLogin("该操作需要登录")) return;
    navigate(event.currentTarget.dataset.route, event.currentTarget.dataset);
  },

  selectedTasks() {
    const selected = new Set(this.data.selectedIds);
    return this.data.items.filter((item) => selected.has(String(taskId(item))));
  },

  pickUserId(task) {
    return Number(this.currentUserId() || task.userId || (task.assigns && task.assigns[0] && task.assigns[0].userId) || 0) || null;
  },

  async taskDetailForAction(task) {
    try {
      return await taskApi.detail(taskId(task));
    } catch (error) {
      return task;
    }
  },

  async acceptOne(event) {
    if (!requireLogin("接受任务需要登录")) return;
    const task = this.data.items.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!task) return;
    const detail = await this.taskDetailForAction(task);
    const flow = taskFlowState(detail, this.currentUserId());
    if (!flow.canAccept) {
      wx.showToast({ title: Number(detail.status) === 2 ? "任务已接受" : "当前任务不能接受", icon: "none" });
      return;
    }
    await this.handleAssign(detail, TASK_ASSIGN_STATUS.ACCEPTED, "接受任务", "已接受任务");
  },

  async rejectOne(event) {
    if (!requireLogin("拒绝任务需要登录")) return;
    const task = this.data.items.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!task) return;
    const detail = await this.taskDetailForAction(task);
    const flow = taskFlowState(detail, this.currentUserId());
    if (!flow.canReject) {
      wx.showToast({ title: "当前任务不能拒绝", icon: "none" });
      return;
    }
    const confirmed = await this.confirm("确认拒绝该任务？");
    if (!confirmed) return;
    await this.handleAssign(detail, TASK_ASSIGN_STATUS.REJECTED, "拒绝任务", "已拒绝任务");
  },

  async completeOne(event) {
    if (!requireLogin("完成任务需要登录")) return;
    const task = this.data.items.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!task) return;
    await this.completeTask(task);
  },

  async cancelOne(event) {
    if (!requireLogin("取消任务需要登录")) return;
    const task = this.data.items.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!task) return;
    await this.cancelTask(task);
  },

  async handleAssign(task, status, remark, successText) {
    if (!requireLogin("处理任务需要登录")) return;
    const userId = this.pickUserId(task);
    if (!userId) {
      wx.showToast({ title: "缺少执行人", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      await taskApi.handle(taskId(task), { status, userId, remark });
      wx.showToast({ title: successText, icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async completeTask(task) {
    if (!requireLogin("完成任务需要登录")) return;
    const detail = await this.taskDetailForAction(task);
    const flow = taskFlowState(detail, this.currentUserId());
    if (!flow.canComplete) {
      wx.showToast({ title: "请先接受任务", icon: "none" });
      return;
    }
    const userId = this.pickUserId(detail);
    if (!userId) {
      wx.showToast({ title: "缺少执行人", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      await taskApi.complete(taskId(detail), { userId, completeRemark: "小程序完成任务" });
      wx.showToast({ title: "任务已完成", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "完成失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async cancelTask(task) {
    if (!requireLogin("取消任务需要登录")) return;
    if (Number(task.status) === 3) {
      wx.showToast({ title: "已完成任务不能取消", icon: "none" });
      return;
    }
    const confirmed = await this.confirm("确认取消该任务？");
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await taskApi.update({ id: taskId(task), status: 4 });
      wx.showToast({ title: "任务已取消", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "取消失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async batchAccept() {
    if (!requireLogin("批量接受任务需要登录")) return;
    const targets = this.selectedTasks();
    if (!targets.length) {
      wx.showToast({ title: "请先选择任务", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      let count = 0;
      for (const task of targets) {
        const detail = await this.taskDetailForAction(task);
        if (taskFlowState(detail, this.currentUserId()).canAccept && this.pickUserId(detail)) {
          await taskApi.handle(taskId(detail), { status: TASK_ASSIGN_STATUS.ACCEPTED, userId: this.pickUserId(detail), remark: "批量接受任务" });
          count += 1;
        }
      }
      wx.showToast({ title: `已接受${count}个`, icon: "success" });
      this.setSelection([]);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "批量接受失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async batchCancel() {
    if (!requireLogin("批量取消任务需要登录")) return;
    const targets = this.selectedTasks().filter((task) => taskFlowState(task, this.currentUserId()).canCancel);
    if (!targets.length) {
      wx.showToast({ title: "请选择可取消任务", icon: "none" });
      return;
    }
    const confirmed = await this.confirm(`确认取消 ${targets.length} 个任务？`);
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await Promise.all(targets.map((task) => taskApi.update({ id: taskId(task), status: 4 })));
      wx.showToast({ title: `已取消${targets.length}个`, icon: "success" });
      this.setSelection([]);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "批量取消失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async batchComplete() {
    if (!requireLogin("批量完成任务需要登录")) return;
    const targets = this.selectedTasks();
    if (!targets.length) {
      wx.showToast({ title: "请先选择任务", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      let count = 0;
      for (const task of targets) {
        const detail = await this.taskDetailForAction(task);
        if (taskFlowState(detail, this.currentUserId()).canComplete && this.pickUserId(detail)) {
          await taskApi.complete(taskId(detail), { userId: this.pickUserId(detail), completeRemark: "批量完成任务" });
          count += 1;
        }
      }
      wx.showToast({ title: `已完成${count}个`, icon: "success" });
      this.setSelection([]);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "批量完成失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async removeTasks(event) {
    if (!requireLogin("删除任务需要登录")) return;
    const ids = event.currentTarget.dataset.id ? [event.currentTarget.dataset.id] : this.data.selectedIds;
    if (!ids.length) {
      wx.showToast({ title: "请先选择任务", icon: "none" });
      return;
    }
    const confirmed = await this.confirm(`确认删除 ${ids.length} 个任务？`);
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await Promise.all(ids.map((id) => taskApi.remove(id)));
      wx.showToast({ title: "任务已删除", icon: "success" });
      this.setSelection([]);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  confirm(content) {
    return new Promise((resolve) => {
      wx.showModal({ title: "请确认", content, success: (res) => resolve(res.confirm) });
    });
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

function decorateTaskListItem(task, selected, id, batchMode) {
  const selectedNow = selected.has(String(id));
  return {
    id,
    selected: selectedNow,
    selectedClass: selectedNow ? "selected" : "",
    selectClass: selectedNow ? "active" : "",
    avatarClass: taskAvatarClass(task.status),
    contentText: task.content || task.locationAddress || "暂无任务内容",
    mainClass: batchMode ? "task-main-offset" : ""
  };
}

function taskAvatarClass(status) {
  if (Number(status) === 2) return "green";
  if (Number(status) === 3) return "violet";
  if (Number(status) === 4) return "red";
  return "blue";
}

function buildPageInfo(pageNum, pageSize, total) {
  return `第 ${pageNum} 页，每页 ${pageSize} 条${total ? `，共 ${total} 条` : ""}`;
}
