const TASK_STATUS_OPTIONS = [
  { label: "待分配", value: 0 },
  { label: "待接受", value: 1 },
  { label: "进行中", value: 2 },
  { label: "已完成", value: 3 },
  { label: "已取消", value: 4 }
];

const TASK_ASSIGN_STATUS = {
  PENDING: 0,
  ACCEPTED: 1,
  REJECTED: 2,
  COMPLETED: 3
};

const TASK_PRIORITY_OPTIONS = [
  { label: "低", value: 1 },
  { label: "中", value: 2 },
  { label: "高", value: 3 }
];

const TASK_TYPE_OPTIONS = [
  { label: "拜访", value: "visit" },
  { label: "拓客", value: "expand" },
  { label: "跟进", value: "follow" },
  { label: "巡检", value: "inspect" },
  { label: "其他", value: "other" }
];

function emptyTaskForm(seed = {}) {
  return {
    id: taskId(seed),
    title: seed.title || "",
    content: seed.content || seed.description || "",
    type: seed.type || "visit",
    status: seed.status === undefined ? 0 : seed.status,
    priority: seed.priority || 2,
    markerId: seed.markerId || "",
    locationName: seed.locationName || "",
    locationAddress: seed.locationAddress || "",
    latitude: seed.latitude || "",
    longitude: seed.longitude || "",
    startTime: normalizeTaskDateTime(seed.startTime),
    endTime: normalizeTaskDateTime(seed.endTime),
    estimatedMinutes: seed.estimatedMinutes || "",
    progress: seed.progress === undefined ? statusToProgress(seed.status) : seed.progress,
    assignUserIds: normalizeAssignUserIds(seed).join(",")
  };
}

function cleanTaskPayload(form = {}) {
  const payload = {
    title: form.title,
    content: form.content,
    type: form.type,
    priority: form.priority,
    status: form.status,
    markerId: form.markerId,
    locationName: form.locationName,
    locationAddress: form.locationAddress,
    latitude: form.latitude,
    longitude: form.longitude,
    startTime: normalizeTaskDateTime(form.startTime),
    endTime: normalizeTaskDateTime(form.endTime),
    estimatedMinutes: form.estimatedMinutes
  };
  if (form.id) payload.id = taskId(form);
  ["markerId", "priority", "status", "estimatedMinutes"].forEach((key) => {
    if (payload[key] === "" || payload[key] === null || payload[key] === undefined) {
      delete payload[key];
      return;
    }
    const value = Number(payload[key]);
    if (Number.isNaN(value)) delete payload[key];
    else payload[key] = value;
  });
  ["latitude", "longitude"].forEach((key) => {
    if (payload[key] === "" || payload[key] === null || payload[key] === undefined) {
      delete payload[key];
      return;
    }
    const value = Number(payload[key]);
    if (Number.isNaN(value)) delete payload[key];
    else payload[key] = value;
  });
  Object.keys(payload).forEach((key) => {
    if (payload[key] === "" || payload[key] === null || payload[key] === undefined) delete payload[key];
  });
  return payload;
}

function taskId(task = {}) {
  return task.id || task.taskId || task.taskID || "";
}

function normalizeTaskDateTime(value) {
  if (!value) return "";
  const text = String(value).trim();
  if (!text) return "";
  const normalized = text.replace("T", " ");
  return normalized.length === 16 ? `${normalized}:00` : normalized.slice(0, 19);
}

function parseAssignUserIds(value) {
  if (Array.isArray(value)) return value.map(Number).filter(Boolean);
  return String(value || "")
    .split(",")
    .map((item) => Number(String(item).trim()))
    .filter(Boolean);
}

function normalizeAssignUserIds(seed = {}) {
  if (Array.isArray(seed.assignUserIds)) return parseAssignUserIds(seed.assignUserIds);
  if (seed.assignUserIds) return parseAssignUserIds(seed.assignUserIds);
  if (Array.isArray(seed.assigns)) return seed.assigns.map((item) => Number(item.userId || item.id)).filter(Boolean);
  if (seed.userId) return [Number(seed.userId)].filter(Boolean);
  return [];
}

function taskStatusName(task = {}) {
  const status = typeof task === "object" ? task.status : task;
  return (typeof task === "object" && task.statusName) || (TASK_STATUS_OPTIONS.find((item) => Number(item.value) === Number(status)) || {}).label || "待分配";
}

function taskPriorityName(task = {}) {
  const priority = typeof task === "object" ? task.priority : task;
  return (typeof task === "object" && task.priorityName) || (TASK_PRIORITY_OPTIONS.find((item) => Number(item.value) === Number(priority)) || {}).label || "--";
}

function taskTypeName(task = {}) {
  const type = typeof task === "object" ? task.type : task;
  return (typeof task === "object" && task.typeName) || (TASK_TYPE_OPTIONS.find((item) => item.value === type) || {}).label || type || "--";
}

function assigneeText(task = {}) {
  if (Array.isArray(task.assigns) && task.assigns.length) {
    return task.assigns.map((item) => item.userName || item.name || item.userId).filter(Boolean).join("、");
  }
  return task.userName || "";
}

function statusToProgress(status) {
  if (Number(status) === 3) return 100;
  if (Number(status) === 2) return 50;
  return 0;
}

function currentUserAssign(task = {}, userId) {
  if (!Array.isArray(task.assigns) || !task.assigns.length) return null;
  const id = Number(userId || 0);
  if (!id) return task.assigns[0];
  return task.assigns.find((item) => Number(item.userId || item.id) === id) || null;
}

function taskFlowState(task = {}, userId) {
  const status = Number(task.status);
  const assign = currentUserAssign(task, userId);
  const assignStatus = assign ? Number(assign.status) : null;
  const hasAssignee = Array.isArray(task.assigns) && task.assigns.length > 0;
  const isTerminal = status === 3 || status === 4;
  const isPendingAssign = !assign || Number.isNaN(assignStatus) || assignStatus === TASK_ASSIGN_STATUS.PENDING;
  return {
    status,
    assign,
    assignStatus,
    hasAssignee,
    canAssign: !isTerminal && (status === 0 || status === 1),
    canAccept: !isTerminal && (status === 0 || status === 1) && isPendingAssign,
    canReject: !isTerminal && (status === 0 || status === 1) && isPendingAssign,
    canComplete: status === 2 || (!isTerminal && status === 1 && assignStatus === TASK_ASSIGN_STATUS.ACCEPTED),
    canCancel: !isTerminal,
    canDelete: status === 0 || status === 1 || status === 4,
    canEdit: status !== 3
  };
}

function decorateTask(task = {}, userId) {
  const flow = taskFlowState(task, userId);
  const progress = Math.max(0, Math.min(100, Number(task.progress === undefined ? statusToProgress(task.status) : task.progress)));
  return {
    ...task,
    statusText: taskStatusName(task),
    priorityText: taskPriorityName(task),
    typeText: taskTypeName(task),
    assignText: assigneeText(task) || "未指派",
    progress,
    progressWidth: `${progress}%`,
    canAccept: flow.canAccept,
    canReject: flow.canReject,
    canComplete: flow.canComplete,
    canCancel: flow.canCancel,
    canDelete: flow.canDelete,
    canEdit: flow.canEdit,
    assignStatusText: assignStatusText(flow)
  };
}

function assignStatusText(flow = {}) {
  if (!flow.hasAssignee) return "未指派";
  if (flow.assign && flow.assign.statusName) return flow.assign.statusName;
  return { 0: "待接受", 1: "已接受", 2: "已拒绝", 3: "已完成" }[flow.assignStatus] || "待接受";
}

module.exports = {
  TASK_ASSIGN_STATUS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  TASK_TYPE_OPTIONS,
  assigneeText,
  cleanTaskPayload,
  decorateTask,
  emptyTaskForm,
  normalizeAssignUserIds,
  normalizeTaskDateTime,
  parseAssignUserIds,
  statusToProgress,
  taskId,
  taskFlowState,
  taskPriorityName,
  taskStatusName,
  taskTypeName
};
