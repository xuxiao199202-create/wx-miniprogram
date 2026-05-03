const list = [
  {
    pagePath: "/pages/home/index",
    text: "首页",
    iconPath: "/assets/icons/tab-home.svg",
    selectedIconPath: "/assets/icons/tab-home-active.svg"
  },
  {
    pagePath: "/pages/map/index/index",
    text: "地图",
    iconPath: "/assets/icons/tab-map.svg",
    selectedIconPath: "/assets/icons/tab-map-active.svg"
  },
  {
    pagePath: "/pages/tasks/list/index",
    text: "任务",
    iconPath: "/assets/icons/tab-task.svg",
    selectedIconPath: "/assets/icons/tab-task-active.svg"
  },
  {
    pagePath: "/pages/routes/list/index",
    text: "路线",
    iconPath: "/assets/icons/tab-route.svg",
    selectedIconPath: "/assets/icons/tab-route-active.svg"
  },
  {
    pagePath: "/pages/profile/index/index",
    text: "我的",
    iconPath: "/assets/icons/tab-profile.svg",
    selectedIconPath: "/assets/icons/tab-profile-active.svg"
  }
];

function decorateList(selected, pressed) {
  return list.map((item, index) => ({
    ...item,
    itemClass: `${selected === index ? "active" : ""} ${pressed === index ? "pressed" : ""}`,
    displayIcon: selected === index ? item.selectedIconPath : item.iconPath
  }));
}

Component({
  data: {
    selected: 0,
    pressed: -1,
    list: decorateList(0, -1)
  },

  methods: {
    setTabState(selected, pressed) {
      this.setData({
        selected,
        pressed,
        list: decorateList(selected, pressed)
      });
    },

    switchTab(event) {
      const index = Number(event.currentTarget.dataset.index || 0);
      const url = event.currentTarget.dataset.path;
      this.setTabState(index, -1);
      wx.switchTab({ url });
    },

    touchStart(event) {
      this.setTabState(this.data.selected, Number(event.currentTarget.dataset.index || 0));
    },

    touchEnd() {
      this.setTabState(this.data.selected, -1);
    }
  }
});
