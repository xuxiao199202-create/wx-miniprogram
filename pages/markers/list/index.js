const { markerApi, pageList } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { navigate } = require("../../../utils/nav");
const TAG_COLORS = ["#2474ff", "#17b57d", "#8d53ff", "#ff8a32", "#ff5d7a", "#00a3a3"];
const FILTER_FETCH_SIZE = 200;
const RELATION_CONCURRENCY = 2;

Page({
  data: {
    loading: true,
    error: "",
    items: [],
    allItems: [],
    groups: [],
    tags: [],
    total: 0,
    pageNum: 1,
    pageSize: 20,
    hasMore: true,
    keyword: "",
    type: "",
    tagId: "",
    groupId: "",
    tagText: "全部标签",
    groupText: "全部分组",
    tagFilterOptions: ["全部标签"],
    groupFilterOptions: ["全部分组"],
    batchMode: false,
    selectedIds: [],
    allSelected: false,
    saving: false,
    headActionText: "批量",
    allSelectedClass: "",
    pageInfoText: ""
  },

  onLoad() {
    this.relationCache = new Map();
  },

  onShow() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const fullFilter = this.hasFullDataFilter();
      const [markers, groups, tags] = await Promise.all([
        fullFilter ? this.loadAllMarkerRows() : this.loadPagedMarkerRows(),
        markerApi.groups().catch(() => []),
        markerApi.tags().catch(() => [])
      ]);
      const markerRows = pageList(markers);
      const relationRows = await this.hydrateMarkerRelations(markerRows);
      const relationMap = new Map(relationRows.map((item) => [String(item.id), item]));
      const selected = new Set(this.data.selectedIds);
      const fullItems = markerRows.map((item) => decorateMarkerListItem({
        ...item,
        typeText: item.typeName || item.type || "地点",
        tagItems: relationMap.get(String(item.id)) ? relationMap.get(String(item.id)).tagItems : normalizeTagItems(item.tags),
        groupText: relationMap.get(String(item.id)) ? relationMap.get(String(item.id)).groupText : normalizeGroupText([], item),
        groupId: relationMap.get(String(item.id)) ? relationMap.get(String(item.id)).groupId : normalizeGroupId([], item)
      }, selected, this.data.batchMode));
      const filteredItems = fullFilter ? this.filterItems(fullItems) : fullItems;
      const total = fullFilter ? filteredItems.length : Number((markers && markers.total) || 0);
      const start = (this.data.pageNum - 1) * this.data.pageSize;
      const items = fullFilter ? filteredItems.slice(start, start + this.data.pageSize) : fullItems;
      const nextSelectedIds = this.data.selectedIds.filter((id) => items.some((item) => String(item.id) === String(id)));
      const allSelected = items.length > 0 && nextSelectedIds.length === items.length;
      this.setData({
        allItems: filteredItems,
        items,
        groups: pageList(groups),
        tags: pageList(tags),
        tagFilterOptions: ["全部标签"].concat(pageList(tags).map((item) => item.name || item.tagName || "标签")),
        groupFilterOptions: ["全部分组"].concat(pageList(groups).map((item) => item.name || item.groupName || "分组")),
        total,
        hasMore: fullFilter ? start + this.data.pageSize < total : (total ? this.data.pageNum * this.data.pageSize < total : items.length === this.data.pageSize),
        selectedIds: nextSelectedIds,
        allSelected,
        allSelectedClass: allSelected ? "active" : "",
        pageInfoText: buildPageInfo(this.data.pageNum, this.data.pageSize, total),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  setKeyword(event) {
    this.setData({ keyword: event.detail.value });
  },

  setTagFilter(event) {
    const index = Number(event.detail.value || 0) - 1;
    const tag = index >= 0 ? this.data.tags[index] : null;
    this.setData({
      tagId: tag ? tag.id : "",
      tagText: tag ? (tag.name || tag.tagName || "全部标签") : "全部标签",
      pageNum: 1,
      selectedIds: []
    });
    this.load();
  },

  setGroupFilter(event) {
    const index = Number(event.detail.value || 0) - 1;
    const group = index >= 0 ? this.data.groups[index] : null;
    this.setData({
      groupId: group ? group.id : "",
      groupText: group ? (group.name || group.groupName || "全部分组") : "全部分组",
      pageNum: 1,
      selectedIds: []
    });
    this.load();
  },

  resetAndLoad() {
    this.setData({ pageNum: 1, selectedIds: [] });
    this.load();
  },

  toggleBatch() {
    const nextBatchMode = !this.data.batchMode;
    this.setData({
      batchMode: nextBatchMode,
      headActionText: nextBatchMode ? "取消" : "批量",
      selectedIds: [],
      allSelected: false,
      allSelectedClass: "",
      items: this.data.items.map((item) => ({ ...item, selected: false, selectedClass: "", selectClass: "", mainClass: nextBatchMode ? "marker-main-offset" : "" }))
    });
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

  open(event) {
    if (this.data.batchMode) {
      this.toggleItem(event);
      return;
    }
    navigate("markerDetail", { id: event.currentTarget.dataset.id });
  },

  go(event) {
    const dataset = event.currentTarget.dataset;
    if ((dataset.route === "markerCreate" || dataset.route === "markerEdit" || dataset.route === "taskCreate") && !requireLogin("该操作需要登录")) return;
    if (dataset.route === "routePlan" && !requireLogin("路线规划需要登录")) return;
    if (dataset.route === "routePlan" && this.data.batchMode) {
      const selectedMap = new Map(this.data.items.map((item) => [String(item.id), item]));
      const points = this.data.selectedIds.map((id) => selectedMap.get(String(id))).filter(Boolean);
      if (!points.length) {
        wx.showToast({ title: "请先选择标记", icon: "none" });
        return;
      }
      wx.setStorageSync("route_plan_seed_points", points.map((item, index) => ({
        id: `marker-${item.id}`,
        markerId: item.id,
        name: item.name || `标记${index + 1}`,
        address: item.address || "",
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
        order: index + 1
      })));
      navigate("routePlan", { seed: "selectedMarkers" });
      return;
    }
    navigate(dataset.route, dataset);
  },

  async removeSelected(event) {
    if (!requireLogin("删除标记需要登录")) return;
    const ids = event.currentTarget.dataset.id ? [event.currentTarget.dataset.id] : this.data.selectedIds;
    if (!ids.length) {
      wx.showToast({ title: "请先选择标记", icon: "none" });
      return;
    }
    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: "确认删除",
        content: `确认删除 ${ids.length} 条标记？`,
        success: (res) => resolve(res.confirm)
      });
    });
    if (!confirmed) return;
    this.setData({ saving: true });
    try {
      await Promise.all(ids.map((id) => markerApi.remove(id)));
      wx.showToast({ title: "标记已删除", icon: "success" });
      this.setData({ selectedIds: [], allSelected: false });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  prevPage() {
    if (this.data.pageNum <= 1) return;
    this.setData({ pageNum: this.data.pageNum - 1 });
    if (this.hasFullDataFilter() && this.data.allItems.length) {
      this.applyLocalPage();
      return;
    }
    this.load();
  },

  nextPage() {
    if (!this.data.hasMore) return;
    this.setData({ pageNum: this.data.pageNum + 1 });
    if (this.hasFullDataFilter() && this.data.allItems.length) {
      this.applyLocalPage();
      return;
    }
    this.load();
  },

  setSelection(selectedIds) {
    const selected = new Set(selectedIds.map(String));
    const allSelected = this.data.items.length > 0 && selectedIds.length === this.data.items.length;
    this.setData({
      selectedIds: selectedIds.map(String),
      allSelected,
      allSelectedClass: allSelected ? "active" : "",
      items: this.data.items.map((item) => {
        const selectedNow = selected.has(String(item.id));
        return { ...item, selected: selectedNow, selectedClass: selectedNow ? "selected" : "", selectClass: selectedNow ? "active" : "" };
      })
    });
  },

  async loadAllMarkerRows() {
    const pageSize = FILTER_FETCH_SIZE;
    let pageNum = 1;
    let rows = [];
    let total = 0;
    do {
      const result = await markerApi.list({
        pageNum,
        pageSize,
        name: this.data.keyword,
        keyword: this.data.keyword,
        type: this.data.type
      }).catch((error) => guestFallback(error, { list: [], total: 0 }));
      const list = pageList(result);
      total = Number((result && result.total) || list.length || 0);
      rows = rows.concat(list);
      if (!list.length) break;
      pageNum += 1;
      if (!total && list.length < pageSize) break;
    } while (rows.length < total || (!total && rows.length % pageSize === 0));
    return { list: rows, total: rows.length };
  },

  async loadPagedMarkerRows() {
    return markerApi.list({
      pageNum: this.data.pageNum,
      pageSize: this.data.pageSize,
      name: this.data.keyword,
      keyword: this.data.keyword,
      type: this.data.type
    }).catch((error) => guestFallback(error, { list: [], total: 0 }));
  },

  hasFullDataFilter() {
    return Boolean(this.data.type || this.data.tagId || this.data.groupId);
  },

  applyLocalPage() {
    const start = (this.data.pageNum - 1) * this.data.pageSize;
    const items = this.data.allItems.slice(start, start + this.data.pageSize);
    const nextSelectedIds = this.data.selectedIds.filter((id) => items.some((item) => String(item.id) === String(id)));
    const allSelected = items.length > 0 && nextSelectedIds.length === items.length;
    this.setData({
      items: items.map((item) => ({ ...item, selected: nextSelectedIds.includes(String(item.id)) })),
      hasMore: start + this.data.pageSize < this.data.total,
      selectedIds: nextSelectedIds,
      allSelected,
      allSelectedClass: allSelected ? "active" : "",
      pageInfoText: buildPageInfo(this.data.pageNum, this.data.pageSize, this.data.total)
    });
  },

  async hydrateMarkerRelations(items) {
    const rows = [];
    await mapLimit(items, RELATION_CONCURRENCY, async (item) => {
      rows.push(await this.getMarkerRelation(item));
    });
    return rows;
  },

  async getMarkerRelation(item) {
    const cacheKey = String(item.id);
    const cached = this.relationCache && this.relationCache.get(cacheKey);
    if (cached) return cached;
    const markerTags = await markerApi.markerTags(item.id).then(pageList).catch(() => []);
    const markerGroups = await markerApi.markerGroups(item.id).then(pageList).catch(() => []);
    const relation = {
      id: item.id,
      tagItems: normalizeTagItems(markerTags.length ? markerTags : item.tags),
      groupText: normalizeGroupText(markerGroups, item),
      groupId: normalizeGroupId(markerGroups, item)
    };
    if (this.relationCache) this.relationCache.set(cacheKey, relation);
    return relation;
  },

  filterItems(items) {
    const tagId = String(this.data.tagId || "");
    const groupId = String(this.data.groupId || "");
    return items.filter((item) => {
      const tagMatched = !tagId || (item.tagItems || []).some((tag) => String(tag.id) === tagId);
      const groupMatched = !groupId || String(item.groupId || item.group && item.group.id || "") === groupId;
      return tagMatched && groupMatched;
    });
  },

  async batchSetTags() {
    if (!requireLogin("批量设置标签需要登录")) return;
    if (!this.data.selectedIds.length) {
      wx.showToast({ title: "请先选择标记", icon: "none" });
      return;
    }
    const menu = ["新建标签后批量添加"].concat(this.data.tags.map((item) => item.name || item.tagName || "标签"));
    wx.showActionSheet({
      itemList: menu,
      success: async (res) => {
        try {
          let tagId = "";
          if (res.tapIndex === 0) {
            const name = await this.promptText("新建标签", "请输入标签名称");
            if (!name) return;
            const colorIndex = await this.chooseTagColor();
            if (colorIndex < 0) return;
            const color = TAG_COLORS[colorIndex];
            const created = await markerApi.createTag({ name, tagName: name, color });
            tagId = created && created.id || created;
          } else {
            const tag = this.data.tags[res.tapIndex - 1];
            if (!tag) return;
            tagId = tag.id;
          }
          this.setData({ saving: true });
          await Promise.all(this.data.selectedIds.map((id) => markerApi.addTag(id, tagId).catch(() => null)));
          this.data.selectedIds.forEach((id) => this.relationCache && this.relationCache.delete(String(id)));
          wx.showToast({ title: "标签已批量添加", icon: "success" });
          this.setData({ selectedIds: [], allSelected: false });
          this.load();
        } catch (error) {
          wx.showToast({ title: error.message || "设置失败", icon: "none" });
        } finally {
          this.setData({ saving: false });
        }
      }
    });
  },

  async manageItemTags(event) {
    if (!requireLogin("管理标签需要登录")) return;
    const markerId = event.currentTarget.dataset.id;
    const marker = this.data.items.find((item) => String(item.id) === String(markerId));
    if (!marker) return;
    try {
      const markerTags = await markerApi.markerTags(markerId).then(pageList).catch(() => []);
      const options = ["新建标签并添加", "移除已有标签"].concat(this.data.tags.map((item) => item.name || item.tagName || "标签"));
      wx.showActionSheet({
        itemList: options,
        success: async (res) => {
          try {
            if (res.tapIndex === 0) {
              const name = await this.promptText("新建标签", "请输入标签名称");
              if (!name) return;
              const colorIndex = await this.chooseTagColor();
              if (colorIndex < 0) return;
              const color = TAG_COLORS[colorIndex];
              const created = await markerApi.createTag({ name, tagName: name, color });
              const tagId = created && created.id || created;
              await markerApi.addTag(markerId, tagId);
            } else if (res.tapIndex === 1) {
              if (!markerTags.length) {
                wx.showToast({ title: "当前没有标签", icon: "none" });
                return;
              }
              const removeIndex = await this.chooseFromList("移除标签", markerTags.map((item) => item.name || item.tagName || "标签"));
              if (removeIndex < 0) return;
              await markerApi.removeTag(markerId, markerTags[removeIndex].id);
            } else {
              const tag = this.data.tags[res.tapIndex - 2];
              if (!tag) return;
              await markerApi.addTag(markerId, tag.id);
            }
            this.relationCache && this.relationCache.delete(String(markerId));
            wx.showToast({ title: "标签已更新", icon: "success" });
            this.load();
          } catch (error) {
            wx.showToast({ title: error.message || "操作失败", icon: "none" });
          }
        }
      });
    } catch (error) {
      wx.showToast({ title: error.message || "加载失败", icon: "none" });
    }
  },

  async manageItemGroup(event) {
    if (!requireLogin("管理分组需要登录")) return;
    const markerId = event.currentTarget.dataset.id;
    try {
      const currentGroups = await markerApi.markerGroups(markerId).then(pageList).catch(() => []);
      const options = ["新建分组并设置", "清空分组"].concat(this.data.groups.map((item) => item.name || item.groupName || "分组"));
      wx.showActionSheet({
        itemList: options,
        success: async (res) => {
          try {
            if (res.tapIndex === 0) {
              const name = await this.promptText("新建分组", "请输入分组名称");
              if (!name) return;
              const created = await markerApi.createGroup({ name, groupName: name });
              const groupId = created && created.id || created;
              await Promise.all(currentGroups.map((group) => markerApi.removeGroup(markerId, group.id).catch(() => null)));
              await markerApi.addGroup(markerId, groupId);
            } else if (res.tapIndex === 1) {
              await Promise.all(currentGroups.map((group) => markerApi.removeGroup(markerId, group.id).catch(() => null)));
            } else {
              const group = this.data.groups[res.tapIndex - 2];
              if (!group) return;
              await Promise.all(currentGroups
                .filter((item) => String(item.id) !== String(group.id))
                .map((item) => markerApi.removeGroup(markerId, item.id).catch(() => null)));
              await markerApi.addGroup(markerId, group.id);
            }
            this.relationCache && this.relationCache.delete(String(markerId));
            wx.showToast({ title: "分组已更新", icon: "success" });
            this.load();
          } catch (error) {
            wx.showToast({ title: error.message || "操作失败", icon: "none" });
          }
        }
      });
    } catch (error) {
      wx.showToast({ title: error.message || "加载失败", icon: "none" });
    }
  },

  async batchSetGroup() {
    if (!requireLogin("批量设置分组需要登录")) return;
    if (!this.data.selectedIds.length) {
      wx.showToast({ title: "请先选择标记", icon: "none" });
      return;
    }
    const menu = ["新建分组后批量设置"].concat(this.data.groups.map((item) => item.name || item.groupName || "分组"));
    wx.showActionSheet({
      itemList: menu,
      success: async (res) => {
        try {
          let groupId = "";
          if (res.tapIndex === 0) {
            const name = await this.promptText("新建分组", "请输入分组名称");
            if (!name) return;
            const created = await markerApi.createGroup({ name, groupName: name });
            groupId = created && created.id || created;
          } else {
            const group = this.data.groups[res.tapIndex - 1];
            if (!group) return;
            groupId = group.id;
          }
          this.setData({ saving: true });
          await Promise.all(this.data.selectedIds.map(async (id) => {
            const currentGroups = await markerApi.markerGroups(id).then(pageList).catch(() => []);
            await Promise.all(currentGroups
              .filter((group) => String(group.id) !== String(groupId))
              .map((group) => markerApi.removeGroup(id, group.id).catch(() => null)));
            await markerApi.addGroup(id, groupId).catch(() => null);
          }));
          this.data.selectedIds.forEach((id) => this.relationCache && this.relationCache.delete(String(id)));
          wx.showToast({ title: "分组已批量设置", icon: "success" });
          this.setData({ selectedIds: [], allSelected: false });
          this.load();
        } catch (error) {
          wx.showToast({ title: error.message || "设置失败", icon: "none" });
        } finally {
          this.setData({ saving: false });
        }
      }
    });
  },

  promptText(title, placeholder) {
    return new Promise((resolve) => {
      wx.showModal({
        title,
        editable: true,
        placeholderText: placeholder,
        success: (res) => {
          if (!res.confirm) {
            resolve("");
            return;
          }
          resolve(String(res.content || "").trim());
        }
      });
    });
  },

  chooseFromList(title, itemList) {
    return new Promise((resolve) => {
      wx.showActionSheet({
        alertText: title,
        itemList,
        success: (res) => resolve(res.tapIndex),
        fail: () => resolve(-1)
      });
    });
  },

  chooseTagColor() {
    return new Promise((resolve) => {
      wx.showActionSheet({
        alertText: "选择标签颜色",
        itemList: ["科技蓝", "薄荷绿", "星云紫", "活力橙", "玫红", "青玉"],
        success: (res) => resolve(res.tapIndex),
        fail: () => resolve(-1)
      });
    });
  }
});

function normalizeTagItems(tags) {
  const list = Array.isArray(tags) ? tags : typeof tags === "string" && tags ? tags.split(/[、,，]/).filter(Boolean) : [];
  return list.map((tag, index) => {
    const name = typeof tag === "string" ? tag : tag && (tag.name || tag.tagName || tag.label) || "";
    const color = typeof tag === "object" && tag && tag.color ? tag.color : TAG_COLORS[index % TAG_COLORS.length];
    return {
      id: tag && tag.id || `tag-${index}`,
      name,
      color
    };
  }).filter((tag) => tag.name);
}

function decorateMarkerListItem(item, selected, batchMode) {
  const selectedNow = selected.has(String(item.id));
  return {
    ...item,
    selected: selectedNow,
    selectedClass: selectedNow ? "selected" : "",
    selectClass: selectedNow ? "active" : "",
    mainClass: batchMode ? "marker-main-offset" : "",
    addressText: item.address || item.typeName || "未填写地址"
  };
}

function buildPageInfo(pageNum, pageSize, total) {
  return `第 ${pageNum} 页，每页 ${pageSize} 条${total ? `，共 ${total} 条` : ""}`;
}

function normalizeGroupText(groups, item) {
  if (Array.isArray(groups) && groups.length) {
    const first = groups[0] || {};
    return first.name || first.groupName || first.label || "";
  }
  if (item && typeof item.group === "object" && item.group) {
    return item.group.name || item.group.groupName || item.group.label || "";
  }
  return item && (item.groupName || item.group || "") || "";
}

function normalizeGroupId(groups, item) {
  if (Array.isArray(groups) && groups.length) {
    const first = groups[0] || {};
    return first.id || "";
  }
  if (item && typeof item.group === "object" && item.group) {
    return item.group.id || "";
  }
  return item && (item.groupId || "") || "";
}

async function mapLimit(items, limit, iterator) {
  const size = Math.max(1, Number(limit) || 1);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (cursor < items.length) {
      const current = items[cursor];
      cursor += 1;
      await iterator(current);
    }
  });
  await Promise.all(workers);
}
