const { mapApi, markerApi, pageList } = require("../../../utils/api");
const { requireLogin } = require("../../../utils/auth-guard");
const { updateCurrentLocation } = require("../../../utils/location");
const { navigate } = require("../../../utils/nav");
const { mapMarkers } = require("../../../utils/route");
const TAG_COLORS = ["#2474ff", "#17b57d", "#8d53ff", "#ff8a32", "#ff5d7a", "#00a3a3"];
const TAG_COLOR_NAMES = ["科技蓝", "薄荷绿", "星云紫", "活力橙", "玫红", "青玉"];

function initialForm(options = {}) {
  const loc = getApp().globalData.location;
  return {
    id: options.id || "",
    name: decodeOption(options.name),
    type: "customer",
    typeName: "客户",
    latitude: Number(options.latitude || loc.latitude),
    longitude: Number(options.longitude || loc.longitude),
    address: decodeOption(options.address),
    contact: "",
    phone: "",
    description: "",
    remark: "",
    photos: [],
    groupId: "",
    tagIds: []
  };
}

function decodeOption(value) {
  if (value === undefined || value === null) return "";
  try {
    return decodeURIComponent(String(value));
  } catch (error) {
    return String(value);
  }
}

Page({
  data: {
    loading: false,
    saving: false,
    locating: false,
    geocoding: false,
    isEdit: false,
    allTags: [],
    allGroups: [],
    form: initialForm(),
    markers: [],
    typeOptions: ["客户", "地点", "拓展客户"],
    selectedTagNames: "",
    selectedGroupName: "",
    newTagName: "",
    newGroupName: "",
    newTagColor: TAG_COLORS[0],
    tagColorOptions: TAG_COLORS.map((color, index) => ({ color, label: TAG_COLOR_NAMES[index] || color })),
    showTagCreator: false,
    showGroupCreator: false,
    originalTagIds: [],
    originalGroupId: ""
  },

  onLoad(options) {
    this.setData({
      isEdit: Boolean(options.id),
      form: initialForm(options)
    });
    this.refreshMap();
    this.load();
  },

  async load() {
    this.setData({ loading: true });
    try {
      const [tags, groups] = await Promise.all([
        markerApi.tags().then(pageList).catch(() => []),
        markerApi.groups().then(pageList).catch(() => [])
      ]);
      const next = {
        allTags: tags.map((tag, index) => normalizeTag(tag, index)),
        allGroups: groups.map((group) => ({ ...group, displayName: group.name || group.groupName || "分组" }))
      };
      if (this.data.isEdit) {
        const [detail, markerTags, markerGroups] = await Promise.all([
          markerApi.detail(this.data.form.id),
          markerApi.markerTags(this.data.form.id).then(pageList).catch(() => []),
          markerApi.markerGroups(this.data.form.id).then(pageList).catch(() => [])
        ]);
        const tagIds = markerTags.map((tag) => tag.id);
        const groupId = markerGroups[0] && markerGroups[0].id || "";
        next.form = {
          ...this.data.form,
          ...detail,
          photos: detail.photos || [],
          tagIds,
          groupId
        };
        next.selectedTagNames = markerTags.map((tag) => tag.name || tag.tagName).filter(Boolean).join("、");
        next.selectedGroupName = markerGroups[0] && (markerGroups[0].name || markerGroups[0].groupName) || "";
        next.originalTagIds = tagIds;
        next.originalGroupId = groupId;
      }
      this.setData({ ...next, loading: false });
      this.syncSelections();
      this.refreshMap();
    } catch (error) {
      wx.showToast({ title: error.message || "加载失败", icon: "none" });
      this.setData({ loading: false });
    }
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },

  setType(event) {
    const typeName = this.data.typeOptions[Number(event.detail.value)] || "客户";
    this.setData({ "form.typeName": typeName, "form.type": typeName });
  },

  toggleTag(event) {
    const id = String(event.currentTarget.dataset.id);
    const current = this.data.form.tagIds.map(String);
    const next = current.includes(id) ? current.filter((item) => item !== id) : current.concat(id);
    this.setData({ "form.tagIds": next });
    this.syncSelections();
  },

  chooseGroup(event) {
    const id = String(event.currentTarget.dataset.id || "");
    this.setData({
      "form.groupId": String(this.data.form.groupId || "") === id ? "" : id
    });
    this.syncSelections();
  },

  setNewField(event) {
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

  async createTag() {
    const name = String(this.data.newTagName || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入标签名", icon: "none" });
      return;
    }
    try {
      const created = await markerApi.createTag({ name, tagName: name, color: this.data.newTagColor });
      const id = created && created.id || created;
      this.setData({
        newTagName: "",
        allTags: this.data.allTags.concat([normalizeTag({ id, name, tagName: name, color: this.data.newTagColor }, this.data.allTags.length)]),
        "form.tagIds": this.data.form.tagIds.concat(id),
        showTagCreator: false
      });
      this.syncSelections();
      wx.showToast({ title: "标签已创建", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "创建失败", icon: "none" });
    }
  },

  async createGroup() {
    const name = String(this.data.newGroupName || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入分组名", icon: "none" });
      return;
    }
    try {
      const created = await markerApi.createGroup({ name, groupName: name });
      const id = created && created.id || created;
      this.setData({
        newGroupName: "",
        allGroups: this.data.allGroups.concat({ id, name, groupName: name, displayName: name }),
        "form.groupId": id,
        showGroupCreator: false
      });
      this.syncSelections();
      wx.showToast({ title: "分组已创建", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "创建失败", icon: "none" });
    }
  },

  async locateCurrent() {
    this.setData({ locating: true });
    try {
      const location = await updateCurrentLocation();
      this.setData({
        "form.latitude": location.latitude,
        "form.longitude": location.longitude,
        "form.address": location.address
      });
      this.refreshMap();
    } catch (error) {
      wx.showToast({ title: error.message || "定位失败", icon: "none" });
    } finally {
      this.setData({ locating: false });
    }
  },

  async geocodeAddress() {
    const address = String(this.data.form.address || this.data.form.name || "").trim();
    if (!address) {
      wx.showToast({ title: "请输入名称或地址", icon: "none" });
      return;
    }
    this.setData({ geocoding: true });
    try {
      const data = await mapApi.geo({ address, keywords: address });
      const point = normalizeGeoPoint(data);
      if (!point.latitude || !point.longitude) {
        wx.showToast({ title: "未解析到坐标", icon: "none" });
        return;
      }
      this.setData({
        "form.latitude": point.latitude,
        "form.longitude": point.longitude,
        "form.address": point.address || this.data.form.address || address
      });
      this.refreshMap();
      wx.showToast({ title: "地址已定位", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "解析失败", icon: "none" });
    } finally {
      this.setData({ geocoding: false });
    }
  },

  async onMapTap(event) {
    const { latitude, longitude } = event.detail;
    if (!latitude || !longitude) return;
    this.setData({ "form.latitude": latitude, "form.longitude": longitude });
    this.refreshMap();
    try {
      const regeo = await mapApi.regeo({ latitude, longitude });
      this.setData({ "form.address": (regeo && (regeo.formattedAddress || regeo.address || regeo.name)) || this.data.form.address });
    } catch (error) {
      // 用户仍可手填地址。
    }
  },

  choosePhotos() {
    if (!requireLogin("上传照片需要登录")) return;
    wx.chooseMedia({
      count: 9 - this.data.form.photos.length,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: (res) => {
        const photos = this.data.form.photos.concat((res.tempFiles || []).map((file) => file.tempFilePath));
        this.setData({ "form.photos": photos });
      }
    });
  },

  removePhoto(event) {
    if (!requireLogin("删除照片需要登录")) return;
    const index = Number(event.currentTarget.dataset.index);
    const photos = this.data.form.photos.slice();
    photos.splice(index, 1);
    this.setData({ "form.photos": photos });
  },

  refreshMap() {
    this.setData({ markers: mapMarkers([this.data.form]) });
  },

  syncSelections() {
    const tagIds = this.data.form.tagIds.map(String);
    const selectedTags = this.data.allTags.filter((tag) => tagIds.includes(String(tag.id)));
    const selectedGroup = this.data.allGroups.find((group) => String(group.id) === String(this.data.form.groupId || ""));
    this.setData({
      selectedTagNames: selectedTags.map((tag) => tag.displayName || tag.name || tag.tagName).join("、"),
      selectedGroupName: selectedGroup ? (selectedGroup.displayName || selectedGroup.name || selectedGroup.groupName) : "",
      allTags: this.data.allTags.map((tag, index) => ({ ...normalizeTag(tag, index), selected: tagIds.includes(String(tag.id)) })),
      allGroups: this.data.allGroups.map((group) => ({ ...group, selected: String(group.id) === String(this.data.form.groupId || "") }))
    });
  },

  async submit() {
    if (!requireLogin(this.data.isEdit ? "保存标记需要登录" : "创建标记需要登录")) return;
    const form = this.data.form;
    if (!form.name) {
      wx.showToast({ title: "请输入标记名称", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      const payload = {
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        tags: this.data.selectedTagNames ? this.data.selectedTagNames.split("、") : []
      };
      let markerId = form.id;
      if (this.data.isEdit) await markerApi.update({ ...payload, id: Number(form.id) });
      else markerId = await markerApi.create(payload);
      const id = markerId && markerId.id || markerId || form.id;
      if (id) await this.syncRelations(id);
      wx.showToast({ title: this.data.isEdit ? "标记已保存" : "标记已创建", icon: "success" });
      navigate(this.data.isEdit ? "markerDetail" : "markerList", this.data.isEdit ? { id } : {});
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  async syncRelations(markerId) {
    const prevTagIds = (this.data.originalTagIds || []).map(String);
    const nextTagIds = this.data.form.tagIds.map(String);
    const addTagIds = nextTagIds.filter((id) => !prevTagIds.includes(id));
    const removeTagIds = prevTagIds.filter((id) => !nextTagIds.includes(id));
    if (addTagIds.length) await Promise.all(addTagIds.map((tagId) => markerApi.addTag(markerId, tagId).catch(() => null)));
    if (removeTagIds.length) await Promise.all(removeTagIds.map((tagId) => markerApi.removeTag(markerId, tagId).catch(() => null)));

    const prevGroupId = String(this.data.originalGroupId || "");
    const nextGroupId = String(this.data.form.groupId || "");
    if (prevGroupId && prevGroupId !== nextGroupId) await markerApi.removeGroup(markerId, prevGroupId).catch(() => null);
    if (nextGroupId && prevGroupId !== nextGroupId) await markerApi.addGroup(markerId, nextGroupId).catch(() => null);
  }
});

function normalizeTag(tag, index) {
  return {
    ...tag,
    displayName: tag.name || tag.tagName || "标签",
    color: tag.color || TAG_COLORS[index % TAG_COLORS.length]
  };
}

function normalizeGeoPoint(data = {}) {
  const item = Array.isArray(data.geocodes) ? data.geocodes[0] : Array.isArray(data) ? data[0] : data;
  if (!item) return {};
  const location = typeof item.location === "string" ? item.location.split(",") : [];
  return {
    longitude: Number(item.longitude || item.lng || location[0]),
    latitude: Number(item.latitude || item.lat || location[1]),
    address: item.formattedAddress || item.formatted_address || item.address || item.name || ""
  };
}
