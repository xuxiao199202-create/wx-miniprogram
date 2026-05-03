const { pageList, reportApi } = require("../../../utils/api");
const { guestFallback } = require("../../../utils/auth-guard");
const { percent, valueOrDash } = require("../../../utils/format");

Page({
  data: {
    loading: true,
    error: "",
    period: "week",
    periodText: "本周",
    periodOptions: ["今日", "本周", "本月"],
    rankingDimension: "task",
    rankingText: "任务排行",
    rankingOptions: ["任务排行", "拜访排行", "标记排行"],
    overview: {},
    cards: [],
    taskDistribution: [],
    ranking: [],
    taskStats: [],
    markerStats: [],
    checkinStats: [],
    trackStats: {},
    trendCards: []
  },

  onLoad() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const [overview, taskStats, markerStats, checkinStats, trackStats, ranking] = await Promise.all([
        reportApi.overview().catch((error) => guestFallback(error, {})),
        reportApi.taskStats({ type: this.data.period }).catch(() => []),
        reportApi.markerStats({ type: this.data.period }).catch(() => []),
        reportApi.checkinStats({ type: this.data.period }).catch(() => []),
        reportApi.trackStats({ type: this.data.period }).catch(() => ({})),
        reportApi.userRanking({ dimension: this.data.rankingDimension, topN: 10 }).catch(() => [])
      ]);
      const taskRows = normalizeStatRows(taskStats);
      const markerRows = normalizeStatRows(markerStats);
      const checkinRows = normalizeStatRows(checkinStats);
      this.setData({
        overview: overview || {},
        cards: [
          { label: "标记总数", value: valueOrDash(overview && overview.totalMarkers) },
          { label: "任务总数", value: valueOrDash(overview && overview.totalTasks) },
          { label: "今日打卡", value: valueOrDash(overview && overview.todayCheckins) },
          { label: "完成率", value: percent(overview && overview.taskCompletionRate) }
        ],
        taskDistribution: normalizeDistributionRows(overview && overview.taskStatusDistribution),
        taskStats: taskRows,
        markerStats: markerRows,
        checkinStats: checkinRows,
        trackStats: trackStats || {},
        trendCards: [
          { label: "任务趋势", value: sumValues(taskRows), desc: this.data.periodText },
          { label: "标记新增", value: sumValues(markerRows), desc: this.data.periodText },
          { label: "拜访趋势", value: sumValues(checkinRows), desc: this.data.periodText },
          { label: "轨迹里程", value: valueOrDash(trackStats && (trackStats.totalDistanceKm || trackStats.totalDistance)), desc: this.data.periodText }
        ],
        ranking: normalizeRankingRows(ranking),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  setPeriod(event) {
    const index = Number(event.detail.value || 1);
    const periods = ["day", "week", "month"];
    this.setData({
      period: periods[index] || "week",
      periodText: this.data.periodOptions[index] || "本周"
    });
    this.load();
  },

  setRanking(event) {
    const index = Number(event.detail.value || 0);
    const values = ["task", "checkin", "marker"];
    this.setData({
      rankingDimension: values[index] || "task",
      rankingText: this.data.rankingOptions[index] || "任务排行"
    });
    this.load();
  }
});

function normalizeStatRows(data) {
  const list = Array.isArray(data) ? data :
    Array.isArray(data && data.dailyStats) ? data.dailyStats :
      Array.isArray(data && data.weeklyTaskTrend) ? data.weeklyTaskTrend :
        Array.isArray(data && data.checkinTrend) ? data.checkinTrend :
          Array.isArray(data && data.list) ? data.list :
            Array.isArray(data && data.records) ? data.records : objectStatsToRows(data);
  return list.map((item, index) => ({
    label: item.date || item.day || item.name || item.label || `第${index + 1}项`,
    value: Number(item.count || item.value || item.total || item.num || 0)
  }));
}

function objectStatsToRows(data) {
  if (!data || typeof data !== "object") return [];
  const counts = data.statusCounts || data.typeCounts || data.priorityCounts || data.typeDistribution;
  if (!counts || typeof counts !== "object") return [];
  return Object.keys(counts).map((key) => ({ label: key, value: counts[key] }));
}

function sumValues(rows) {
  return rows.reduce((sum, item) => sum + Number(item.value || 0), 0);
}

function normalizeRankingRows(data) {
  const list = Array.isArray(data) ? data : Array.isArray(data && data.userStats) ? data.userStats : pageList(data);
  return list.map((item, index) => ({
    ...item,
    id: item.userId || item.id || `rank-${index}`,
    nameText: item.userName || item.name || item.realName || "未命名成员",
    valueText: item.completedTasks || item.visitCount || item.assigned || item.count || item.total || 0
  }));
}

function normalizeDistributionRows(data) {
  return pageList(data).map((item, index) => ({
    ...item,
    id: item.status || item.id || `dist-${index}`,
    labelText: item.statusName || item.name || item.label || "未知状态",
    countText: item.count || item.total || item.value || 0
  }));
}
