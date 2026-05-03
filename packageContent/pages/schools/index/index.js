const { countByProvince, districtOptions, filterSchools, provinceOptions, stageOptions } = require("../../../utils/schools");
const { navigate } = require("../../../../utils/nav");

Page({
  data: {
    loading: false,
    error: "",
    keyword: "",
    schools: [],
    province: "北京市",
    district: "",
    stage: "",
    provinceCards: [],
    districtOptions: [{ label: "全部区域", value: "" }],
    stageOptions: [{ label: "全部学段", value: "" }].concat(stageOptions()),
    districtText: "选择区域",
    stageText: "选择学段",
    total: 0
  },

  onLoad() {
    this.syncProvinceCards();
    this.syncDistrictOptions();
    this.load();
  },

  load() {
    const schools = filterSchools({
      keyword: this.data.keyword,
      province: this.data.province,
      district: this.data.district,
      stage: this.data.stage
    }).map((item) => ({
      ...item,
      nameText: item.name,
      addressText: item.address,
      tagDistrict: item.district || item.city || "--",
      tagStage: item.stage || "其他"
    }));
    this.setData({
      schools,
      total: schools.length,
      error: ""
    });
  },

  setKeyword(event) {
    this.setData({ keyword: event.detail.value });
  },

  search() {
    this.load();
  },

  setProvince(event) {
    const province = event.currentTarget.dataset.province;
    if (!province || province === this.data.province) return;
    this.setData({
      province,
      district: "",
      stage: "",
      districtText: "选择区域",
      stageText: "选择学段"
    });
    this.syncDistrictOptions();
    this.syncProvinceCards();
    this.load();
  },

  setDistrict(event) {
    const item = this.data.districtOptions[Number(event.detail.value)] || this.data.districtOptions[0];
    this.setData({
      district: item.value,
      districtText: item.label
    });
    this.load();
  },

  setStage(event) {
    const item = this.data.stageOptions[Number(event.detail.value)] || this.data.stageOptions[0];
    this.setData({
      stage: item.value,
      stageText: item.label
    });
    this.load();
  },

  syncDistrictOptions() {
    this.setData({
      districtOptions: [{ label: "选择区域", value: "" }].concat(districtOptions(undefined, this.data.province))
    });
  },

  syncProvinceCards() {
    this.setData({
      provinceCards: provinceOptions().map((item) => ({
        ...item,
        activeClass: item.value === this.data.province ? "active" : ""
      }))
    });
  },

  openMap() {
    navigate("schoolMap", { province: this.data.province });
  },

  open(event) {
    const index = Number(event.currentTarget.dataset.index || 0);
    const school = this.data.schools[index];
    if (!school) return;
    wx.showModal({
      title: "学校定位",
      content: `是否前往地图页定位“${school.name}”？`,
      confirmText: "去定位",
      cancelText: "取消",
      success: (res) => {
        if (!res.confirm) return;
        wx.setStorageSync("school_map_seed", {
          latitude: school.latitude,
          longitude: school.longitude,
          name: school.name,
          address: school.address,
          mode: "school",
          keyword: school.name
        });
        navigate("map");
      }
    });
  }
});
