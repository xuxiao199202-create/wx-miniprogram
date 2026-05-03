const CLOUD_ENV_ID = "cloudbase-8g2qutu953f08841";
const CLOUD_SERVICE_NAME = "waiqing-server";
const API_BASE_URL = "https://waiqing-server-251504-4-1253900047.sh.run.tcloudbase.com";

const TOKEN_KEY = "waiqing_token";
const REFRESH_TOKEN_KEY = "waiqing_refresh_token";
const USER_INFO_KEY = "waiqing_user_info";
const LEGACY_TOKEN_KEY = "waiqing_access_token";
let cloudInited = false;

class ApiError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

function getToken() {
  return wx.getStorageSync(TOKEN_KEY) || wx.getStorageSync(LEGACY_TOKEN_KEY) || "";
}

function getUserInfo() {
  const raw = wx.getStorageSync(USER_INFO_KEY);
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

function getSessionToken(session = {}) {
  return session.accessToken || session.token || session.access_token || session.jwt || "";
}

function getSessionRefreshToken(session = {}) {
  return session.refreshToken || session.refresh_token || "";
}

function getSessionUserInfo(session = {}) {
  return session.userInfo || session.user || session.currentUser || session.profile || null;
}

function saveUserInfo(userInfo) {
  if (!userInfo) return;
  wx.setStorageSync(USER_INFO_KEY, JSON.stringify(userInfo));
  const app = typeof getApp === "function" ? getApp() : null;
  if (app && app.globalData) {
    app.globalData.user = userInfo;
  }
}

function saveSession(session = {}) {
  const token = getSessionToken(session);
  const refreshToken = getSessionRefreshToken(session);
  const userInfo = getSessionUserInfo(session);
  if (token) wx.setStorageSync(TOKEN_KEY, token);
  if (refreshToken) wx.setStorageSync(REFRESH_TOKEN_KEY, refreshToken);
  if (userInfo) saveUserInfo(userInfo);
  wx.removeStorageSync(LEGACY_TOKEN_KEY);
}

function clearSession() {
  wx.removeStorageSync(TOKEN_KEY);
  wx.removeStorageSync(REFRESH_TOKEN_KEY);
  wx.removeStorageSync(USER_INFO_KEY);
  wx.removeStorageSync(LEGACY_TOKEN_KEY);
  const app = typeof getApp === "function" ? getApp() : null;
  if (app && app.globalData) {
    app.globalData.token = "";
    app.globalData.user = null;
  }
}

function initCloud() {
  if (cloudInited || !wx.cloud || !wx.cloud.init) return;
  wx.cloud.init({
    env: CLOUD_ENV_ID,
    traceUser: true
  });
  cloudInited = true;
}

function buildQuery(params = {}) {
  const pairs = [];
  Object.keys(params).forEach((key) => {
    const value = params[key];
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value)) {
      value.forEach((item) => pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(item)}`));
      return;
    }
    if (typeof value === "object") {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(JSON.stringify(value))}`);
      return;
    }
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  });
  return pairs.length ? `?${pairs.join("&")}` : "";
}

function request(path, options = {}) {
  initCloud();
  const token = getToken();
  const method = options.method || "GET";
  const header = {
    Accept: "application/json",
    "X-WX-SERVICE": CLOUD_SERVICE_NAME,
    "App-Version": "1.0.0",
    "Device-Type": "WechatMiniProgram",
    Timestamp: String(Date.now()),
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  return new Promise((resolve, reject) => {
    const handleSuccess = (res) => {
      const statusCode = res.statusCode || res.status || 200;
      const payload = parsePayload(res.data);
      if (statusCode < 200 || statusCode >= 300) {
        const message = (payload && (payload.message || payload.error)) || `请求失败：${statusCode}`;
        if (statusCode === 401 || statusCode === 403) {
          clearSession();
        }
        reject(new ApiError(message, statusCode, payload));
        return;
      }
      if (payload && typeof payload === "object" && "code" in payload && payload.code !== 200 && payload.code !== 0) {
        if (payload.code === 401 || payload.code === 403) {
          clearSession();
        }
        reject(new ApiError(payload.message || "业务请求失败", statusCode, payload));
        return;
      }
      if (payload && typeof payload === "object" && "data" in payload) {
        resolve(payload.data);
        return;
      }
      resolve(payload);
    };

    const handleFail = (error) => {
      reject(new ApiError(error.errMsg || error.message || "网络请求失败", 0, error));
    };

    if (wx.cloud && wx.cloud.callContainer) {
      wx.cloud.callContainer({
        config: {
          env: CLOUD_ENV_ID
        },
        path,
        method,
        header,
        data: options.body || undefined,
        timeout: options.timeout || 15000,
        success: handleSuccess,
        fail: handleFail
      });
      return;
    }

    wx.request({
      url: `${API_BASE_URL}${path}`,
      method,
      header,
      data: options.body || undefined,
      timeout: options.timeout || 15000,
      success: handleSuccess,
      fail: handleFail
    });
  });
}

function parsePayload(payload) {
  if (typeof payload !== "string") return payload;
  const text = payload.trim();
  if (!text || !/^[{[]/.test(text)) return payload;
  try {
    return JSON.parse(text);
  } catch (error) {
    return payload;
  }
}

function pageList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data && data.list)) return data.list;
  if (Array.isArray(data && data.records)) return data.records;
  if (Array.isArray(data && data.rows)) return data.rows;
  if (Array.isArray(data && data.items)) return data.items;
  if (Array.isArray(data && data.data)) return data.data;
  return [];
}

module.exports = {
  API_BASE_URL,
  ApiError,
  buildQuery,
  clearSession,
  CLOUD_ENV_ID,
  CLOUD_SERVICE_NAME,
  getToken,
  getUserInfo,
  initCloud,
  pageList,
  request,
  saveSession,
  saveUserInfo
};
