const { getToken } = require("./http");
const { navigate } = require("./nav");

function isLoggedIn() {
  const app = getApp();
  return Boolean(getToken() || app && app.globalData && app.globalData.token);
}

function requireLogin(actionText = "该操作需要登录") {
  if (isLoggedIn()) return true;
  wx.showModal({
    title: "需要登录",
    content: `${actionText}，请先登录后继续。`,
    confirmText: "去登录",
    cancelText: "先浏览",
    success: (res) => {
      if (res.confirm) navigate("login");
    }
  });
  return false;
}

function guestFallback(error, fallback) {
  const status = Number(error && error.status);
  const code = Number(error && error.payload && error.payload.code);
  if (status === 401 || status === 403 || code === 401 || code === 403) return fallback;
  throw error;
}

module.exports = {
  guestFallback,
  isLoggedIn,
  requireLogin
};
