const POSTER_TEMPLATE = "/packageContent/assets/honor/poster-template.png";
const SHARE_TEMPLATE = "/packageContent/assets/honor/share-template.jpg";
const { requireLogin } = require("../../../../utils/auth-guard");

const POSTER = {
  width: 750,
  height: 1334,
  photoArea: { x: 0, y: 650, w: 750, h: 560 }
};

const SHARE = {
  width: 750,
  height: 1334
};

const DEFAULT_SHARE_CONTENT = "今天线上复盘多家自习室，核心就三个痛点：\n\n家长不信任AI学习效果、孩子假学习\n\n产品个性化不足提分难，成本高续费低盈利难";

Page({
  data: {
    mode: "poster",
    posterActiveClass: "active",
    shareActiveClass: "",
    showPoster: true,
    showShare: false,
    displayWidth: 320,
    displayHeight: 568,
    scalePercent: 100,
    saving: false,
    poster: {
      line1: "山东芯学能门店",
      line2: "加入天学网AI生态体系",
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      text1Size: 20,
      text2Size: 20
    },
    share: {
      content: DEFAULT_SHARE_CONTENT
    }
  },

  onReady() {
    const info = wx.getSystemInfoSync();
    const displayWidth = Math.min(304, Math.max(260, info.windowWidth - 84));
    this.setData({
      displayWidth,
      displayHeight: Math.round(displayWidth * POSTER.height / POSTER.width)
    });
    wx.nextTick(() => this.initPosterCanvas());
  },

  setMode(event) {
    const mode = event.currentTarget.dataset.mode;
    if (!mode || mode === this.data.mode) return;
    this.setData({
      mode,
      posterActiveClass: mode === "poster" ? "active" : "",
      shareActiveClass: mode === "share" ? "active" : "",
      showPoster: mode === "poster",
      showShare: mode === "share"
    });
    wx.nextTick(() => {
      if (mode === "poster") this.initPosterCanvas();
      else this.initShareCanvas();
    });
  },

  initPosterCanvas() {
    this.initCanvas("posterCanvas", "posterCtx", "posterCanvasNode", async () => {
      if (!this.posterTemplate) this.posterTemplate = await this.loadImage(this.posterCanvasNode, POSTER_TEMPLATE);
      this.drawPoster();
    });
  },

  initShareCanvas() {
    this.initCanvas("shareCanvas", "shareCtx", "shareCanvasNode", async () => {
      if (!this.shareTemplate) this.shareTemplate = await this.loadImage(this.shareCanvasNode, SHARE_TEMPLATE);
      this.drawShare();
    });
  },

  initCanvas(id, ctxKey, nodeKey, done) {
    wx.createSelectorQuery()
      .in(this)
      .select(`#${id}`)
      .fields({ node: true, size: true })
      .exec((res) => {
        const canvas = res && res[0] && res[0].node;
        if (!canvas) {
          wx.showToast({ title: "画布初始化失败", icon: "none" });
          return;
        }
        canvas.width = POSTER.width;
        canvas.height = POSTER.height;
        this[nodeKey] = canvas;
        this[ctxKey] = canvas.getContext("2d");
        Promise.resolve(done()).catch(() => wx.showToast({ title: "模板加载失败", icon: "none" }));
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

  choosePosterPhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        const path = file && file.tempFilePath;
        if (!path || !this.posterCanvasNode) return;
        try {
          this.posterPhoto = await this.loadImage(this.posterCanvasNode, path);
          this.setData({
            scalePercent: 100,
            "poster.scale": 1,
            "poster.offsetX": 0,
            "poster.offsetY": 0
          });
          this.drawPoster();
        } catch (error) {
          wx.showToast({ title: "图片加载失败", icon: "none" });
        }
      }
    });
  },

  setScale(event) {
    const value = Number(event.detail.value || 100);
    this.setData({
      scalePercent: value,
      "poster.scale": value / 100
    });
    this.drawPoster();
  },

  setPosterOffset(event) {
    const field = event.currentTarget.dataset.field;
    const value = Math.round(Number(event.detail.value || 0));
    this.setData({ [`poster.${field}`]: value });
    this.drawPoster();
  },

  setPosterTextSize(event) {
    const field = event.currentTarget.dataset.field;
    const value = Math.round(Number(event.detail.value || 20));
    this.setData({ [`poster.${field}`]: value });
    this.drawPoster();
  },

  setPosterText(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`poster.${field}`]: event.detail.value });
    this.drawPoster();
  },

  setShareContent(event) {
    this.setData({ "share.content": event.detail.value });
    this.drawShare();
  },

  startDrag(event) {
    if (!this.posterPhoto) return;
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    this.dragging = true;
    this.dragStart = { x: touch.x, y: touch.y };
  },

  moveDrag(event) {
    if (!this.dragging || !this.posterPhoto) return;
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    const ratioX = POSTER.width / this.data.displayWidth;
    const ratioY = POSTER.height / this.data.displayHeight;
    const dx = (touch.x - this.dragStart.x) * ratioX;
    const dy = (touch.y - this.dragStart.y) * ratioY;
    const offsetX = Math.max(-150, Math.min(150, Math.round(this.data.poster.offsetX + dx)));
    const offsetY = Math.max(-100, Math.min(100, Math.round(this.data.poster.offsetY + dy)));
    this.dragStart = { x: touch.x, y: touch.y };
    this.setData({
      "poster.offsetX": offsetX,
      "poster.offsetY": offsetY
    });
    this.drawPoster();
  },

  endDrag() {
    this.dragging = false;
  },

  drawPoster() {
    const ctx = this.posterCtx;
    if (!ctx || !this.posterTemplate) return;
    ctx.clearRect(0, 0, POSTER.width, POSTER.height);

    if (this.posterPhoto) {
      const area = POSTER.photoArea;
      const state = this.data.poster;
      const imgAspect = this.posterPhoto.width / this.posterPhoto.height;
      const areaAspect = area.w / area.h;
      let drawW;
      let drawH;
      if (imgAspect > areaAspect) {
        drawH = area.h * state.scale;
        drawW = drawH * imgAspect;
      } else {
        drawW = area.w * state.scale;
        drawH = drawW / imgAspect;
      }
      const centerX = area.x + area.w / 2 + state.offsetX;
      const centerY = area.y + area.h / 2 + state.offsetY;
      ctx.drawImage(this.posterPhoto, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
    }
    ctx.drawImage(this.posterTemplate, 0, 0, POSTER.width, POSTER.height);
    this.drawPosterText(ctx, this.data.poster);
  },

  drawPosterText(ctx, poster) {
    const ratio = POSTER.width / 320;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;
    this.drawCenteredLines(ctx, poster.line1 || " ", POSTER.width / 2, POSTER.height * 0.43, Math.round(poster.text1Size * ratio), "#fff8dc");
    this.drawCenteredLines(ctx, poster.line2 || " ", POSTER.width / 2, POSTER.height * 0.49, Math.round(poster.text2Size * ratio), "#ffffff");
    ctx.restore();
  },

  drawShare() {
    const ctx = this.shareCtx;
    if (!ctx || !this.shareTemplate) return;
    ctx.clearRect(0, 0, SHARE.width, SHARE.height);
    ctx.drawImage(this.shareTemplate, 0, 0, SHARE.width, SHARE.height);
    this.drawShareCalendar(ctx);
    this.drawShareContent(ctx, this.data.share.content || "");
  },

  drawShareCalendar(ctx) {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const weekdaysCN = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    const x = 45;
    const y = 170;
    const width = 165;

    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "#666666";
    ctx.font = "20px sans-serif";
    ctx.fillText(`${year}/${month}`, x + width / 2, y + 35);
    ctx.fillStyle = "#333333";
    ctx.font = "bold 90px sans-serif";
    ctx.fillText(day, x + width / 2, y + 125);
    ctx.fillStyle = "#999999";
    ctx.font = "18px sans-serif";
    ctx.fillText(`${weekdays[now.getDay()]} ${weekdaysCN[now.getDay()]}`, x + width / 2, y + 165);
    ctx.restore();
  },

  drawShareContent(ctx, value) {
    const x = 60;
    const y = 700;
    const maxWidth = 630;
    const lineHeight = 55;
    let currentY = y;

    ctx.save();
    ctx.font = "28px sans-serif";
    ctx.fillStyle = "#333333";
    ctx.textAlign = "left";
    String(value || "").split("\n").forEach((line) => {
      const text = line.trim();
      if (!text) {
        currentY += lineHeight * 0.5;
        return;
      }
      const wrapped = this.wrapText(ctx, text, maxWidth);
      wrapped.forEach((row) => {
        if (currentY <= 1135) ctx.fillText(row, x, currentY);
        currentY += lineHeight;
      });
    });
    ctx.restore();
  },

  drawCenteredLines(ctx, value, x, centerY, size, color) {
    const lines = String(value || " ").split("\n");
    const lineHeight = size * 1.3;
    const startY = centerY - (lines.length - 1) * lineHeight / 2;
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px sans-serif`;
    lines.forEach((line, index) => {
      ctx.fillText(line.trim() || " ", x, startY + index * lineHeight);
    });
  },

  wrapText(ctx, text, maxWidth) {
    const rows = [];
    let row = "";
    String(text || "").split("").forEach((char) => {
      const next = row + char;
      if (ctx.measureText(next).width > maxWidth && row) {
        rows.push(row);
        row = char;
      } else {
        row = next;
      }
    });
    if (row) rows.push(row);
    return rows;
  },

  async savePoster() {
    if (!requireLogin("生成并保存喜报海报需要登录")) return;
    if (!this.posterCanvasNode) return;
    this.setData({ saving: true });
    try {
      this.drawPoster();
      await this.saveCanvas(this.posterCanvasNode, "天学网AI魔力营喜报.png", POSTER.width, POSTER.height);
    } finally {
      this.setData({ saving: false });
    }
  },

  async saveShare() {
    if (!requireLogin("生成并保存分享图需要登录")) return;
    if (!this.shareCanvasNode) return;
    this.setData({ saving: true });
    try {
      this.drawShare();
      const now = new Date();
      const name = `天学网AI魔力营分享_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}.png`;
      await this.saveCanvas(this.shareCanvasNode, name, SHARE.width, SHARE.height);
    } finally {
      this.setData({ saving: false });
    }
  },

  saveCanvas(canvas, fileName, width, height) {
    return new Promise((resolve) => {
      wx.canvasToTempFilePath({
        canvas,
        fileType: "png",
        destWidth: width,
        destHeight: height,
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
