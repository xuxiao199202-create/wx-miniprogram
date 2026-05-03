const { mapApi } = require("./api");

function getCurrentLocation() {
  return new Promise((resolve, reject) => {
    wx.getLocation({
      type: "gcj02",
      success(res) {
        resolve({
          latitude: res.latitude,
          longitude: res.longitude,
          accuracy: res.accuracy,
          altitude: res.altitude,
          speed: res.speed,
          direction: res.direction,
          address: "当前位置"
        });
      },
      fail(error) {
        reject(new Error(error.errMsg || "定位失败"));
      }
    });
  });
}

async function updateCurrentLocation() {
  const app = getApp();
  const location = await getCurrentLocation();
  try {
    const regeo = await mapApi.regeo({
      latitude: location.latitude,
      longitude: location.longitude
    });
    location.address = resolveAddress(regeo) || location.address;
  } catch (error) {
    // 逆地址失败不阻断定位。
  }
  app.globalData.location = location;
  return location;
}

function resolveAddress(data = {}) {
  const regeocode = data.regeocode || data.regeo || {};
  const result = data.result || {};
  const addressComponent = data.addressComponent || regeocode.addressComponent || result.address_component || result.addressComponent || {};
  const poiList = data.pois || regeocode.pois || result.pois || [];
  const poi = Array.isArray(poiList) ? poiList[0] : null;
  const fallbackParts = [
    addressComponent.province,
    addressComponent.city,
    addressComponent.district,
    addressComponent.township,
    addressComponent.streetNumber && addressComponent.streetNumber.street,
    addressComponent.streetNumber && addressComponent.streetNumber.number
  ].filter(Boolean);
  return data.formattedAddress ||
    data.formatted_address ||
    data.address ||
    data.name ||
    regeocode.formattedAddress ||
    regeocode.formatted_address ||
    regeocode.address ||
    result.formattedAddress ||
    result.formatted_address ||
    result.address ||
    poi && (poi.address || poi.name) ||
    fallbackParts.join("");
}

module.exports = {
  getCurrentLocation,
  resolveAddress,
  updateCurrentLocation
};
