const { checkinApi, markerApi, pageList } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { dateText } = require("../../../utils/format");
const { navigate } = require("../../../utils/nav");
const { openLocation } = require("../../../utils/route");
const TAG_COLORS = ["#2474ff", "#17b57d", "#8d53ff", "#ff8a32", "#ff5d7a", "#00a3a3"];
const TAG_COLOR_NAMES = ["科技蓝", "薄荷绿", "星云紫", "活力橙", "玫红", "青玉"];

Page({
  data: {
    id: "",
    loading: true,
    error: "",
    marker: {},
    records: [],
    tags: [],
    groups: [],
    visitCount: 0,
    hasPhoto: false,
    allTags: [],
    allGroups: [],
    newTagName: "",
    newGroupName: "",
    newTagColor: TAG_COLORS[0],
    tagColorOptions: TAG_COLORS.map((color, index) => ({ color, label: TAG_COLOR_NAMES[index] || color })),
    showTagCreator: false,
    showGroupCreator: false
  },

  onLoad(options) {
    this.setData({ id: options.id || "" });
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const [marker, records, tags, groups, allTags, allGroups] = await Promise.all([
        markerApi.detail(this.data.id).catch((error) => guestFallback(error, {})),
        checkinApi.list({ pageSize: 100 }).catch(() => []),
        markerApi.markerTags(this.data.id).then(pageList).catch(() => []),
        markerApi.markerGroups(this.data.id).then(pageList).catch(() => []),
        markerApi.tags().then(pageList).catch(() => []),
        markerApi.groups().then(pageList).catch(() => [])
      ]);
      const matchedRecords = pageList(records).filter((record) => String(record.markerId) === String(this.data.id)).map((record) => ({
        ...record,
        timeText: dateText(record.createTime)
      }));
      this.setData({
        marker: normalizeMarker(marker || {}),
        records: matchedRecords,
        tags: normalizeTagItems(tags.length ? tags : marker.tags),
        groups: pageList(groups).map((group) => ({
          ...group,
          displayName: group.name || group.groupName || "分组"
        })),
        allTags: normalizeTagItems(pageList(allTags), true),
        allGroups: pageList(allGroups).map((group) => ({ ...group, displayName: group.name || group.groupName || "分组" })),
        visitCount: Math.max(Number(marker.visitCount || 0), matchedRecords.length),
        hasPhoto: Boolean(marker && marker.photos && marker.photos[0]),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  edit() {
    if (!requireLogin("编辑标记需要登录")) return;
    navigate("markerEdit", { id: this.data.id });
  },

  go(event) {
    const route = event.currentTarget.dataset.route;
    if (route === "checkin" && !requireLogin("提交拜访需要登录")) return;
    navigate(event.currentTarget.dataset.route, event.currentTarget.dataset);
  },

  navigation() {
    if (!openLocation(this.data.marker, this.data.marker.name || "目的地")) {
      wx.showToast({ title: "该标记缺少导航坐标", icon: "none" });
    }
  },

  callPhone() {
    if (!this.data.marker.phone) {
      wx.showToast({ title: "未填写电话", icon: "none" });
      return;
    }
    wx.makePhoneCall({ phoneNumber: this.data.marker.phone });
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [field]: event.detail.value });
  },

  toggleCreator(event) {
    const field = event.currentTarget.dataset.field;
    if (!field) return;
    const next = !this.data[field];
    const patch = { [field]: next };
    if (!next && field === "showTagCreator") patch.newTagName = "";
    if (!next && field === "showGroupCreator") patch.newGroupName = "";
    this.setData(patch);
  },

  chooseNewTagColor(event) {
    const color = event.currentTarget.dataset.color;
    if (!color) return;
    this.setData({ newTagColor: color });
  },

  async addTag(event) {
    if (!requireLogin("添加标签需要登录")) return;
    try {
      let tagId = event.currentTarget.dataset.id;
      if (!tagId) {
        const name = String(this.data.newTagName || "").trim();
        if (!name) {
          wx.showToast({ title: "请输入标签名", icon: "none" });
          return;
        }
        const created = await markerApi.createTag({ name, tagName: name, color: this.data.newTagColor });
        tagId = created && created.id || created;
        this.setData({
          newTagName: "",
          allTags: this.data.allTags.concat(normalizeTagItems([{ id: tagId, name, tagName: name, color: this.data.newTagColor }], true)),
          showTagCreator: false
        });
      }
      await markerApi.addTag(this.data.id, tagId);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "添加失败", icon: "none" });
    }
  },

  async removeTag(event) {
    if (!requireLogin("移除标签需要登录")) return;
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    try {
      await markerApi.removeTag(this.data.id, id);
      wx.showToast({ title: "标签已移除", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "移除失败", icon: "none" });
    }
  },

  async addGroup(event) {
    if (!requireLogin("设置分组需要登录")) return;
    try {
      let groupId = event.currentTarget.dataset.id;
      if (!groupId) {
        const name = String(this.data.newGroupName || "").trim();
        if (!name) {
          wx.showToast({ title: "请输入分组名", icon: "none" });
          return;
        }
        const created = await markerApi.createGroup({ name, groupName: name });
        groupId = created && created.id || created;
        this.setData({
          newGroupName: "",
          allGroups: this.data.allGroups.concat({ id: groupId, name, groupName: name, displayName: name }),
          showGroupCreator: false
        });
      }
      const current = this.data.groups[0];
      if (current && String(current.id) !== String(groupId)) await markerApi.removeGroup(this.data.id, current.id).catch(() => null);
      await markerApi.addGroup(this.data.id, groupId);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "设置失败", icon: "none" });
    }
  },

  async clearGroup() {
    if (!requireLogin("清空分组需要登录")) return;
    const current = this.data.groups[0];
    if (!current) {
      wx.showToast({ title: "当前没有分组", icon: "none" });
      return;
    }
    try {
      await markerApi.removeGroup(this.data.id, current.id);
      wx.showToast({ title: "分组已清空", icon: "success" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "清空失败", icon: "none" });
    }
  },

  async remove() {
    if (!requireLogin("删除标记需要登录")) return;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: "确认删除",
        content: "确认删除该客户标记？",
        success: (res) => resolve(res.confirm)
      });
    });
    if (!confirmed) return;
    try {
      await markerApi.remove(this.data.id);
      wx.showToast({ title: "客户标记已删除", icon: "success" });
      navigate("markerList");
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    }
  }
});

function normalizeMarker(marker) {
  return {
    ...marker,
    avatarText: ((marker.name || "客")).slice(0, 1),
    typeText: marker.typeName || marker.type || "客户",
    addressText: marker.address || "未填写地址",
    phoneText: marker.phone || "未填写电话",
    firstPhoto: marker.photos && marker.photos[0] || ""
  };
}

function normalizeTagItems(tags, withDisplayName) {
  const list = Array.isArray(tags) ? tags : typeof tags === "string" && tags ? tags.split(/[、,，]/).filter(Boolean) : [];
  return list.map((tag, index) => {
    const name = typeof tag === "string" ? tag : tag && (tag.name || tag.tagName || tag.label) || "";
    const color = typeof tag === "object" && tag && tag.color ? tag.color : TAG_COLORS[index % TAG_COLORS.length];
    return {
      ...(typeof tag === "object" && tag ? tag : {}),
      id: tag && tag.id || `tag-${index}`,
      name,
      displayName: withDisplayName ? name || "标签" : name,
      color
    };
  }).filter((tag) => tag.name);
}
