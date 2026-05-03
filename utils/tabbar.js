function selectTab(index) {
  if (typeof this.getTabBar !== "function") return;
  const tabBar = this.getTabBar();
  if (tabBar && typeof tabBar.setData === "function") {
    tabBar.setData({ selected: index, pressed: -1 });
  }
}

module.exports = {
  selectTab
};
