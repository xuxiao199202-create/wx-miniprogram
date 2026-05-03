const { authApi } = require("../../utils/api");

Page({
  data: {
    username: "",
    password: "",
    saving: false,
    submitText: "登录"
  },

  onLoad() {
    if (getApp().globalData.token) {
      wx.switchTab({ url: "/pages/home/index" });
    }
  },

  setField(event) {
    this.setData({ [event.currentTarget.dataset.field]: event.detail.value });
  },

  async submit() {
    const { username, password, saving } = this.data;
    if (saving) return;
    if (!username || !password) {
      wx.showToast({ title: "请输入账号密码", icon: "none" });
      return;
    }
    this.setData({ saving: true, submitText: "登录中" });
    try {
      const session = await authApi.login({ username, password });
      getApp().setSession(session);
      wx.showToast({ title: "登录成功", icon: "success" });
      wx.switchTab({ url: "/pages/home/index" });
    } catch (error) {
      wx.showToast({ title: error.message || "登录失败", icon: "none" });
    } finally {
      this.setData({ saving: false, submitText: "登录" });
    }
  }
});
