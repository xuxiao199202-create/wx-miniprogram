const { back } = require("../../utils/nav");

Component({
  properties: {
    title: { type: String, value: "" },
    back: { type: String, value: "" },
    actionText: { type: String, value: "" }
  },
  data: {
    capsuleRight: 28
  },
  lifetimes: {
    attached() {
      this.syncCapsuleRight();
    }
  },
  methods: {
    syncCapsuleRight() {
      try {
        const info = wx.getSystemInfoSync();
        const menu = wx.getMenuButtonBoundingClientRect();
        const windowWidth = Number(info.windowWidth || 0);
        const left = Number(menu && menu.left || 0);
        if (!windowWidth || !left) return;
        const rightPx = Math.max(12, windowWidth - left + 8);
        this.setData({ capsuleRight: Math.round(rightPx * 750 / windowWidth) });
      } catch (error) {
        this.setData({ capsuleRight: 150 });
      }
    },
    goBack() {
      back(this.properties.back || "home");
    },
    onAction() {
      this.triggerEvent("action");
    }
  }
});
