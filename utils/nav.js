const tabPages = new Set([
  "/pages/home/index",
  "/pages/map/index/index",
  "/pages/tasks/list/index",
  "/pages/routes/list/index",
  "/pages/profile/index/index"
]);

const pageMap = {
  home: "/pages/home/index",
  login: "/pages/login/index",
  map: "/pages/map/index/index",
  markerList: "/pages/markers/list/index",
  markerCreate: "/pages/markers/edit/index",
  markerEdit: "/pages/markers/edit/index",
  markerDetail: "/pages/markers/detail/index",
  tasks: "/pages/tasks/list/index",
  taskCreate: "/pages/tasks/edit/index",
  taskEdit: "/pages/tasks/edit/index",
  taskDetail: "/pages/tasks/detail/index",
  checkin: "/pages/checkin/index/index",
  checkinRecords: "/pages/checkin/records/index",
  routes: "/pages/routes/list/index",
  routeCreate: "/pages/routes/edit/index",
  routeEdit: "/pages/routes/edit/index",
  routePlan: "/pages/routes/plan/index",
  routeDetail: "/pages/routes/detail/index",
  profile: "/pages/profile/index/index",
  settings: "/pages/settings/index/index",
  reports: "/pages/reports/index/index",
  tagManager: "/pages/markers/tags/index",
  groupManager: "/pages/markers/groups/index",
  nearbyWorkbench: "/packageContent/pages/markers/nearby/index",
  taskAssign: "/pages/tasks/assign/index",
  checkinDetail: "/pages/checkin/detail/index",
  attendance: "/pages/attendance/index/index",
  teams: "/pages/teams/index/index",
  schools: "/packageContent/pages/schools/index/index",
  schoolMap: "/packageContent/pages/schools/map/index",
  honor: "/packageContent/pages/honor/index/index",
  dailyQuote: "/packageContent/pages/daily-quote/index/index",
  track: "/pages/track/index/index",
  trackDetail: "/pages/track/detail/index",
  help: "/pages/help/index/index",
  about: "/pages/about/index/index"
};

function buildUrl(path, params = {}) {
  const query = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== "")
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
    .join("&");
  return query ? `${path}?${query}` : path;
}

function navigate(route, params = {}) {
  const path = pageMap[route] || route;
  const url = buildUrl(path, params);
  if (tabPages.has(path)) {
    wx.switchTab({ url: path });
    return;
  }
  wx.navigateTo({ url });
}

function redirect(route, params = {}) {
  const path = pageMap[route] || route;
  wx.redirectTo({ url: buildUrl(path, params) });
}

function back(fallback = "home") {
  const pages = getCurrentPages();
  if (pages.length > 1) {
    wx.navigateBack();
    return;
  }
  navigate(fallback);
}

module.exports = {
  back,
  navigate,
  redirect
};
