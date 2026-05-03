const { pageList, teamApi, userApi } = require("../../../utils/api");
const { isLoggedIn, requireLogin } = require("../../../utils/auth-guard");
const { saveUserInfo } = require("../../../utils/http");

Page({
  data: {
    loading: true,
    saving: false,
    error: "",
    teams: [],
    allTeams: [],
    mode: "all",
    modeText: "全部团队",
    modeOptions: ["全部团队", "我的团队"],
    summary: [],
    selectedTeam: null,
    members: [],
    users: [],
    showEditor: false,
    editingId: "",
    editorTitle: "新增团队",
    saveText: "保存团队",
    form: {
      name: "",
      description: ""
    }
  },

  onLoad() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      if (!isLoggedIn()) {
        this.setData({
          teams: [],
          allTeams: [],
          summary: buildSummary([], []),
          users: [],
          error: "团队管理需要登录后查看",
          loading: false
        });
        return;
      }
      const [allResult, mineResult, usersResult] = await Promise.all([
        loadTeamList(),
        teamApi.mine({ pageNum: 1, pageSize: 100 }).then((data) => ({ data, error: null })).catch((error) => ({ data: [], error })),
        userApi.list({ pageNum: 1, pageSize: 100 }).then((data) => ({ data, error: null })).catch(() => ({ data: [], error: null }))
      ]);
      if (allResult.error && !pageList(mineResult.data).length) throw allResult.error;
      const mineRows = pageList(mineResult.data);
      const teams = mergeTeams(pageList(allResult.data), mineRows).map((team) => ({
        ...team,
        mine: isMineTeam(team, mineRows),
        nameText: team.name || team.teamName || "未命名团队",
        descText: team.description || "暂无描述",
        leaderText: team.leaderName || "--",
        memberCountText: team.memberCount || 0,
        statusText: team.statusName || "正常"
      }));
      const visibleTeams = this.filterTeams(teams);
      this.setData({
        allTeams: teams,
        teams: visibleTeams,
        summary: buildSummary(teams, mineRows),
        users: pageList(usersResult.data).map((user) => ({ ...user, nameText: user.realName || user.username || `用户${user.id}` })),
        loading: false
      });
    } catch (error) {
      this.setData({ error: error.message || "加载失败", loading: false });
    }
  },

  async openMembers(event) {
    const team = this.data.teams.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!team) return;
    try {
      const members = await teamApi.members(team.id);
      this.setData({
        selectedTeam: team,
        members: pageList(members).map((member) => ({
          ...member,
          memberUserId: member.userId || member.id,
          nameText: member.userName || member.realName || member.userId,
          roleText: member.roleName || "成员"
        }))
      });
    } catch (error) {
      wx.showToast({ title: error.message || "成员加载失败", icon: "none" });
    }
  },

  setMode(event) {
    const index = Number(event.detail.value || 0);
    const values = ["all", "mine"];
    this.setData({
      mode: values[index] || "all",
      modeText: this.data.modeOptions[index] || "全部团队",
      selectedTeam: null,
      members: []
    });
    this.setData({ teams: this.filterTeams(this.data.allTeams) });
  },

  filterTeams(teams) {
    if (this.data.mode === "mine") return teams.filter((team) => team.mine);
    return teams;
  },

  openCreate() {
    if (!requireLogin("创建团队需要登录")) return;
    this.setData({
      showEditor: true,
      editingId: "",
      editorTitle: "新增团队",
      form: { name: "", description: "" }
    });
  },

  openEdit(event) {
    if (!requireLogin("编辑团队需要登录")) return;
    const team = this.data.teams.find((item) => String(item.id) === String(event.currentTarget.dataset.id));
    if (!team) return;
    this.setData({
      showEditor: true,
      editingId: team.id,
      editorTitle: "编辑团队",
      form: {
        name: team.nameText,
        description: team.description || ""
      }
    });
  },

  closeEditor() {
    this.setData({ showEditor: false, editingId: "" });
  },

  setField(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },

  async submitTeam() {
    if (!requireLogin("保存团队需要登录")) return;
    const name = String(this.data.form.name || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入团队名称", icon: "none" });
      return;
    }
    this.setData({ saving: true, saveText: "保存中" });
    try {
      const leaderId = await ensureCurrentUserId();
      const payload = {
        id: this.data.editingId || undefined,
        name,
        description: this.data.form.description,
        leaderId
      };
      if (this.data.editingId) delete payload.leaderId;
      if (this.data.editingId) await teamApi.update(payload);
      else await teamApi.create(payload);
      wx.showToast({ title: this.data.editingId ? "团队已更新" : "团队已创建", icon: "success" });
      this.setData({ showEditor: false, editingId: "" });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false, saveText: "保存团队" });
    }
  },

  async removeMember(event) {
    if (!requireLogin("移除成员需要登录")) return;
    const teamId = this.data.selectedTeam && this.data.selectedTeam.id;
    const userId = event.currentTarget.dataset.userId;
    if (!teamId || !userId) return;
    try {
      await teamApi.removeMember(teamId, userId);
      wx.showToast({ title: "成员已移除", icon: "success" });
      this.openMembers({ currentTarget: { dataset: { id: teamId } } });
    } catch (error) {
      wx.showToast({ title: error.message || "移除失败", icon: "none" });
    }
  },

  async removeTeam(event) {
    if (!requireLogin("删除团队需要登录")) return;
    const id = event.currentTarget.dataset.id;
    const team = this.data.teams.find((item) => String(item.id) === String(id));
    if (!team) return;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: "删除团队",
        content: `确认删除「${team.nameText}」？删除前请确认任务和成员归属。`,
        success: (res) => resolve(res.confirm)
      });
    });
    if (!confirmed) return;
    try {
      await teamApi.remove(id);
      wx.showToast({ title: "团队已删除", icon: "success" });
      this.setData({ selectedTeam: null, members: [] });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || "删除失败", icon: "none" });
    }
  },

  async addMember() {
    if (!requireLogin("添加团队成员需要登录")) return;
    const teamId = this.data.selectedTeam && this.data.selectedTeam.id;
    if (!teamId) {
      wx.showToast({ title: "请先选择团队", icon: "none" });
      return;
    }
    if (!this.data.users.length) {
      wx.showToast({ title: "暂无可选用户", icon: "none" });
      return;
    }
    wx.showActionSheet({
      itemList: this.data.users.map((user) => user.nameText),
      success: async (res) => {
        const user = this.data.users[res.tapIndex];
        if (!user) return;
        try {
          const userId = user.id || user.userId;
          await teamApi.addMembers({
            teamId,
            userId,
            memberId: userId,
            userIds: [userId],
            memberIds: [userId]
          });
          wx.showToast({ title: "成员已添加", icon: "success" });
          this.openMembers({ currentTarget: { dataset: { id: teamId } } });
        } catch (error) {
          wx.showToast({ title: error.message || "添加失败", icon: "none" });
        }
      }
    });
  },

  async changeRole(event) {
    if (!requireLogin("调整成员角色需要登录")) return;
    const teamId = this.data.selectedTeam && this.data.selectedTeam.id;
    const userId = event.currentTarget.dataset.userId;
    if (!teamId || !userId) return;
    wx.showActionSheet({
      itemList: ["成员", "管理员", "负责人"],
      success: async (res) => {
        const roles = [1, 2, 3];
        try {
          const role = roles[res.tapIndex];
          await teamApi.updateMemberRole({ teamId, userId, role });
          wx.showToast({ title: "角色已更新", icon: "success" });
          this.openMembers({ currentTarget: { dataset: { id: teamId } } });
        } catch (error) {
          wx.showToast({ title: error.message || "更新失败", icon: "none" });
        }
      }
    });
  }
});

function isMineTeam(team, mineTeams) {
  return mineTeams.some((item) => String(item.id || item.teamId) === String(team.id || team.teamId));
}

function mergeTeams(primary, secondary) {
  const map = {};
  primary.concat(secondary).forEach((team) => {
    const id = team && (team.id || team.teamId);
    if (!id) return;
    map[String(id)] = { ...(map[String(id)] || {}), ...team };
  });
  return Object.keys(map).map((key) => map[key]);
}

async function loadTeamList() {
  try {
    const data = await teamApi.list({ pageNum: 1, pageSize: 100 });
    return { data, error: null };
  } catch (error) {
    return { data: [], error };
  }
}

function buildSummary(teams, mineTeams) {
  const totalMembers = teams.reduce((sum, team) => sum + Number(team.memberCount || 0), 0);
  return [
    { label: "团队数", value: teams.length },
    { label: "我的团队", value: mineTeams.length },
    { label: "成员数", value: totalMembers }
  ];
}

function currentUserId() {
  const user = getApp().globalData.user || {};
  return Number(user.id || user.userId || 0) || undefined;
}

async function ensureCurrentUserId() {
  const id = currentUserId();
  if (id) return id;
  const user = await userApi.info();
  if (user) saveUserInfo(user);
  return currentUserId();
}
