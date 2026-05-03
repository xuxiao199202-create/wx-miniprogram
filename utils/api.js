const { buildQuery, clearSession, pageList, request, saveSession } = require("./http");

function todayRange() {
  const today = new Date();
  const end = today.toISOString().slice(0, 10);
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 6);
  return { startDate: startDate.toISOString().slice(0, 10), endDate: end };
}

const authApi = {
  async login(credentials) {
    const data = await request("/api/v1/auth/login", { method: "POST", body: credentials });
    saveSession(data);
    return data;
  },
  async logout() {
    try {
      await request("/api/v1/auth/logout", { method: "POST" });
    } finally {
      clearSession();
    }
  },
  register: (payload) => request("/api/v1/auth/register", { method: "POST", body: payload })
};

const userApi = {
  info: () => request("/api/v1/user/info"),
  list: (params = {}) => request(`/api/v1/user/list${buildQuery({ pageNum: 1, pageSize: 50, ...params })}`),
  update: (payload) => request("/api/v1/user/update", { method: "PUT", body: payload }),
  password: (payload) => request("/api/v1/user/password", { method: "PUT", body: payload })
};

const reportApi = {
  overview: (params = {}) => request(`/api/v1/report/dashboard/overview${buildQuery({ request: { ...todayRange(), ...params } })}`),
  taskStats: (params = {}) => request(`/api/v1/report/statistics/task${buildQuery({ type: "week", ...params })}`),
  markerStats: (params = {}) => request(`/api/v1/report/statistics/marker${buildQuery({ type: "week", ...params })}`),
  checkinStats: (params = {}) => request(`/api/v1/report/statistics/checkin${buildQuery({ type: "week", ...params })}`),
  trackStats: (params = {}) => request(`/api/v1/report/statistics/track${buildQuery({ type: "week", ...params })}`),
  userRanking: (params = {}) => request(`/api/v1/report/ranking/users${buildQuery({ dimension: "task", topN: 10, ...params })}`)
};

const markerApi = {
  list: (params = {}) => request(`/api/v1/marker/list${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  nearby: (params) => request(`/api/v1/marker/nearby${buildQuery(params)}`),
  detail: (id) => request(`/api/v1/marker/detail/${id}`),
  create: (payload) => request("/api/v1/marker/create", { method: "POST", body: payload }),
  import: (payload) => request("/api/v1/marker/import", { method: "POST", body: payload }),
  update: (payload) => request("/api/v1/marker/update", { method: "PUT", body: payload }),
  remove: (id) => request(`/api/v1/marker/delete/${id}`, { method: "DELETE" }),
  tags: () => request("/api/v1/marker-tag/list"),
  groups: () => request("/api/v1/marker-group/list"),
  markerTags: (markerId) => request(`/api/v1/marker-tag/marker/${markerId}`),
  markerGroups: (markerId) => request(`/api/v1/marker-group/marker/${markerId}`),
  createTag: (payload) => request("/api/v1/marker-tag/create", { method: "POST", body: payload }),
  updateTag: (payload) => request("/api/v1/marker-tag/update", { method: "PUT", body: payload }),
  addTag: (markerId, tagId) => request(`/api/v1/marker-tag/add-to-marker${buildQuery({ markerId, tagId })}`, { method: "POST" }),
  removeTag: (markerId, tagId) => request(`/api/v1/marker-tag/remove-from-marker${buildQuery({ markerId, tagId })}`, { method: "POST" }),
  createGroup: (payload) => request("/api/v1/marker-group/create", { method: "POST", body: payload }),
  updateGroup: (payload) => request("/api/v1/marker-group/update", { method: "PUT", body: payload }),
  addGroup: (markerId, groupId) => request(`/api/v1/marker-group/add-marker${buildQuery({ markerId, groupId })}`, { method: "POST" }),
  removeGroup: (markerId, groupId) => request(`/api/v1/marker-group/remove-marker${buildQuery({ markerId, groupId })}`, { method: "POST" }),
  deleteTag: (id) => request(`/api/v1/marker-tag/delete/${id}`, { method: "DELETE" }),
  deleteGroup: (id) => request(`/api/v1/marker-group/delete/${id}`, { method: "DELETE" })
};

const taskApi = {
  list: (params = {}) => request(`/api/v1/task/list${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  detail: (id) => request(`/api/v1/task/detail/${id}`),
  create: (payload) => request("/api/v1/task/create", { method: "POST", body: payload }),
  update: (payload) => request("/api/v1/task/update", { method: "PUT", body: payload }),
  assign: (payload) => request("/api/v1/task/assign", { method: "POST", body: payload }),
  handle: (taskId, payload) => request(`/api/v1/task/handle/${taskId}`, { method: "PUT", body: payload }),
  complete: (taskId, payload) => request(`/api/v1/task/complete/${taskId}`, { method: "PUT", body: payload }),
  remove: (id) => request(`/api/v1/task/delete/${id}`, { method: "DELETE" })
};

const checkinApi = {
  today: () => request("/api/v1/checkin/today-statistics"),
  list: (params = {}) => request(`/api/v1/checkin/list${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  records: (params = {}) => request(`/api/v1/checkin/list${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  detail: (id) => request(`/api/v1/checkin/detail/${id}`),
  signin: (payload) => request("/api/v1/checkin/signin", { method: "POST", body: payload }),
  signout: (payload) => request("/api/v1/checkin/signout", { method: "POST", body: payload }),
  visit: (payload) => request("/api/v1/checkin/visit", { method: "POST", body: payload })
};

const routeApi = {
  mine: (params = {}) => request(`/api/v1/route/my-routes${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  list: (params = {}) => request(`/api/v1/route/list${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  detail: (id) => request(`/api/v1/route/detail/${id}`),
  save: (payload) => request("/api/v1/route/save", { method: "POST", body: normalizeRoutePayload(payload) }),
  optimize: (payload) => request("/api/v1/route/optimize", { method: "POST", body: payload }),
  updateStatus: (id, status) => request(`/api/v1/route/update-status/${id}${buildQuery({ status })}`, { method: "PUT" }),
  remove: (id) => request(`/api/v1/route/delete/${id}`, { method: "DELETE" })
};

const teamApi = {
  list: (params = {}) => request(`/api/v1/team/list${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  mine: (params = {}) => request(`/api/v1/team/my-teams${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  detail: (id) => request(`/api/v1/team/detail/${id}`),
  members: (teamId) => request(teamId ? `/api/v1/team/members/${teamId}` : "/api/v1/team/members"),
  create: (payload) => request("/api/v1/team/create", { method: "POST", body: normalizeTeamPayload(payload, false) }),
  update: (payload) => request("/api/v1/team/update", { method: "PUT", body: normalizeTeamPayload(payload, true) }),
  addMembers: (payload) => request("/api/v1/team/member/add", { method: "POST", body: normalizeTeamMemberAddPayload(payload) }),
  updateMemberRole: (payload) => request("/api/v1/team/member/role", { method: "PUT", body: normalizeTeamMemberRolePayload(payload) }),
  removeMember: (teamId, userId) => request(`/api/v1/team/member/remove${buildQuery({ teamId, userId })}`, { method: "DELETE" }),
  remove: (id) => request(`/api/v1/team/delete/${id}`, { method: "DELETE" })
};

const attendanceApi = {
  areas: (params = {}) => request(`/api/v1/attendance/area/list${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  activeAreas: () => request("/api/v1/attendance/areas/active"),
  detail: (id) => request(`/api/v1/attendance/area/detail/${id}`),
  create: (payload) => request("/api/v1/attendance/area/create", { method: "POST", body: payload }),
  update: (payload) => request("/api/v1/attendance/area/update", { method: "PUT", body: payload }),
  check: (payload) => request("/api/v1/attendance/check", { method: "POST", body: normalizeAttendanceCheckPayload(payload) }),
  status: (userId) => request(`/api/v1/attendance/check/status/${userId}`),
  remove: (id) => request(`/api/v1/attendance/area/delete/${id}`, { method: "DELETE" })
};

const mapApi = {
  ipLocation: (ip) => request(`/api/v1/map/ip-location${buildQuery({ ip })}`),
  regeo: (params) => request(`/api/v1/map/regeo${buildQuery(params)}`),
  geo: (params) => request(`/api/v1/map/geo${buildQuery(params)}`),
  poi: (params) => request(`/api/v1/map/poi/search${buildQuery({ pageNum: 1, pageSize: 20, ...params })}`),
  around: (params) => request(`/api/v1/map/poi/around${buildQuery(params)}`),
  distance: (params) => request(`/api/v1/map/distance${buildQuery(normalizeDistanceParams(params))}`),
  driving: (params) => request(`/api/v1/map/direction/driving${buildQuery(params)}`),
  direction: async (params, routeType = 1) => {
    const mode = typeToMode(routeType);
    const endpoints = mode === "riding" ? ["riding", "bicycling"] : mode === "transit" ? ["transit", "driving"] : [mode];
    let lastError;
    for (let i = 0; i < endpoints.length; i += 1) {
      try {
        const endpointMode = endpoints[i];
        return await request(`/api/v1/map/direction/${endpointMode}${buildQuery({ ...params, mode: endpointMode, travelMode: endpointMode })}`);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }
};

const trackApi = {
  list: (params = {}) => request(`/api/v1/track/list${buildQuery({ request: { pageNum: 1, pageSize: 20, ...params } })}`),
  latest: (userId) => request(`/api/v1/track/latest${buildQuery({ userId })}`),
  detail: (id) => request(`/api/v1/track/detail/${id}`),
  statistics: (userId) => request(`/api/v1/track/statistics/${userId}`),
  upload: (tracks) => request("/api/v1/track/upload", { method: "POST", body: { tracks: normalizeTrackPoints(tracks) } }),
  remove: (id) => request(`/api/v1/track/delete/${id}`, { method: "DELETE" })
};

function normalizeTeamMemberAddPayload(payload = {}) {
  const userIds = Array.isArray(payload.userIds) ? payload.userIds : Array.isArray(payload.memberIds) ? payload.memberIds : [payload.userId || payload.memberId];
  return {
    teamId: Number(payload.teamId),
    userIds: userIds.map(Number).filter(Boolean)
  };
}

function normalizeTeamPayload(payload = {}, isUpdate) {
  const body = {
    name: payload.name || payload.teamName,
    description: payload.description || ""
  };
  if (isUpdate) {
    body.id = Number(payload.id);
    if (payload.status !== undefined && payload.status !== "") body.status = Number(payload.status);
  } else if (payload.leaderId) {
    body.leaderId = Number(payload.leaderId);
  }
  Object.keys(body).forEach((key) => {
    if (body[key] === undefined || body[key] === null || body[key] === "") delete body[key];
  });
  return body;
}

function normalizeTeamMemberRolePayload(payload = {}) {
  return {
    teamId: Number(payload.teamId),
    userId: Number(payload.userId || payload.memberId),
    role: normalizeRoleValue(payload.role)
  };
}

function normalizeRoleValue(role) {
  if (typeof role === "number") return role;
  const roleText = String(role || "").toLowerCase();
  if (roleText === "leader" || roleText === "owner") return 3;
  if (roleText === "admin" || roleText === "manager") return 2;
  return 1;
}

function normalizeAttendanceCheckPayload(payload = {}) {
  const app = typeof getApp === "function" ? getApp() : null;
  const user = app && app.globalData && app.globalData.user || {};
  return {
    userId: Number(payload.userId || user.id || user.userId),
    latitude: Number(payload.latitude),
    longitude: Number(payload.longitude),
    checkTime: payload.checkTime || new Date().toISOString()
  };
}

function normalizeDistanceParams(params = {}) {
  const origin = params.origin || formatDistanceLocation(params.originLatitude || params.fromLatitude || params.latitude, params.originLongitude || params.fromLongitude || params.longitude);
  const destination = params.destination || formatDistanceLocation(params.destLatitude || params.toLatitude || params.targetLatitude, params.destLongitude || params.toLongitude || params.targetLongitude);
  return {
    origin,
    destination,
    type: Number(params.type || params.routeType || 1)
  };
}

function formatDistanceLocation(latitude, longitude) {
  if (latitude === undefined || longitude === undefined) return "";
  return `${longitude},${latitude}`;
}

function normalizeTrackPoints(tracks = []) {
  const list = Array.isArray(tracks) ? tracks : [tracks];
  return list.map((point) => ({
    latitude: Number(point.latitude),
    longitude: Number(point.longitude),
    speed: Number(point.speed || 0),
    accuracy: Number(point.accuracy || 0),
    altitude: Number(point.altitude || 0),
    bearing: Number(point.bearing || point.direction || 0),
    trackTime: point.trackTime || point.createTime || point.time || new Date().toISOString(),
    deviceId: point.deviceId || "wechat-miniprogram"
  })).filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
}

function normalizeRoutePayload(payload = {}) {
  return {
    ...payload,
    routeName: payload.routeName || payload.name,
    name: payload.name || payload.routeName,
    routeType: payload.routeType || modeToType(payload.travelMode),
    travelMode: payload.travelMode || typeToMode(payload.routeType)
  };
}

function modeToType(mode) {
  return { driving: 1, walking: 2, riding: 3, transit: 4 }[mode] || 1;
}

function typeToMode(type) {
  return { 1: "driving", 2: "walking", 3: "riding", 4: "transit" }[type] || "driving";
}

module.exports = {
  attendanceApi,
  authApi,
  checkinApi,
  mapApi,
  markerApi,
  pageList,
  reportApi,
  routeApi,
  taskApi,
  teamApi,
  trackApi,
  userApi
};
