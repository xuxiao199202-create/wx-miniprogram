const ROUTE_TYPE_OPTIONS = [
  { label: "驾车", value: 1, travelMode: "driving", uriMode: "car" },
  { label: "步行", value: 2, travelMode: "walking", uriMode: "walk" },
  { label: "骑行", value: 3, travelMode: "riding", uriMode: "ride" },
  { label: "公交", value: 4, travelMode: "transit", uriMode: "bus" }
];

const ROUTE_STATUS_OPTIONS = [
  { label: "未开始", value: 0 },
  { label: "进行中", value: 2 },
  { label: "已完成", value: 3 }
];

function routeTypeName(route = {}) {
  const routeType = typeof route === "object" ? route.routeType : route;
  return (typeof route === "object" && route.typeName) || (ROUTE_TYPE_OPTIONS.find((item) => Number(item.value) === Number(routeType)) || {}).label || "--";
}

function routeStatusName(route = {}) {
  const status = typeof route === "object" ? route.status : route;
  return (typeof route === "object" && route.statusName) || (ROUTE_STATUS_OPTIONS.find((item) => Number(item.value) === Number(status)) || {}).label || "未开始";
}

function routeTypeToMode(type) {
  return (ROUTE_TYPE_OPTIONS.find((item) => Number(item.value) === Number(type)) || {}).travelMode || "driving";
}

function routeTypeToUriMode(type) {
  return (ROUTE_TYPE_OPTIONS.find((item) => Number(item.value) === Number(type)) || {}).uriMode || "car";
}

function normalizeRoutePoints(route = {}) {
  const points = [];
  addPoint(points, {
    id: "origin",
    name: route.originName || "起点",
    latitude: route.originLatitude,
    longitude: route.originLongitude,
    role: "origin",
    order: 0
  });
  (route.waypointsList || route.waypoints || [])
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    .forEach((point, index) => addPoint(points, {
      id: `waypoint-${index}`,
      name: point.name || point.markerName || `拓店点${index + 1}`,
      markerId: point.markerId,
      latitude: point.latitude || point.lat,
      longitude: point.longitude || point.lon,
      role: "waypoint",
      order: index + 1
    }));
  addPoint(points, {
    id: "dest",
    name: route.destName || "终点",
    latitude: route.destLatitude,
    longitude: route.destLongitude,
    role: "dest",
    order: points.length
  });
  return points;
}

function normalizePlanPoints(points = []) {
  return points
    .map((point, index) => ({
      ...point,
      id: point.id || `point-${index}`,
      name: point.name || `地点${index + 1}`,
      latitude: Number(point.latitude),
      longitude: Number(point.longitude),
      order: index + 1
    }))
    .filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
}

function routeSavePayload(routeName, routeType, points, extra = {}) {
  const validPoints = normalizePlanPoints(points);
  const origin = validPoints[0];
  const dest = validPoints[validPoints.length - 1];
  return {
    ...extra,
    routeName,
    name: routeName,
    routeType: Number(routeType),
    originName: origin.name,
    originLatitude: origin.latitude,
    originLongitude: origin.longitude,
    destName: dest.name,
    destLatitude: dest.latitude,
    destLongitude: dest.longitude,
    waypoints: validPoints.slice(1, -1).map((point, index) => ({
      name: point.name,
      markerId: Number(point.markerId || 0) || undefined,
      latitude: point.latitude,
      longitude: point.longitude,
      order: index + 1
    }))
  };
}

function mapMarkers(points = []) {
  return normalizePlanPoints(points).map((point, index) => ({
    id: Number(point.markerId || index + 1),
    markerId: point.markerId || "",
    title: point.name,
    latitude: point.latitude,
    longitude: point.longitude,
    width: 30,
    height: 30,
    label: {
      content: String(index + 1),
      color: "#ffffff",
      fontSize: 13,
      bgColor: "#1977ff",
      borderRadius: 15,
      padding: 7,
      textAlign: "center"
    },
    callout: {
      content: point.name,
      display: "BYCLICK",
      borderRadius: 8,
      padding: 8
    }
  }));
}

function routePolyline(points = []) {
  const validPoints = normalizePlanPoints(points);
  if (validPoints.length < 2) return [];
  return buildMapPolyline(validPoints.map((point) => ({ latitude: point.latitude, longitude: point.longitude })), true);
}

function buildDirectionParams(points = [], routeType = 1) {
  const validPoints = normalizePlanPoints(points);
  if (validPoints.length < 2) return null;
  const origin = validPoints[0];
  const destination = validPoints[validPoints.length - 1];
  const waypoints = validPoints.slice(1, -1).map(formatLocation);
  return {
    originLat: origin.latitude,
    originLon: origin.longitude,
    originLng: origin.longitude,
    destLat: destination.latitude,
    destLon: destination.longitude,
    destLng: destination.longitude,
    origin: formatLocation(origin),
    destination: formatLocation(destination),
    from: `${origin.latitude},${origin.longitude}`,
    to: `${destination.latitude},${destination.longitude}`,
    waypoints,
    waypoint: waypoints.join(";"),
    extensions: "all",
    output: "json",
    strategy: 0,
    mode: routeTypeToMode(routeType),
    routeType: Number(routeType)
  };
}

function buildOptimizePayload(points = []) {
  const validPoints = normalizePlanPoints(points);
  if (validPoints.length < 2) return null;
  const origin = validPoints[0];
  return {
    originLat: origin.latitude,
    originLon: origin.longitude,
    waypoints: validPoints.slice(1).map((point) => ({
      name: point.name,
      markerId: Number(point.markerId || 0) || undefined,
      lat: point.latitude,
      lon: point.longitude
    }))
  };
}

function applyOptimizeResult(points = [], data = {}) {
  const validPoints = normalizePlanPoints(points);
  if (validPoints.length < 2) return validPoints;
  const origin = validPoints[0];
  const candidates = validPoints.slice(1);
  const routeWaypoints = data && data.routeData && Array.isArray(data.routeData.waypoints) ? data.routeData.waypoints : [];
  let ordered = [];
  if (routeWaypoints.length) {
    ordered = routeWaypoints.map((item) => matchOptimizedPoint(item, candidates)).filter(Boolean);
  } else {
    const order = Array.isArray(data && data.optimizedOrder) ? data.optimizedOrder : [];
    const zeroBased = order.some((item) => Number(item) === 0);
    ordered = order.map((item) => candidates[optimizedOrderIndex(item, zeroBased)]).filter(Boolean);
  }
  if (!ordered.length) ordered = candidates;
  const used = new Set(ordered.map(pointKey));
  candidates.forEach((point) => {
    if (!used.has(pointKey(point))) ordered.push(point);
  });
  return [origin].concat(ordered).map((point, index) => ({ ...point, order: index + 1 }));
}

function optimizePathData(data = {}) {
  const routeData = data.routeData || {};
  return routeData.polyline || routeData.pathData || data.polyline || data.pathData || directionPathData(data);
}

function directionToMapPolyline(data, fallbackPoints = []) {
  const points = extractDirectionPoints(data);
  if (points.length > 1) return buildMapPolyline(points, false);
  return routePolyline(fallbackPoints);
}

function hasRealRoutePolyline(data) {
  return extractDirectionPoints(data).length > 1;
}

function directionMetrics(data = {}) {
  data = data || {};
  const segments = Array.isArray(data) ? data : Array.isArray(data.segments) ? data.segments : null;
  if (segments) return aggregateDirectionMetrics(segments);
  const sources = [
    data,
    data.routeData,
    data.route,
    data.result,
    data.result && data.result.routes && data.result.routes[0],
    data.result && data.result.paths && data.result.paths[0],
    data.route && data.route.paths && data.route.paths[0],
    data.paths && data.paths[0],
    data.routes && data.routes[0]
  ].filter(Boolean);
  const distance = firstValue(sources, ["totalDistance", "distance", "dist"]);
  const duration = firstMetric(sources, ["estimatedTime", "totalTime", "duration", "time"]);
  const durationValue = Number(duration.value);
  const durationIsSeconds = ["duration", "time"].includes(duration.key) || (duration.key === "estimatedTime" && durationValue >= 300);
  return {
    totalDistance: normalizeDistance(distance),
    totalTime: normalizeDuration(duration.value, durationIsSeconds)
  };
}

async function fetchRouteDirection(points = [], routeType = 1, requestDirection) {
  const validPoints = normalizePlanPoints(points);
  if (validPoints.length < 2 || typeof requestDirection !== "function") return null;
  let fullData = null;
  const fullParams = buildDirectionParams(validPoints, routeType);
  if (fullParams) {
    try {
      fullData = await requestDirection(fullParams, routeType);
    } catch (error) {
      fullData = null;
    }
  }
  const shouldSegment = validPoints.length > 2;
  if (!shouldSegment) return fullData;
  const segments = [];
  for (let i = 0; i < validPoints.length - 1; i += 1) {
    const params = buildDirectionParams([validPoints[i], validPoints[i + 1]], routeType);
    if (!params) return fullData;
    try {
      const segment = await requestDirection(params, routeType);
      if (!hasRealRoutePolyline(segment)) return fullData;
      segments.push(segment);
    } catch (error) {
      return fullData;
    }
  }
  return segments.length ? { segments } : fullData;
}

function directionPathData(data) {
  return extractDirectionPoints(data).map((point) => `${point.longitude},${point.latitude}`).join(";");
}

function extractDirectionPoints(data) {
  if (Array.isArray(data && data.segments)) {
    const points = [];
    data.segments.forEach((segment) => {
      extractDirectionPoints(segment).forEach((point) => pushUniquePoint(points, point));
    });
    return points;
  }
  const source = data && data.routeData ? data.routeData : data;
  const direct = collectDirectPolyline(source);
  if (direct.length > 1) return direct;
  const steps = collectSteps(source);
  const points = [];
  steps.forEach((step) => {
    collectDirectPolyline(step).forEach((point) => pushUniquePoint(points, point));
  });
  return points;
}

function collectDirectPolyline(data) {
  if (!data) return [];
  if (Array.isArray(data)) {
    if (data.length && typeof data[0] === "number") return decodeTencentPolyline(data);
    const points = [];
    data.forEach((item) => collectDirectPolyline(item).forEach((point) => pushUniquePoint(points, point)));
    return points;
  }
  if (typeof data === "string") return parsePolylineString(data);
  if (typeof data !== "object") return [];
  const directPoint = pointFromObject(data);
  if (directPoint) return [directPoint];
  const polyline = data.polyline || data.pathData || data.path || data.points || data.coords || data.coordinates;
  if (polyline) {
    const points = collectDirectPolyline(polyline);
    if (points.length > 1) return points;
  }
  const nestedKeys = ["route", "result", "routes", "paths", "transits", "segments"];
  for (let i = 0; i < nestedKeys.length; i += 1) {
    const points = collectDirectPolyline(data[nestedKeys[i]]);
    if (points.length > 1) return points;
  }
  return [];
}

function collectSteps(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data.reduce((list, item) => list.concat(collectSteps(item)), []);
  if (typeof data !== "object") return [];
  let steps = [];
  if (Array.isArray(data.steps)) steps = steps.concat(data.steps);
  if (Array.isArray(data.stepses)) steps = steps.concat(data.stepses);
  ["route", "result", "routes", "paths", "transits", "segments"].forEach((key) => {
    steps = steps.concat(collectSteps(data[key]));
  });
  return steps;
}

function parsePolylineString(value) {
  const text = String(value || "").trim();
  if (!text) return [];
  if (text[0] === "[" || text[0] === "{") {
    try {
      return collectDirectPolyline(JSON.parse(text));
    } catch (error) {
      // Continue with common "lng,lat;lng,lat" formats.
    }
  }
  const points = [];
  text
    .split(/[;|]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      const parts = item.split(",").map(Number);
      if (parts.length < 2) return;
      const point = normalizeCoordinatePair(parts[0], parts[1]);
      if (point) pushUniquePoint(points, point);
    });
  return points;
}

function decodeTencentPolyline(values = []) {
  if (!Array.isArray(values) || values.length < 2) return [];
  const nums = values.map(Number);
  for (let i = 2; i < nums.length; i += 1) {
    nums[i] = nums[i - 2] + nums[i] / 1000000;
  }
  const points = [];
  for (let i = 0; i < nums.length - 1; i += 2) {
    const point = normalizeCoordinatePair(nums[i + 1], nums[i]);
    if (point) pushUniquePoint(points, point);
  }
  return points;
}

function normalizeCoordinatePair(first, second) {
  const a = Number(first);
  const b = Number(second);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { latitude: a, longitude: b };
  if (Math.abs(b) <= 90 && Math.abs(a) <= 180) return { latitude: b, longitude: a };
  return null;
}

function pointFromObject(data = {}) {
  const latitude = data.latitude !== undefined ? data.latitude : data.lat !== undefined ? data.lat : data.y;
  const longitude = data.longitude !== undefined ? data.longitude : data.lng !== undefined ? data.lng : data.lon !== undefined ? data.lon : data.x;
  return normalizeCoordinatePair(latitude, longitude);
}

function matchOptimizedPoint(item = {}, candidates = []) {
  const markerId = item.markerId !== undefined && item.markerId !== null ? String(item.markerId) : "";
  if (markerId) {
    const matched = candidates.find((point) => String(point.markerId || "") === markerId);
    if (matched) return matched;
  }
  const lat = Number(item.lat !== undefined ? item.lat : item.latitude);
  const lon = Number(item.lon !== undefined ? item.lon : item.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    const matched = candidates.find((point) => Math.abs(point.latitude - lat) < 0.000001 && Math.abs(point.longitude - lon) < 0.000001);
    if (matched) return matched;
  }
  const order = Number(item.visitOrder);
  if (Number.isFinite(order) && candidates[order - 1]) return candidates[order - 1];
  return null;
}

function optimizedOrderIndex(value, zeroBased) {
  const index = Number(value);
  if (!Number.isFinite(index)) return -1;
  return zeroBased ? index : index - 1;
}

function pointKey(point) {
  return `${point.markerId || ""}:${point.latitude}:${point.longitude}:${point.name || ""}`;
}

function buildMapPolyline(points = [], fallback = false) {
  const normalized = points
    .map((point) => normalizeCoordinatePair(point.latitude, point.longitude))
    .filter(Boolean);
  if (normalized.length < 2) return [];
  return [{
    points: normalized,
    color: fallback ? "#7d8da8" : "#1977ff",
    width: fallback ? 5 : 7,
    dottedLine: fallback,
    arrowLine: true
  }];
}

function openLocation(point, name = "目的地") {
  const latitude = Number(point && point.latitude);
  const longitude = Number(point && point.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  wx.openLocation({
    latitude,
    longitude,
    name: point.name || name,
    address: point.address || "",
    scale: 16
  });
  return true;
}

function openRouteNavigation(points = []) {
  const validPoints = normalizePlanPoints(points);
  if (!validPoints.length) return false;
  const dest = validPoints[validPoints.length - 1];
  return openLocation(dest, dest.name || "终点");
}

function openAmapRoute(points = [], routeType = 1) {
  const validPoints = normalizePlanPoints(points);
  if (validPoints.length < 2) return false;
  const origin = validPoints[0];
  const dest = validPoints[validPoints.length - 1];
  const via = validPoints.slice(1, -1)[0];
  const query = {
    sourceApplication: "AI+盟助手",
    slat: origin.latitude,
    slon: origin.longitude,
    sname: origin.name || "起点",
    dlat: dest.latitude,
    dlon: dest.longitude,
    dname: dest.name || "终点",
    dev: 0,
    t: routeTypeToAmapType(routeType)
  };
  if (via && Number(routeType) === 1) {
    query.via = `${via.longitude},${via.latitude},${via.name || "途经点"}`;
  }
  wx.openLocation({
    latitude: dest.latitude,
    longitude: dest.longitude,
    name: dest.name || "终点",
    address: dest.address || "",
    scale: 16
  });
  return true;
}

function routeTypeToAmapType(type) {
  return { 1: 0, 2: 2, 3: 4, 4: 1 }[Number(type)] || 0;
}

function addPoint(points, point) {
  const latitude = Number(point.latitude);
  const longitude = Number(point.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
  points.push({ ...point, latitude, longitude });
}

function formatLocation(point) {
  return `${point.longitude},${point.latitude}`;
}

function firstValue(sources, keys) {
  const metric = firstMetric(sources, keys);
  return metric.value;
}

function firstMetric(sources, keys) {
  for (let i = 0; i < sources.length; i += 1) {
    for (let j = 0; j < keys.length; j += 1) {
      const value = sources[i][keys[j]];
      if (value !== undefined && value !== null && value !== "") return { key: keys[j], value };
    }
  }
  return { key: "", value: "" };
}

function normalizeDistance(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : "";
}

function normalizeDuration(value, seconds = false) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  if (seconds) return Math.max(1, Math.round(num / 60));
  return Math.round(num);
}

function aggregateDirectionMetrics(segments = []) {
  const totals = segments.reduce((sum, segment) => {
    const metrics = directionMetrics(segment);
    return {
      distance: sum.distance + Number(metrics.totalDistance || 0),
      time: sum.time + Number(metrics.totalTime || 0)
    };
  }, { distance: 0, time: 0 });
  return {
    totalDistance: totals.distance || "",
    totalTime: totals.time || ""
  };
}

function pushUniquePoint(points, point) {
  if (!point) return;
  const last = points[points.length - 1];
  if (last && Math.abs(last.latitude - point.latitude) < 0.000001 && Math.abs(last.longitude - point.longitude) < 0.000001) return;
  points.push(point);
}

module.exports = {
  ROUTE_STATUS_OPTIONS,
  ROUTE_TYPE_OPTIONS,
  buildDirectionParams,
  buildOptimizePayload,
  applyOptimizeResult,
  directionMetrics,
  directionPathData,
  directionToMapPolyline,
  fetchRouteDirection,
  hasRealRoutePolyline,
  mapMarkers,
  normalizePlanPoints,
  normalizeRoutePoints,
  openAmapRoute,
  openLocation,
  openRouteNavigation,
  optimizePathData,
  routePolyline,
  routeSavePayload,
  routeStatusName,
  routeTypeName,
  routeTypeToMode,
  routeTypeToUriMode
};
