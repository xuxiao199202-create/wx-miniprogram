const { markerApi, pageList } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");

const TAG_COLORS = ["#2474ff", "#17b57d", "#8d53ff", "#ff8a32", "#ff5d7a", "#00a3a3"];
const TAG_COLOR_NAMES = ["科技蓝", "薄荷绿", "星云紫", "活力橙", "玫红", "青玉"];

Page({
  data: {
    loading: true,
    error: "",
    saving: false,
    tags: [],
    markers: [],
    showEditor: false,
    editingId: "",
    editorTitle: "新增标签",
    saveText: "保存标签",
    form: {
      name: "",
      color: TAG_COLORS[0]
    },
    colorOptions: TAG_COLORS.map((color, index) => ({ color, label: TAG_COLOR_NAMES[index] || color }))
  },

  onShow() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const [tags, markers] = await Promise.all([
        markerApi.tags().catch((error) => guestFallback(error, [])),
        markerApi.list({ pageNum: 1, pageSize: 200 }).catch((error) => guestFallback(error, []))
      ]);
      const markerRows = pageList(markers);
      const tagRows = pageList(tags).map((tag, index) => {
        const name = tag.name || tag.tagName || "未命名标签";
        const disabled = Number(tag.status) === 0 || tag.status === "disabled" || tag.enabled === false;
        return {
          ...tag,
          nameText: name,
          color: tag.color || TAG_COLORS[index % TAG_COLORS.length],
          useCount: countTagUsage(markerRows, name),
          canDelete: countTagUsage(markerRows, name) === 0,
          disabled,
          statusText: disabled ? "已停用" : "启用",
          toggleText: disabled ? "启用" : "停用"
        };
      });
      this.setData({
        tags: tagRows,
        markers: markerRows,
        colorOptions: this.data.colorOptions.map((option) => ({
          ...option,
          activeClass: option.color === this.data.form.color ? "active" : ""
        })),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  openCreate() {
    if (!requireLogin("创建标签需要登录")) return;
    this.setData({
      showEditor: true,
      editingId: "",
      editorTitle: "新增标签",
      form: { name: "", color: TAG_COLORS[0] }
    });
    this.syncColorOptions(TAG_COLORS[0]);
  },

  openEdit(event) {
    if (!requireLogin("编辑标签需要登录")) return;
    const tag = this.data.tags.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!tag) return;
    this.setData({
      showEditor: true,
      editingId: tag.id,
      editorTitle: "编辑标签",
      form: {
        name: tag.nameText,
        color: tag.color || TAG_COLORS[0]
      }
    });
    this.syncColorOptions(tag.color || TAG_COLORS[0]);
  },

  closeEditor() {
    this.setData({ showEditor: false, editingId: "" });
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },

  chooseColor(event) {
    const color = event.currentTarget.dataset.color;
    if (!color) return;
    this.setData({ "form.color": color });
    this.syncColorOptions(color);
  },

  syncColorOptions(color) {
    this.setData({
      colorOptions: this.data.colorOptions.map((option) => ({
        ...option,
        activeClass: option.color === color ? "active" : ""
      }))
    });
  },

  async submit() {
    if (!requireLogin("保存标签需要登录")) return;
    const name = String(this.data.form.name || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入标签名称", icon: "none" });
      return;
    }
    this.setData({ saving: true, saveText: "保存中" });
    try {
      const payload = {
        id: this.data.editingId || undefined,
        name,
        tagName: name,
        color: this.data.form.color
      };
      if (this.data.editingId) await markerApi.updateTag(payload);
      else await markerApi.createTag(payload);
      wx.showToast({ title: this.data.editingId ? "标签已更新" : "标签已创建", icon: "success" });
      this.setData({ showEditor: false, editingId: "" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false, saveText: "保存标签" });
    }
  },

  async toggleStatus(event) {
    if (!requireLogin("调整标签状态需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const tag = this.data.tags.find((item) => String(item.id) === String(id));
    if (!tag) return;
    const nextDisabled = !tag.disabled;
    const actionText = nextDisabled ? "停用" : "启用";
    const content = nextDisabled && tag.useCount ? `该标签已绑定 ${tag.useCount} 个标记，建议先确认业务影响。确定停用？` : `确定${actionText}该标签？`;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({ title: `${actionText}标签`, content, success: (res) => resolve(res.confirm) });
    });
    if (!confirmed) return;
    try {
      await markerApi.updateTag({
        id: tag.id,
        name: tag.nameText,
        tagName: tag.nameText,
        color: tag.color,
        status: nextDisabled ? 0 : 1,
        enabled: !nextDisabled
      });
      wx.showToast({ title: `标签已${actionText}`, icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    }
  }
,

  async deleteTag(event) {
    if (!requireLogin("删除标签需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const tag = this.data.tags.find((item) => String(item.id) === String(id));
    if (!tag) return;
    if (tag.useCount) {
      wx.showToast({ title: "已有标记绑定，不能删除", icon: "none" });
      return;
    }
    const confirmed = await new Promise((resolve) => {
      wx.showModal({ title: "删除标签", content: `确认删除「${tag.nameText}」？`, success: (res) => resolve(res.confirm) });
    });
    if (!confirmed) return;
    try {
      await markerApi.deleteTag(id);
      wx.showToast({ title: "标签已删除", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    }
  }
});

function countTagUsage(markers, name) {
  return markers.filter((item) => {
    const tags = Array.isArray(item.tags) ? item.tags : typeof item.tags === "string" ? item.tags.split(/[、,，]/).filter(Boolean) : [];
    return tags.includes(name);
  }).length;
}
