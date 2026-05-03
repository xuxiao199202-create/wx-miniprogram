const { mapApi, markerApi, pageList } = require("../../../utils/api");
const { requireLogin } = require("../../../utils/auth-guard");
const { updateCurrentLocation } = require("../../../utils/location");
const { navigate } = require("../../../utils/nav");
const { mapMarkers } = require("../../../utils/route");
const { selectTab } = require("../../../utils/tabbar");

Page({
  data: {
    loading: false,
    locating: false,
    saving: false,
    error: "",
    keyword: "",
    scope: "nearby",
    items: [],
    selectedIds: [],
    latitude: 31.2304,
    longitude: 121.4737,
    mapMarkers: [],
    allSelected: false,
    scopeText: "附近",
    loadingState: false,
    batchAddText: "批量添加",
    searchTop: 72,
    stateTop: 150,
    fabTop: 220
  },

  onLoad(options = {}) {
    this.setSafeLayout();
  },

  onShow() {
    selectTab.call(this, 1);
    const seeded = this.applySeedLocation();
    if (seeded) return;
    const loc = getApp().globalData.location;
    if (!this.data.mapMarkers.length) {
      this.setData({ latitude: loc.latitude, longitude: loc.longitude });
      this.locate(true);
    }
  },

  applySeedLocation() {
    const seed = wx.getStorageSync("school_map_seed");
    if (!seed) return false;
    wx.removeStorageSync("school_map_seed");
    const latitude = Number(seed.latitude || 0);
    const longitude = Number(seed.longitude || 0);
    if (!latitude || !longitude) return;
    const marker = {
      id: 1,
      name: decodeOption(seed.name) || "学校位置",
      address: decodeOption(seed.address) || "",
      latitude,
      longitude
    };
    this.setData({
      latitude,
      longitude,
      keyword: decodeOption(seed.keyword) || "",
      items: [],
      selectedIds: [],
      allSelected: false,
      mapMarkers: mapMarkers([marker])
    });
    return true;
  },

  setSafeLayout() {
    try {
      const menu = wx.getMenuButtonBoundingClientRect();
      const searchTop = Math.ceil((menu && menu.bottom ? menu.bottom : 56) + 18);
      this.setData({
        searchTop,
        stateTop: searchTop + 110,
        fabTop: searchTop + 146
      });
    } catch (error) {
      this.setData({
        searchTop: 88,
        stateTop: 198,
        fabTop: 234
      });
    }
  },

  setKeyword(event) {
    this.setData({ keyword: event.detail.value });
  },

  setScope(event) {
    const scopes = ["nearby", "city", "nation"];
    const labels = ["附近", "全网", "全国"];
    const index = Number(event.detail.value);
    this.setData({ scope: scopes[index] || "nearby", scopeText: labels[index] || "附近" });
    if (this.data.keyword) this.search();
  },

  async search() {
    if (!this.data.keyword) {
      this.setData({ items: [], selectedIds: [], mapMarkers: [] });
      return;
    }
    this.setData({ loading: true, loadingState: true, error: "" });
    try {
      const loc = {
        latitude: Number(this.data.latitude || 0) || Number((getApp().globalData.location || {}).latitude || 0),
        longitude: Number(this.data.longitude || 0) || Number((getApp().globalData.location || {}).longitude || 0)
      };
      const data = this.data.scope === "nearby"
        ? await mapApi.around({ latitude: loc.latitude, longitude: loc.longitude, keywords: this.data.keyword, radius: 3000, limit: 30 })
        : await mapApi.poi({ keywords: this.data.keyword, pageSize: 30 });
      const items = this.normalizePoi(data);
      this.setData({
        items: items.map((item) => ({ ...item, selected: false })),
        selectedIds: [],
        allSelected: false,
        mapMarkers: mapMarkers(items),
        loading: false,
        loadingState: false
      });
    } catch (error) {
      this.setData({ error: error.message || "搜索失败", loading: false, loadingState: Boolean(error && error.message) });
    }
  },

  normalizePoi(data) {
    const list = Array.isArray(data && data.pois) ? data.pois : Array.isArray(data) ? data : pageList(data);
    return list.map((item, index) => {
      const location = typeof item.location === "string" ? item.location.split(",") : [];
      return {
        id: item.id || `poi-${index}`,
        name: item.name || `地点${index + 1}`,
        address: item.address || item.pname || item.adname || "",
        longitude: Number(item.longitude || item.lng || location[0]),
        latitude: Number(item.latitude || item.lat || location[1]),
        typeName: item.type || "搜索结果"
      };
    }).filter((item) => Number.isFinite(item.longitude) && Number.isFinite(item.latitude));
  },

  async locate(silent = false) {
    this.setData({ locating: true, loadingState: true });
    try {
      const location = await updateCurrentLocation();
      this.setData({ latitude: location.latitude, longitude: location.longitude });
      if (!silent) wx.showToast({ title: "定位已更新", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "定位失败", icon: "none" });
    } finally {
      this.setData({ locating: false, loadingState: Boolean(this.data.error) });
    }
  },

  onMapTap(event) {
    const { latitude, longitude } = event.detail;
    if (!latitude || !longitude) return;
    if (!requireLogin("新建标记需要登录")) return;
    navigate("markerCreate", { latitude, longitude });
  },

  toggleItem(event) {
    const id = String(event.currentTarget.dataset.id);
    const selectedIds = this.data.selectedIds.includes(id)
      ? this.data.selectedIds.filter((item) => item !== id)
      : this.data.selectedIds.concat(id);
    this.setSelection(selectedIds);
  },

  toggleAll() {
    const selectedIds = this.data.selectedIds.length === this.data.items.length ? [] : this.data.items.map((item) => String(item.id));
    this.setSelection(selectedIds);
  },

  async batchAdd() {
    if (!requireLogin("批量添加标记需要登录")) return;
    const selected = new Set(this.data.selectedIds);
    const targets = this.data.items.filter((item) => selected.has(String(item.id)));
    if (!targets.length) {
      wx.showToast({ title: "请先选择搜索结果", icon: "none" });
      return;
    }
    this.setData({ saving: true, batchAddText: "添加中" });
    try {
      await Promise.all(targets.map((item) => markerApi.create({
        name: item.name,
        type: "location",
        typeName: item.typeName || "地点",
        latitude: item.latitude,
        longitude: item.longitude,
        address: item.address,
        description: "地图搜索批量添加"
      })));
      wx.showToast({ title: `已添加${targets.length}个`, icon: "success" });
      this.setSelection([]);
    } catch (error) {
      wx.showToast({ title: error.message || "批量添加失败", icon: "none" });
    } finally {
      this.setData({ saving: false, batchAddText: "批量添加" });
    }
  },

  closeResults() {
    this.setData({
      items: [],
      selectedIds: [],
      allSelected: false,
      mapMarkers: []
    });
  },

  go(event) {
    const route = event.currentTarget.dataset.route;
    if (route === "markerCreate" && !requireLogin("新建标记需要登录")) return;
    navigate(route);
  },

  createFromPoi(event) {
    if (!requireLogin("新建标记需要登录")) return;
    const item = this.data.items.find((poi) => String(poi.id) === String(event.currentTarget.dataset.id));
    if (!item) return;
    navigate("markerCreate", {
      latitude: item.latitude,
      longitude: item.longitude,
      name: item.name,
      address: item.address
    });
  },

  setSelection(selectedIds) {
    const selected = new Set(selectedIds.map(String));
    this.setData({
      selectedIds: selectedIds.map(String),
      allSelected: this.data.items.length > 0 && selectedIds.length === this.data.items.length,
      items: this.data.items.map((item) => ({ ...item, selected: selected.has(String(item.id)) }))
    });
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
