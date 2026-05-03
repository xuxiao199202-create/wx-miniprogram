const { checkinApi } = require("../../../utils/api");
const { guestFallback } = require("../../../utils/auth-guard");
const { dateText } = require("../../../utils/format");

Page({
  data: {
    id: "",
    loading: true,
    error: "",
    detail: {},
    mapLatitude: 39.9042,
    mapLongitude: 116.4074,
    markers: [],
    canShowMap: false
  },

  onLoad(options) {
    this.setData({ id: options.id || "" });
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const detail = await checkinApi.detail(this.data.id).catch((error) => guestFallback(error, {}));
      const normalized = normalizeDetail(detail || {});
      this.setData({
        detail: normalized,
        ...buildMapState(normalized),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  }
});

function normalizeDetail(detail) {
  const addressText = detail.locationAddress ||
    detail.formattedAddress ||
    detail.formatted_address ||
    detail.checkinAddress ||
    detail.address ||
    detail.locationName ||
    detail.markerAddress ||
    detail.markerName ||
    "--";
  return {
    ...detail,
    timeText: dateText(detail.createTime || detail.startTime),
    typeText: detail.typeName || detail.typeText || "记录",
    latitudeValue: Number(detail.latitude || detail.lat || 0),
    longitudeValue: Number(detail.longitude || detail.lng || 0),
    addressText,
    coordinateText: detail.latitude && detail.longitude ? `${detail.latitude}, ${detail.longitude}` : "--",
    markerText: detail.markerName || detail.customerName || "--",
    taskText: detail.taskTitle || detail.taskName || "--",
    userText: detail.userName || detail.realName || "--",
    remarkText: detail.remark || detail.description || "--",
    photoList: Array.isArray(detail.photos) ? detail.photos : []
  };
}

function buildMapState(detail) {
  if (!detail.latitudeValue || !detail.longitudeValue) {
    return { canShowMap: false, markers: [] };
  }
  return {
    canShowMap: true,
    mapLatitude: detail.latitudeValue,
    mapLongitude: detail.longitudeValue,
    markers: [{
      id: 1,
      latitude: detail.latitudeValue,
      longitude: detail.longitudeValue,
      width: 24,
      height: 32,
      callout: {
        content: detail.addressText || "拜访位置",
        color: "#17233f",
        fontSize: 12,
        borderRadius: 8,
        padding: 6,
        bgColor: "#ffffff",
        display: "BYCLICK"
      }
    }]
  };
}
