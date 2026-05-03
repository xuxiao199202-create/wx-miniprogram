const { checkinApi, mapApi, markerApi, pageList } = require("../../../../utils/api");
const { guestFallback } = require("../../../../utils/auth-guard");
const { updateCurrentLocation } = require("../../../../utils/location");
const { navigate } = require("../../../../utils/nav");
const { distanceText } = require("../../../../utils/format");
const { filterSchools } = require("../../../utils/schools");

const MODE_OPTIONS = [
  { label: "附近客户", value: "customers" },
  { label: "附近学校", value: "schools" },
  { label: "已拜访", value: "visited" },
  { label: "未跟进", value: "unvisited" }
];
const DISTANCE_CONCURRENCY = 3;

Page({
  data: {
    loading: true,
    locating: false,
    loadingState: true,
    error: "",
    keyword: "",
    radius: 3000,
    sort: "distance",
    sortText: "按距离",
    mode: "customers",
    modeText: "附近客户",
    items: [],
    allItems: [],
    tags: [],
    groups: [],
    radiusOptions: ["1公里", "3公里", "5公里", "10公里"],
    sortOptions: ["按距离", "按名称"],
    modeOptions: MODE_OPTIONS.map((item) => item.label),
    tagOptions: ["全部标签"],
    groupOptions: ["全部分组"],
    tagId: "",
    groupId: "",
    latitude: 0,
    longitude: 0,
    summary: []
  },

  onShow() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "", locating: true, loadingState: true });
    try {
      const location = await updateCurrentLocation().catch(() => getApp().globalData.location || {});
      const latitude = Number(location.latitude || 0);
      const longitude = Number(location.longitude || 0);
      const [nearbyData, tags, groups, records] = await Promise.all([
        markerApi.nearby({ latitude, longitude, radius: this.data.radius, keyword: this.data.keyword }).catch(() => []),
        markerApi.tags().catch((error) => guestFallback(error, [])),
        markerApi.groups().catch((error) => guestFallback(error, [])),
        checkinApi.records({ pageNum: 1, pageSize: 200 }).catch(() => [])
      ]);
      const visitedIds = buildVisitedMarkerIds(pageList(records));
      const customerItems = await hydrateRouteDistances(pageList(nearbyData).map((item) => normalizeNearbyItem(item, latitude, longitude, visitedIds)), latitude, longitude);
      const schoolItems = await hydrateRouteDistances(nearbySchools({
        latitude,
        longitude,
        radius: this.data.radius,
        keyword: this.data.keyword
      }).slice(0, 50), latitude, longitude);
      const rawItems = this.modeItems(customerItems, schoolItems);
      const items = this.applyFilters(rawItems);
      this.setData({
        latitude,
        longitude,
        allItems: rawItems,
        items,
        tags: pageList(tags),
        groups: pageList(groups),
        tagOptions: ["全部标签"].concat(pageList(tags).map((item) => item.name || item.tagName || "标签")),
        groupOptions: ["全部分组"].concat(pageList(groups).map((item) => item.name || item.groupName || "分组")),
        summary: buildSummary(items),
        loading: false,
        locating: false,
        loadingState: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false, locating: false, loadingState: false });
    }
  },

  setKeyword(event) {
    this.setData({ keyword: event.detail.value });
  },

  search() {
    this.load();
  },

  setRadius(event) {
    const values = [1000, 3000, 5000, 10000];
    this.setData({ radius: values[Number(event.detail.value)] || 3000 });
    this.load();
  },

  setMode(event) {
    const item = MODE_OPTIONS[Number(event.detail.value)] || MODE_OPTIONS[0];
    this.setData({
      mode: item.value,
      modeText: item.label,
      tagId: "",
      groupId: ""
    });
    this.load();
  },

  setTag(event) {
    const index = Number(event.detail.value || 0) - 1;
    const tag = index >= 0 ? this.data.tags[index] : null;
    this.setData({ tagId: tag ? String(tag.id) : "" });
    this.refreshLocal();
  },

  setGroup(event) {
    const index = Number(event.detail.value || 0) - 1;
    const group = index >= 0 ? this.data.groups[index] : null;
    this.setData({ groupId: group ? String(group.id) : "" });
    this.refreshLocal();
  },

  setSort(event) {
    const values = ["distance", "name"];
    const labels = ["按距离", "按名称"];
    const index = Number(event.detail.value) || 0;
    this.setData({ sort: values[index] || "distance", sortText: labels[index] || "按距离" });
    this.refreshLocal();
  },

  refreshLocal() {
    const items = this.applyFilters(this.data.allItems || []);
    this.setData({ items, summary: buildSummary(items) });
  },

  modeItems(customerItems, schoolItems) {
    if (this.data.mode === "schools") return schoolItems;
    if (this.data.mode === "visited") return customerItems.filter((item) => item.visited);
    if (this.data.mode === "unvisited") return customerItems.filter((item) => !item.visited);
    return customerItems;
  },

  applyFilters(items) {
    const tagId = String(this.data.tagId || "");
    const groupId = String(this.data.groupId || "");
    const list = items.filter((item) => {
      const matchTag = !tagId || String(item.tagId || "") === tagId || (item.tagIds || []).some((id) => String(id) === tagId);
      const matchGroup = !groupId || String(item.groupId || "") === groupId;
      return matchTag && matchGroup;
    });
    return list.sort((a, b) => {
      if (this.data.sort === "name") return String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN");
      return Number(a.distanceValue || 0) - Number(b.distanceValue || 0);
    });
  },

  open(event) {
    const type = event.currentTarget.dataset.type;
    if (type === "school") {
      const item = this.data.items.find((school) => String(school.id) === String(event.currentTarget.dataset.id));
      if (!item) return;
      navigate("map", {
        schoolName: item.name,
        address: item.addressText,
        latitude: item.latitude,
        longitude: item.longitude
      });
      return;
    }
    navigate("markerDetail", { id: event.currentTarget.dataset.id });
  }
});

function normalizeNearbyItem(item = {}, latitude, longitude, visitedIds) {
  const lat = Number(item.latitude || item.lat || 0);
  const lng = Number(item.longitude || item.lng || 0);
  const distanceValue = Number(item.distance || calcDistance(latitude, longitude, lat, lng));
  const id = item.id || item.markerId || "";
  return {
    ...item,
    id,
    itemType: "marker",
    name: item.name || item.markerName || "未命名标记",
    addressText: item.address || item.locationAddress || "未填写地址",
    distanceValue,
    distanceText: distanceText(distanceValue),
    visited: visitedIds.has(String(id)),
    visitText: visitedIds.has(String(id)) ? "已拜访" : "未跟进",
    groupId: item.groupId || item.group && item.group.id || "",
    tagId: item.tagId || "",
    tagIds: Array.isArray(item.tagIds) ? item.tagIds : []
  };
}

function nearbySchools(options) {
  return filterSchools({ keyword: options.keyword || "" })
    .map((school) => {
      const distanceValue = calcDistance(options.latitude, options.longitude, school.latitude, school.longitude);
      return {
        ...school,
        id: school.id,
        itemType: "school",
        addressText: school.address || school.district || school.province || "学校地址",
        distanceValue,
        distanceText: distanceText(distanceValue),
        visitText: school.stage || "学校",
        tagIds: [],
        groupId: ""
      };
    })
    .filter((school) => school.distanceValue <= Number(options.radius || 3000));
}

function buildVisitedMarkerIds(records) {
  return new Set(records
    .map((record) => record.markerId || record.marker && record.marker.id)
    .filter(Boolean)
    .map(String));
}

function buildSummary(items) {
  return [
    { label: "附近客户", value: items.length },
    { label: "最近距离", value: items.length ? items[0].distanceText : "--" }
  ];
}

function calcDistance(lat1, lng1, lat2, lng2) {
  if (!lat1 || !lng1 || !lat2 || !lng2) return 0;
  const toRad = (value) => value * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(6378137 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function hydrateRouteDistances(items, latitude, longitude) {
  if (!latitude || !longitude || !items.length) return items;
  const rows = items.slice();
  await mapLimit(rows, DISTANCE_CONCURRENCY, async (item, index) => {
    const routeDistance = await fetchDistance(latitude, longitude, item.latitude, item.longitude);
    if (!routeDistance) return;
    rows[index] = {
      ...item,
      distanceValue: routeDistance,
      distanceText: distanceText(routeDistance)
    };
  });
  return rows;
}

async function fetchDistance(originLat, originLon, destLat, destLon) {
  if (!originLat || !originLon || !destLat || !destLon) return 0;
  try {
    const data = await mapApi.distance({
      origin: `${originLon},${originLat}`,
      destination: `${destLon},${destLat}`,
      type: 1
    });
    return extractDistance(data);
  } catch (error) {
    return 0;
  }
}

function extractDistance(data) {
  if (!data) return 0;
  if (Array.isArray(data)) return extractDistance(data[0]);
  if (typeof data !== "object") return Number(data) || 0;
  const sources = [
    data,
    data.route,
    data.result,
    data.results && data.results[0],
    data.paths && data.paths[0],
    data.routes && data.routes[0],
    data.distance
  ].filter(Boolean);
  for (let i = 0; i < sources.length; i += 1) {
    const source = sources[i];
    if (typeof source !== "object") {
      const direct = Number(source);
      if (direct) return direct;
      continue;
    }
    const value = Number(source.distance || source.totalDistance || source.dist);
    if (value) return value;
  }
  return 0;
}

async function mapLimit(items, limit, iterator) {
  const size = Math.max(1, Number(limit) || 1);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await iterator(items[index], index);
    }
  });
  await Promise.all(workers);
}
