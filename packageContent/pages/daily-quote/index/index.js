const { quoteAt, quoteIndex, randomQuote } = require("../../../../utils/daily-quotes");
const { requireLogin } = require("../../../../utils/auth-guard");
const { updateCurrentLocation } = require("../../../../utils/location");

const CANVAS = { width: 750, height: 1334 };
const BACKGROUND = "/assets/images-optimized/home-quote-route-card.jpg";
const LOGO = "/packageContent/assets/honor/logo.png";
const SHARE_TEMPLATE = "/packageContent/assets/honor/share-template.jpg";

Page({
  data: {
    quote: quoteAt(0),
    quoteIndex: 0,
    displayWidth: 304,
    displayHeight: 541,
    locationText: "当前位置",
    saving: false
  },

  onLoad(options) {
    const quote = quoteAt(options.index);
    this.setData({
      quote,
      quoteIndex: quoteIndex(quote)
    });
    this.loadLocation();
  },

  onReady() {
    const info = wx.getSystemInfoSync();
    const displayWidth = Math.min(304, Math.max(260, info.windowWidth - 84));
    this.setData({
      displayWidth,
      displayHeight: Math.round(displayWidth * CANVAS.height / CANVAS.width)
    });
    wx.nextTick(() => this.initCanvas());
  },

  async loadLocation() {
    try {
      const location = await updateCurrentLocation();
      this.setData({ locationText: location.address || "当前位置" });
      this.drawQuote();
    } catch (error) {
      const location = getApp().globalData.location || {};
      this.setData({ locationText: location.address || "当前位置" });
      this.drawQuote();
    }
  },

  initCanvas() {
    wx.createSelectorQuery()
      .in(this)
      .select("#quoteCanvas")
      .fields({ node: true, size: true })
      .exec((res) => {
        const canvas = res && res[0] && res[0].node;
        if (!canvas) {
          wx.showToast({ title: "画布初始化失败", icon: "none" });
          return;
        }
        canvas.width = CANVAS.width;
        canvas.height = CANVAS.height;
        this.quoteCanvasNode = canvas;
        this.quoteCtx = canvas.getContext("2d");
        Promise.all([
          this.loadImage(canvas, BACKGROUND),
          this.loadImage(canvas, LOGO),
          this.loadImage(canvas, SHARE_TEMPLATE)
        ]).then(([background, logo, shareTemplate]) => {
          this.backgroundImage = background;
          this.logoImage = logo;
          this.shareTemplate = shareTemplate;
          this.drawQuote();
        }).catch(() => wx.showToast({ title: "素材加载失败", icon: "none" }));
      });
  },

  loadImage(canvas, src) {
    return new Promise((resolve, reject) => {
      const image = canvas.createImage();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  },

  changeQuote() {
    const next = randomQuote(this.data.quoteIndex);
    this.setData({
      quote: next.quote,
      quoteIndex: next.index
    });
    this.drawQuote();
  },

  drawQuote() {
    const ctx = this.quoteCtx;
    if (!ctx || !this.backgroundImage || !this.logoImage || !this.shareTemplate) return;
    const quote = this.data.quote;
    ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
    this.drawCoverImage(ctx, this.backgroundImage, 0, 0, CANVAS.width, CANVAS.height);

    const gradient = ctx.createLinearGradient(0, 0, CANVAS.width, CANVAS.height);
    gradient.addColorStop(0, "rgba(245,250,255,0.92)");
    gradient.addColorStop(0.52, "rgba(226,241,255,0.82)");
    gradient.addColorStop(1, "rgba(75,132,255,0.28)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    this.drawSoftCard(ctx);
    this.drawLogo(ctx);
    this.drawDateHeader(ctx);
    this.drawQuoteText(ctx, quote);
    this.drawLocationCard(ctx);
    this.drawQr(ctx);
    this.drawFooter(ctx);
  },

  drawCoverImage(ctx, image, x, y, width, height) {
    const imgRatio = image.width / image.height;
    const boxRatio = width / height;
    let sw = image.width;
    let sh = image.height;
    let sx = 0;
    let sy = 0;
    if (imgRatio > boxRatio) {
      sw = image.height * boxRatio;
      sx = (image.width - sw) / 2;
    } else {
      sh = image.width / boxRatio;
      sy = (image.height - sh) / 2;
    }
    ctx.drawImage(image, sx, sy, sw, sh, x, y, width, height);
  },

  drawSoftCard(ctx) {
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.76)";
    this.roundRect(ctx, 54, 168, 642, 850, 34);
    ctx.fill();
    ctx.strokeStyle = "rgba(221,235,255,0.9)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },

  drawLogo(ctx) {
    const ratio = this.logoImage.width / this.logoImage.height;
    const width = 212;
    const height = width / ratio;
    ctx.drawImage(this.logoImage, 66, 78, width, height);
  },

  drawDateHeader(ctx) {
    const now = new Date();
    const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    const date = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`;
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    ctx.save();
    ctx.textAlign = "right";
    ctx.fillStyle = "#31516f";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(date, 666, 88);
    ctx.fillStyle = "#2474ff";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText(time, 666, 130);
    ctx.restore();
  },

  drawLocationCard(ctx) {
    ctx.save();
    const cardX = 88;
    const cardY = 764;
    const cardW = 526;
    const cardH = 182;
    ctx.fillStyle = "rgba(255,255,255,0.32)";
    this.roundRect(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.34)";
    ctx.lineWidth = 2;
    this.roundRect(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.stroke();
    this.drawLocationGrid(ctx, cardX, cardY, cardW, cardH);
    this.drawLocationHeader(ctx, cardX + 26, cardY + 26);
    ctx.fillStyle = "#1b2b4d";
    ctx.font = "bold 18px sans-serif";
    this.drawTextLines(ctx, this.compactLocation(this.data.locationText || "当前位置"), cardX + 26, cardY + 82, 330, 28, 2);
    ctx.fillStyle = "#6f8098";
    ctx.font = "13px sans-serif";
    this.drawTextLines(ctx, this.locationMetaText(), cardX + 26, cardY + 144, 284, 18, 2);
    ctx.restore();
  },

  drawQuoteText(ctx, quote) {
    ctx.save();
    ctx.fillStyle = "#2474ff";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("每日一签", 82, 228);
    ctx.fillStyle = "#14233f";
    ctx.font = "bold 40px sans-serif";
    const cnRows = this.wrapByChar(ctx, quote.cn, 540, 5);
    cnRows.forEach((row, index) => ctx.fillText(row, 82, 344 + index * 58));
    ctx.fillStyle = "#566987";
    ctx.font = "600 20px sans-serif";
    const englishStartY = 344 + cnRows.length * 58 + 84;
    this.drawEnglishLines(ctx, quote.en, 82, englishStartY, 520, 34, 4);
    ctx.restore();
  },

  drawQr(ctx) {
    const source = { x: 541, y: 1152, w: 149, h: 149 };
    ctx.save();
    ctx.drawImage(this.shareTemplate, source.x, source.y, source.w, source.h, 538, 1138, 128, 128);
    ctx.restore();
  },

  drawFooter(ctx) {
    ctx.save();
    ctx.fillStyle = "#1b2b4d";
    ctx.font = "bold 26px sans-serif";
    this.drawTextLines(ctx, "我们的脚步走遍神州大地", 64, 1183, 360, 36, 1);
    ctx.fillStyle = "#7e8ca5";
    ctx.font = "22px sans-serif";
    this.drawTextLines(ctx, "链接每一位需要的伙伴", 64, 1251, 340, 30, 1);
    ctx.restore();
  },

  drawLocationGrid(ctx, x, y, width, height) {
    ctx.save();
    ctx.beginPath();
    this.roundRect(ctx, x, y, width, height, 18);
    ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const gx = x + (width / 6) * i;
      ctx.beginPath();
      ctx.moveTo(gx, y + 12);
      ctx.lineTo(gx, y + height - 12);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i += 1) {
      const gy = y + (height / 4) * i;
      ctx.beginPath();
      ctx.moveTo(x + 12, gy);
      ctx.lineTo(x + width - 12, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(68,139,255,0.16)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 18, y + height - 34);
    ctx.bezierCurveTo(x + 96, y + height - 86, x + 158, y + 132, x + 242, y + 104);
    ctx.bezierCurveTo(x + 318, y + 80, x + 398, y + 118, x + width - 24, y + 76);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 36, y + height - 18);
    ctx.bezierCurveTo(x + 128, y + height - 56, x + 210, y + 152, x + 310, y + 142);
    ctx.bezierCurveTo(x + 394, y + 134, x + 438, y + 108, x + width - 40, y + 114);
    ctx.stroke();
    ctx.fillStyle = "rgba(36,116,255,0.14)";
    ctx.beginPath();
    ctx.arc(x + width - 62, y + 60, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(36,116,255,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + width - 62, y + 60, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  },

  drawLocationHeader(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = "#2474ff";
    ctx.beginPath();
    ctx.arc(x + 10, y + 8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x + 10, y + 8, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2474ff";
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 22);
    ctx.lineTo(x + 4, y + 10);
    ctx.lineTo(x + 16, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2b4a70";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("当前位置", x + 28, y + 14);
    ctx.fillStyle = "#8aa0be";
    ctx.font = "12px sans-serif";
    ctx.fillText("定位摘要", x + 118, y + 14);
    ctx.restore();
  },

  compactLocation(value = "") {
    const text = String(value || "").replace(/^中国/, "").trim();
    const cityMatch = text.match(/([^省市自治区特别行政区]+市)/);
    const districtMatch = text.match(/([^市区县]+区|[^市区县]+县)/);
    const streetMatch = text.match(/([^区县街道乡镇]+街道|[^区县街道乡镇]+镇|[^区县街道乡镇]+乡)/);
    const parts = [cityMatch && cityMatch[1], districtMatch && districtMatch[1], streetMatch && streetMatch[1]].filter(Boolean);
    return parts.length ? parts.join(" / ") : text || "当前位置";
  },

  locationMetaText() {
    const location = getApp().globalData.location || {};
    const latitude = Number(location.latitude || 0);
    const longitude = Number(location.longitude || 0);
    if (!latitude || !longitude) return "定位信息已同步";
    return `经纬度  ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
  },

  drawTextLines(ctx, value, x, y, maxWidth, lineHeight, maxLines) {
    const rows = this.wrapByChar(ctx, value, maxWidth, maxLines);
    rows.forEach((row, index) => ctx.fillText(row, x, y + index * lineHeight));
  },

  drawEnglishLines(ctx, value, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(value || "").split(" ");
    const rows = [];
    let row = "";
    words.forEach((word) => {
      const next = row ? `${row} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && row) {
        rows.push(row);
        row = word;
      } else {
        row = next;
      }
    });
    if (row) rows.push(row);
    rows.slice(0, maxLines).forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
  },

  wrapByChar(ctx, value, maxWidth, maxLines) {
    const rows = [];
    let row = "";
    String(value || "").split("").forEach((char) => {
      const next = row + char;
      if (ctx.measureText(next).width > maxWidth && row) {
        rows.push(row);
        row = char;
      } else {
        row = next;
      }
    });
    if (row) rows.push(row);
    return rows.slice(0, maxLines).map((line) => line.trim());
  },

  roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  },

  async saveQuote() {
    if (!requireLogin("生成并保存每日一签需要登录")) return;
    if (!this.quoteCanvasNode) return;
    this.setData({ saving: true });
    try {
      this.drawQuote();
      await this.saveCanvas();
    } finally {
      this.setData({ saving: false });
    }
  },

  saveCanvas() {
    return new Promise((resolve) => {
      wx.canvasToTempFilePath({
        canvas: this.quoteCanvasNode,
        fileType: "png",
        destWidth: CANVAS.width,
        destHeight: CANVAS.height,
        success: (res) => {
          wx.saveImageToPhotosAlbum({
            filePath: res.tempFilePath,
            success: () => {
              wx.showToast({ title: "已保存到相册", icon: "success" });
              resolve();
            },
            fail: (error) => {
              const message = error.errMsg || "";
              if (message.includes("auth deny") || message.includes("authorize no response") || message.includes("permission")) {
                wx.showModal({
                  title: "需要相册权限",
                  content: "请在设置中开启保存到相册权限",
                  confirmText: "去设置",
                  success: (modal) => {
                    if (modal.confirm) wx.openSetting();
                    resolve();
                  }
                });
                return;
              }
              wx.showToast({ title: "保存失败", icon: "none" });
              resolve();
            }
          });
        },
        fail: () => {
          wx.showToast({ title: "生成图片失败", icon: "none" });
          resolve();
        }
      });
    });
  }
});
