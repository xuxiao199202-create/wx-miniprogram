const { clearSession, getToken, getUserInfo, initCloud } = require("./utils/http");

App({
  globalData: {
    token: "",
    user: null,
    location: {
      latitude: 31.2304,
      longitude: 121.4737,
      address: "当前位置"
    }
  },

  onLaunch() {
    initCloud();
    this.globalData.token = getToken();
    this.globalData.user = getUserInfo();
  },

  setSession(session = {}) {
    this.globalData.token = session.accessToken || session.token || session.access_token || session.jwt || this.globalData.token;
    this.globalData.user = session.userInfo || session.user || session.currentUser || session.profile || this.globalData.user;
  },

  clearSession() {
    clearSession();
    this.globalData.token = "";
    this.globalData.user = null;
  }
});
