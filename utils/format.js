function valueOrDash(value) {
  return value === undefined || value === null || value === "" ? "--" : value;
}

function dateText(value) {
  if (!value) return "--";
  return String(value).replace("T", " ").slice(0, 16);
}

function chineseDateTime(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${month}月${day}日 星期${weekdays[date.getDay()]} ${hour}:${minute}`;
}

function percent(value) {
  return `${Math.round(Number(value || 0))}%`;
}

function distanceText(value) {
  if (value === undefined || value === null || value === "") return "--";
  const numeric = Number(value);
  if (Number.isNaN(numeric)) return value;
  if (numeric >= 1000) return `${(numeric / 1000).toFixed(1)}km`;
  return `${numeric.toFixed(0)}m`;
}

module.exports = {
  chineseDateTime,
  dateText,
  distanceText,
  percent,
  valueOrDash
};
