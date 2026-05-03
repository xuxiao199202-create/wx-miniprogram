const { districtOptions, filterSchools, provinceOptions, schoolMarkers } = require("../../../utils/schools");

Page({
  data: {
    province: "北京市",
    district: "",
    provinceOptions: [],
    districtOptions: [{ label: "全部区域", value: "" }],
    provinceText: "北京市",
    districtText: "全部区域",
    schools: [],
    markers: [],
    latitude: 39.9042,
    longitude: 116.4074,
    summary: "查看全部学校位置",
    selectedSchool: null
  },

  onLoad(options) {
    const province = decodeURIComponent(options.province || "北京市");
    this.setData({
      province,
      provinceText: province
    });
    this.syncProvinceOptions();
    this.syncDistrictOptions();
    this.applyFilters();
  },

  setProvince(event) {
    let item = null;
    if (event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.province) {
      item = this.data.provinceOptions.find((option) => option.value === event.currentTarget.dataset.province) || null;
    } else {
      item = this.data.provinceOptions[Number(event.detail.value)] || this.data.provinceOptions[0];
    }
    if (!item) return;
    this.setData({
      province: item.value,
      provinceText: item.label,
      district: "",
      districtText: "全部区域"
    });
    this.syncProvinceOptions();
    this.syncDistrictOptions();
    this.applyFilters();
  },

  setDistrict(event) {
    const item = this.data.districtOptions[Number(event.detail.value)] || this.data.districtOptions[0];
    this.setData({
      district: item.value,
      districtText: item.label
    });
    this.applyFilters();
  },

  syncDistrictOptions() {
    const districts = districtOptions(undefined, this.data.province);
    this.setData({
      districtOptions: [{ label: "全部区域", value: "" }].concat(districts)
    });
  },

  syncProvinceOptions() {
    this.setData({
      provinceOptions: provinceOptions().map((item) => ({
        ...item,
        activeClass: item.value === this.data.province ? "active" : ""
      }))
    });
  },

  applyFilters() {
    const schools = filterSchools({
      province: this.data.province,
      district: this.data.district
    });
    const markers = schoolMarkers(schools);
    const first = schools[0];
    const center = defaultCenter(this.data.province);
    this.setData({
      schools,
      markers,
      latitude: first ? first.latitude : center.latitude,
      longitude: first ? first.longitude : center.longitude,
      summary: buildSummary(this.data.provinceText, this.data.districtText, this.data.district, schools.length),
      selectedSchool: first || null
    });
  },

  onMarkerTap(event) {
    const marker = this.data.markers.find((item) => Number(item.id) === Number(event.detail.markerId));
    if (!marker) return;
    const index = Number(marker.id) - 1;
    this.setData({ selectedSchool: this.data.schools[index] || null });
  },

  openMapApp() {
    const school = this.data.selectedSchool;
    if (!school) return;
    wx.openLocation({
      latitude: school.latitude,
      longitude: school.longitude,
      name: school.name,
      address: school.address,
      scale: 14
    });
  }
});

function defaultCenter(province) {
  if (province === "山东省") return { latitude: 36.6683, longitude: 117.0204 };
  return { latitude: 39.9042, longitude: 116.4074 };
}

function buildSummary(provinceText, districtText, district, count) {
  const districtPart = district ? ` · ${districtText}` : "";
  return `${provinceText}${districtPart} · ${count} 所学校`;
}
