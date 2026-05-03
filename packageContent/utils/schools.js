const beijingRaw = require("../data/beijing-schools-lite.js");
const shandongRaw = require("../data/shandong-schools-lite.js");

const REGION_ORDER = ["北京市", "山东省"];

function normalizeCompact(list = []) {
  return list.map((item, index) => {
    return {
      id: item.id || `school-${index + 1}`,
      province: item.p || "",
      city: item.c || "",
      district: item.d || "",
      stage: item.s || "其他",
      name: item.n || `学校${index + 1}`,
      latitude: Number(item.lat || 0),
      longitude: Number(item.lng || 0),
      address: Array.isArray(item.a) && item.a.length ? item.a.join(" / ") : (item.p || ""),
      source: item.p === "北京市" ? "beijing" : "shandong"
    };
  }).filter((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
}

const ALL_SCHOOLS = normalizeCompact(Array.isArray(beijingRaw) ? beijingRaw : []).concat(normalizeCompact(Array.isArray(shandongRaw) ? shandongRaw : []));

function provinceOptions() {
  const counters = countByProvince(ALL_SCHOOLS);
  return REGION_ORDER.map((name) => ({
    label: name,
    value: name,
    count: counters[name] || 0
  }));
}

function countByProvince(list = []) {
  return list.reduce((acc, item) => {
    acc[item.province] = (acc[item.province] || 0) + 1;
    return acc;
  }, {});
}

function stageOptions(list = ALL_SCHOOLS) {
  const uniq = Array.from(new Set(list.map((item) => item.stage).filter(Boolean)));
  return uniq.sort().map((stage) => ({ label: stage, value: stage }));
}

function districtOptions(list = ALL_SCHOOLS, province = "") {
  const scoped = province ? list.filter((item) => item.province === province) : list;
  const uniq = Array.from(new Set(scoped.map((item) => item.district).filter(Boolean)));
  return uniq.sort().map((district) => ({ label: district, value: district }));
}

function filterSchools(filters = {}) {
  const keyword = String(filters.keyword || "").trim().toLowerCase();
  return ALL_SCHOOLS.filter((item) => {
    if (filters.province && item.province !== filters.province) return false;
    if (filters.district && item.district !== filters.district) return false;
    if (filters.stage && item.stage !== filters.stage) return false;
    if (!keyword) return true;
    return [item.name, item.district, item.city, item.stage, item.address]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(keyword));
  });
}

function schoolMarkers(list = []) {
  return list.map((item, index) => ({
    id: index + 1,
    latitude: item.latitude,
    longitude: item.longitude,
    width: 18,
    height: 24,
    joinCluster: true
  }));
}

module.exports = {
  ALL_SCHOOLS,
  countByProvince,
  districtOptions,
  filterSchools,
  provinceOptions,
  schoolMarkers,
  stageOptions
};
