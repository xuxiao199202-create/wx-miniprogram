const { checkinApi, pageList } = require("../../../utils/api");
const { guestFallback } = require("../../../utils/auth-guard");
const { dateText } = require("../../../utils/format");
const { navigate } = require("../../../utils/nav");

Page({
  data: {
    loading: true,
    error: "",
    records: [],
    pageNum: 1,
    pageSize: 20,
    hasMore: true,
    pageInfoText: "第 1 页"
  },

  onLoad() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const data = await checkinApi.records({ pageNum: this.data.pageNum, pageSize: this.data.pageSize }).catch((error) => guestFallback(error, { list: [], total: 0 }));
      const records = pageList(data).map((record) => normalizeRecord(record));
      const total = Number((data && data.total) || 0);
      this.setData({
        records,
        hasMore: total ? this.data.pageNum * this.data.pageSize < total : records.length === this.data.pageSize,
        pageInfoText: `第 ${this.data.pageNum} 页`,
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  prevPage() {
    if (this.data.pageNum <= 1) return;
    this.setData({ pageNum: this.data.pageNum - 1 });
    this.load();
  },

  nextPage() {
    if (!this.data.hasMore) return;
    this.setData({ pageNum: this.data.pageNum + 1 });
    this.load();
  },

  open(event) {
    navigate("checkinDetail", { id: event.currentTarget.dataset.id });
  }
});

function normalizeRecord(record = {}) {
  return {
    ...record,
    timeText: dateText(record.createTime),
    typeText: record.typeName || "记录",
    remarkText: record.remark || "--",
    addressText: record.locationAddress ||
      record.formattedAddress ||
      record.formatted_address ||
      record.checkinAddress ||
      record.address ||
      record.locationName ||
      record.markerAddress ||
      record.markerName ||
      "--"
  };
}
