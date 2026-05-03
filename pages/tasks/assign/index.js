const { markerApi, pageList, taskApi, teamApi, userApi } = require("../../../utils/api");
const { guestFallback, requireLogin } = require("../../../utils/auth-guard");
const { taskId, taskStatusName } = require("../../../utils/task");

Page({
  data: {
    loading: true,
    error: "",
    saving: false,
    savingText: "批量分配任务",
    tasks: [],
    allTasks: [],
    users: [],
    memberScopedList: [],
    teams: [],
    tags: [],
    groups: [],
    selectedIds: [],
    allSelected: false,
    title: "",
    viewMode: "all",
    viewModeText: "全部任务",
    viewModeOptions: ["全部任务", "我的任务", "未分配"],
    teamId: "",
    teamText: "全部团队",
    teamOptions: ["全部团队"],
    memberTeamId: "",
    memberTeamText: "全部团队成员",
    memberTeamOptions: ["全部团队成员"],
    tagId: "",
    tagText: "全部标签",
    tagOptions: ["全部标签"],
    groupId: "",
    groupText: "全部区域",
    groupOptions: ["全部区域"],
    selectedUserIds: [],
    selectedUserText: "请选择成员",
    selectionClass: "",
    visibleCount: 0
  },

  onShow() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const [tasks, users, teams, tags, groups] = await Promise.all([
        taskApi.list({ pageNum: 1, pageSize: 100, viewMode: "all" }).catch((error) => guestFallback(error, [])),
        userApi.list({ pageSize: 100 }).catch((error) => guestFallback(error, [])),
        teamApi.list({ pageSize: 50 }).catch((error) => guestFallback(error, [])),
        markerApi.tags().catch((error) => guestFallback(error, [])),
        markerApi.groups().catch((error) => guestFallback(error, []))
      ]);
      const teamRows = pageList(teams).map((team) => ({
        ...team,
        nameText: team.name || team.teamName || `团队${team.id}`
      }));
      const taskRows = pageList(tasks).map((task) => ({
          ...task,
          id: taskId(task),
          titleText: task.title || "未命名任务",
          statusText: taskStatusName(task),
          ownerText: task.userName || task.assigneeName || task.assignUserName || "未分配",
          markerText: task.markerName || task.locationAddress || "未关联客户",
          teamIdText: String(task.teamId || task.team && task.team.id || ""),
          markerTagIds: normalizeIds(task.markerTagIds || task.tagIds || task.tags),
          taskTagIds: normalizeIds(task.taskTagIds || task.taskTags),
          markerGroupIds: normalizeIds(task.markerGroupIds || task.groupIds || task.groups || task.groupId),
          unassigned: !task.userId && !task.assigneeId && !(task.assigns && task.assigns.length),
          selected: false,
          selectedClass: ""
        }));
      this.setData({
        allTasks: taskRows,
        tasks: this.filterTasks(taskRows),
        users: pageList(users).map((user) => ({
          ...user,
          nameText: user.realName || user.username || `用户${user.id}`
        })),
        teams: teamRows,
        tags: pageList(tags),
        groups: pageList(groups),
        teamOptions: ["全部团队"].concat(teamRows.map((team) => team.nameText)),
        memberTeamOptions: ["全部团队成员"].concat(teamRows.map((team) => team.nameText)),
        tagOptions: ["全部标签"].concat(pageList(tags).map((tag) => tag.name || tag.tagName || "标签")),
        groupOptions: ["全部区域"].concat(pageList(groups).map((group) => group.name || group.groupName || "区域")),
        visibleCount: this.filterTasks(taskRows).length,
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  setTitle(event) {
    this.setData({ title: event.detail.value });
  },

  search() {
    const tasks = this.filterTasks(this.data.allTasks);
    this.setData({ tasks, visibleCount: tasks.length, selectedIds: [], allSelected: false, selectionClass: "" });
  },

  filterTasks(rows) {
    const keyword = String(this.data.title || "").trim();
    const teamId = String(this.data.teamId || "");
    const tagId = String(this.data.tagId || "");
    const groupId = String(this.data.groupId || "");
    const currentUser = getApp().globalData.user || {};
    const currentUserId = String(currentUser.id || currentUser.userId || "");
    return rows.filter((task) => {
      const matchKeyword = !keyword || task.titleText.includes(keyword) || task.markerText.includes(keyword);
      const matchTeam = !teamId || String(task.teamIdText || "") === teamId;
      const matchTag = !tagId || task.markerTagIds.includes(tagId) || task.taskTagIds.includes(tagId);
      const matchGroup = !groupId || task.markerGroupIds.includes(groupId) || String(task.groupId || "") === groupId;
      const matchMode = this.data.viewMode === "unassigned" ? task.unassigned :
        this.data.viewMode === "my" ? String(task.userId || task.assigneeId || "") === currentUserId : true;
      return matchKeyword && matchTeam && matchTag && matchGroup && matchMode;
    });
  },

  setViewMode(event) {
    const index = Number(event.detail.value || 0);
    const values = ["all", "my", "unassigned"];
    this.setData({
      viewMode: values[index] || "all",
      viewModeText: this.data.viewModeOptions[index] || "全部任务",
      selectedIds: []
    });
    this.search();
  },

  setTag(event) {
    const index = Number(event.detail.value || 0) - 1;
    const tag = index >= 0 ? this.data.tags[index] : null;
    this.setData({
      tagId: tag ? String(tag.id) : "",
      tagText: tag ? (tag.name || tag.tagName || "标签") : "全部标签",
      selectedIds: []
    });
    this.search();
  },

  setGroup(event) {
    const index = Number(event.detail.value || 0) - 1;
    const group = index >= 0 ? this.data.groups[index] : null;
    this.setData({
      groupId: group ? String(group.id) : "",
      groupText: group ? (group.name || group.groupName || "区域") : "全部区域",
      selectedIds: []
    });
    this.search();
  },

  setTeam(event) {
    const index = Number(event.detail.value || 0) - 1;
    const team = index >= 0 ? this.data.teams[index] : null;
    this.setData({
      teamId: team ? String(team.id) : "",
      teamText: team ? team.nameText : "全部团队",
      selectedIds: []
    });
    this.search();
  },

  setMemberTeam(event) {
    const index = Number(event.detail.value || 0) - 1;
    const team = index >= 0 ? this.data.teams[index] : null;
    this.setData({
      memberTeamId: team ? String(team.id) : "",
      memberTeamText: team ? team.nameText : "全部团队成员",
      selectedUserIds: [],
      selectedUserText: "请选择成员",
      memberScopedList: []
    });
    if (team) this.loadTeamMembers(team.id);
  },

  async loadTeamMembers(teamId) {
    try {
      const members = await teamApi.members(teamId);
      const memberIds = new Set(pageList(members).map((item) => String(item.userId || item.id || item.memberId)).filter(Boolean));
      const scoped = this.data.users.filter((user) => memberIds.has(String(user.id || user.userId)));
      this.setData({ memberScopedList: scoped });
    } catch (error) {
      wx.showToast({ title: error.message || "团队成员加载失败", icon: "none" });
    }
  },

  toggleItem(event) {
    const id = String(event.currentTarget.dataset.id);
    const selectedIds = this.data.selectedIds.includes(id)
      ? this.data.selectedIds.filter((item) => item !== id)
      : this.data.selectedIds.concat(id);
    this.setSelection(selectedIds);
  },

  toggleAll() {
    const visible = this.data.tasks.filter((task) => !task.hidden).map((task) => String(task.id));
    const selectedIds = this.data.selectedIds.length === visible.length ? [] : visible;
    this.setSelection(selectedIds);
  },

  setSelection(selectedIds) {
    const selected = new Set(selectedIds.map(String));
    const visibleCount = this.data.tasks.filter((task) => !task.hidden).length;
    this.setData({
      selectedIds: selectedIds.map(String),
      allSelected: visibleCount > 0 && selectedIds.length === visibleCount,
      selectionClass: visibleCount > 0 && selectedIds.length === visibleCount ? "active" : "",
      tasks: this.data.tasks.map((task) => {
        const selectedNow = selected.has(String(task.id));
        return { ...task, selected: selectedNow, selectedClass: selectedNow ? "active" : "" };
      })
    });
  },

  chooseUsers() {
    const users = this.memberScopedUsers();
    if (!users.length) {
      wx.showToast({ title: "暂无可选成员", icon: "none" });
      return;
    }
    wx.showActionSheet({
      itemList: users.map((user) => user.nameText),
      success: (res) => {
        const user = users[res.tapIndex];
        if (!user) return;
        const next = this.data.selectedUserIds.includes(String(user.id))
          ? this.data.selectedUserIds.filter((id) => id !== String(user.id))
          : this.data.selectedUserIds.concat(String(user.id));
        const text = this.data.users.filter((item) => next.includes(String(item.id))).map((item) => item.nameText).join("、") || "请选择成员";
        this.setData({ selectedUserIds: next, selectedUserText: text });
      }
    });
  },

  memberScopedUsers() {
    const teamId = String(this.data.memberTeamId || "");
    if (!teamId) return this.data.users;
    if (this.data.memberScopedList.length) return this.data.memberScopedList;
    return this.data.users.filter((user) => normalizeIds(user.teamIds || user.teams || user.teamId).includes(teamId));
  },

  clearUsers() {
    this.setData({ selectedUserIds: [], selectedUserText: "请选择成员" });
  },

  async submit() {
    if (!requireLogin("批量分配任务需要登录")) return;
    if (!this.data.selectedIds.length) {
      wx.showToast({ title: "请先选择任务", icon: "none" });
      return;
    }
    if (!this.data.selectedUserIds.length) {
      wx.showToast({ title: "请先选择成员", icon: "none" });
      return;
    }
    this.setData({ saving: true, savingText: "分配中" });
    try {
      await Promise.all(this.data.selectedIds.map((id) => taskApi.assign({
        taskId: id,
        assignUserIds: this.data.selectedUserIds.map((item) => Number(item))
      })));
      wx.showToast({ title: "任务已分配", icon: "success" });
      this.setSelection([]);
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "分配失败", icon: "none" });
    } finally {
      this.setData({ saving: false, savingText: "批量分配任务" });
    }
  }
});

function normalizeIds(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (item && typeof item === "object") return String(item.id || item.tagId || item.groupId || "");
      return String(item);
    }).filter(Boolean);
  }
  if (typeof value === "object") return [String(value.id || value.tagId || value.groupId || "")].filter(Boolean);
  return String(value).split(/[、,，]/).map((item) => item.trim()).filter(Boolean);
}
