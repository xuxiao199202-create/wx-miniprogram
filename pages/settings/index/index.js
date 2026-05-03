const { navigate } = require("../../../utils/nav");

Page({
  data: {
    settings: [
      { label: "接口域名", value: "腾讯云 CloudBase 服务" },
      { label: "地图能力", value: "微信原生 map + openLocation" },
      { label: "登录方式", value: "后台账号密码登录" }
    ]
  },

  about() {
    navigate("about");
  }
});
