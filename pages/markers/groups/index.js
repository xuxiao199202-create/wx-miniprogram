const { markerApi, pageList } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");

Page({
  data: {
    loading: true,
    error: "",
    saving: false,
    groups: [],
    markers: [],
    showEditor: false,
    editingId: "",
    editorTitle: "新增分组",
    saveText: "保存分组",
    form: {
      name: ""
    }
  },

  onShow() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const [groups, markers] = await Promise.all([
        markerApi.groups().catch((error) => guestFallback(error, [])),
        markerApi.list({ pageNum: 1, pageSize: 200 }).catch((error) => guestFallback(error, []))
      ]);
      const markerRows = pageList(markers);
      const groupRows = pageList(groups).map((group) => {
        const name = group.name || group.groupName || "未命名分组";
        const disabled = Number(group.status) === 0 || group.status === "disabled" || group.enabled === false;
        return {
          ...group,
          nameText: name,
          useCount: countGroupUsage(markerRows, name),
          canDelete: countGroupUsage(markerRows, name) === 0,
          disabled,
          statusText: disabled ? "已停用" : "启用",
          toggleText: disabled ? "启用" : "停用"
        };
      });
      this.setData({ groups: groupRows, markers: markerRows, loading: false });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  openCreate() {
    if (!requireLogin("创建分组需要登录")) return;
    this.setData({
      showEditor: true,
      editingId: "",
      editorTitle: "新增分组",
      form: { name: "" }
    });
  },

  openEdit(event) {
    if (!requireLogin("编辑分组需要登录")) return;
    const group = this.data.groups.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!group) return;
    this.setData({
      showEditor: true,
      editingId: group.id,
      editorTitle: "编辑分组",
      form: { name: group.nameText }
    });
  },

  closeEditor() {
    this.setData({ showEditor: false, editingId: "" });
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },

  async submit() {
    if (!requireLogin("保存分组需要登录")) return;
    const name = String(this.data.form.name || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入分组名称", icon: "none" });
      return;
    }
    this.setData({ saving: true, saveText: "保存中" });
    try {
      const payload = {
        id: this.data.editingId || undefined,
        name,
        groupName: name
      };
      if (this.data.editingId) await markerApi.updateGroup(payload);
      else await markerApi.createGroup(payload);
      wx.showToast({ title: this.data.editingId ? "分组已更新" : "分组已创建", icon: "success" });
      this.setData({ showEditor: false, editingId: "" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false, saveText: "保存分组" });
    }
  },

  async toggleStatus(event) {
    if (!requireLogin("调整分组状态需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const group = this.data.groups.find((item) => String(item.id) === String(id));
    if (!group) return;
    const nextDisabled = !group.disabled;
    const actionText = nextDisabled ? "停用" : "启用";
    const content = nextDisabled && group.useCount ? `该分组已绑定 ${group.useCount} 个标记，建议先确认业务影响。确定停用？` : `确定${actionText}该分组？`;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({ title: `${actionText}分组`, content, success: (res) => resolve(res.confirm) });
    });
    if (!confirmed) return;
    try {
      await markerApi.updateGroup({
        id: group.id,
        name: group.nameText,
        groupName: group.nameText,
        status: nextDisabled ? 0 : 1,
        enabled: !nextDisabled
      });
      wx.showToast({ title: `分组已${actionText}`, icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    }
  }
,

  async deleteGroup(event) {
    if (!requireLogin("删除分组需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const group = this.data.groups.find((item) => String(item.id) === String(id));
    if (!group) return;
    if (group.useCount) {
      wx.showToast({ title: "已有标记绑定，不能删除", icon: "none" });
      return;
    }
    const confirmed = await new Promise((resolve) => {
      wx.showModal({ title: "删除分组", content: `确认删除「${group.nameText}」？`, success: (res) => resolve(res.confirm) });
    });
    if (!confirmed) return;
    try {
      await markerApi.deleteGroup(id);
      wx.showToast({ title: "分组已删除", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    }
  }
});

function countGroupUsage(markers, name) {
  return markers.filter((item) => {
    const group = item.groupName || item.group || "";
    return group === name;
  }).length;
}
