const { routeApi } = require("../../../utils/api");
const { requireLogin } = require("../../../utils/auth-guard");
const { navigate } = require("../../../utils/nav");
const { ROUTE_TYPE_OPTIONS, mapMarkers, routeSavePayload, routeTypeName } = require("../../../utils/route");

Page({
  data: {
    id: "",
    saving: false,
    routeTypes: ROUTE_TYPE_OPTIONS,
    routeTypeText: "驾车",
    form: {
      routeName: "",
      routeType: 1,
      originName: "当前位置",
      originLatitude: 31.2304,
      originLongitude: 121.4737,
      destName: "",
      destLatitude: "",
      destLongitude: ""
    },
    markers: []
  },

  onLoad(options) {
    const loc = getApp().globalData.location;
    this.setData({
      id: options.id || "",
      "form.originLatitude": loc.latitude,
      "form.originLongitude": loc.longitude
    });
    if (options.id) this.load(options.id);
    this.refreshMap();
  },

  async load(id) {
    try {
      const detail = await routeApi.detail(id);
      this.setData({
        form: {
          routeName: detail.routeName || "",
          routeType: Number(detail.routeType || 1),
          originName: detail.originName || "当前位置",
          originLatitude: detail.originLatitude,
          originLongitude: detail.originLongitude,
          destName: detail.destName || "",
          destLatitude: detail.destLatitude,
          destLongitude: detail.destLongitude
        },
        routeTypeText: routeTypeName(detail)
      });
      this.refreshMap();
    } catch (error) {
      wx.showToast({ title: error.message || "加载失败", icon: "none" });
    }
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },

  setRouteType(event) {
    const item = this.data.routeTypes[Number(event.detail.value)] || ROUTE_TYPE_OPTIONS[0];
    this.setData({ "form.routeType": item.value, routeTypeText: item.label });
  },

  onMapTap(event) {
    const { latitude, longitude } = event.detail;
    this.setData({ "form.destLatitude": latitude, "form.destLongitude": longitude });
    this.refreshMap();
  },

  refreshMap() {
    const form = this.data.form;
    this.setData({
      markers: mapMarkers([
        { name: form.originName || "起点", latitude: form.originLatitude, longitude: form.originLongitude },
        { name: form.destName || "终点", latitude: form.destLatitude, longitude: form.destLongitude }
      ])
    });
  },

  async submit() {
    if (!requireLogin("保存路线需要登录")) return;
    const form = this.data.form;
    if (!form.routeName || !form.destLatitude || !form.destLongitude) {
      wx.showToast({ title: "请填写路线名和终点坐标", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      const points = [
        { name: form.originName || "起点", latitude: Number(form.originLatitude), longitude: Number(form.originLongitude) },
        { name: form.destName || "终点", latitude: Number(form.destLatitude), longitude: Number(form.destLongitude) }
      ];
      const saved = await routeApi.save(routeSavePayload(form.routeName, form.routeType, points, {
        id: this.data.id ? Number(this.data.id) : undefined
      }));
      const id = saved && saved.id || saved || this.data.id;
      wx.showToast({ title: "路线已保存", icon: "success" });
      navigate(id ? "routeDetail" : "routes", id ? { id } : {});
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  }
});
