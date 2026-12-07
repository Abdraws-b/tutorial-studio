const small = document.createElement("canvas"),
  mid = document.createElement("canvas");

// Fits an edited video frame into a W x H picture. Tall frames sit on a soft blurred backdrop.
export function paintFramed(ctx, src, W, H) {
  const sw = src.width,
    sh = src.height;
  if (sw / sh >= 1.6) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    const s = Math.min(W / sw, H / sh);
    ctx.drawImage(src, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s);
    return;
  }
  small.width = 64;
  small.height = 36;
  mid.width = 256;
  mid.height = 144;
  const cs = Math.max(64 / sw, 36 / sh),
    mc = mid.getContext("2d");
  small
    .getContext("2d")
    .drawImage(src, (64 - sw * cs) / 2, (36 - sh * cs) / 2, sw * cs, sh * cs);
  mc.imageSmoothingQuality = "high";
  mc.drawImage(small, 0, 0, 256, 144);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(mid, 0, 0, W, H);
  ctx.fillStyle = "rgba(8,16,48,.45)";
  ctx.fillRect(0, 0, W, H);
  const s = Math.min((W * 0.92) / sw, (H * 0.92) / sh),
    dw = sw * s,
    dh = sh * s,
    x = (W - dw) / 2,
    y = (H - dh) / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.55)";
  ctx.shadowBlur = 40;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.roundRect(x, y, dw, dh, 14);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, dw, dh, 14);
  ctx.clip();
  ctx.drawImage(src, x, y, dw, dh);
  ctx.restore();
}

// Uploaded pictures fill the whole frame, cropping the edges if the shape differs.
export function paintCover(ctx, src, W, H) {
  const s = Math.max(W / src.width, H / src.height);
  ctx.drawImage(
    src,
    (W - src.width * s) / 2,
    (H - src.height * s) / 2,
    src.width * s,
    src.height * s,
  );
}

export const seekTo = (v, t) =>
  new Promise((res) => {
    const done = () => {
      v.removeEventListener("seeked", done);
      res();
    };
    v.addEventListener("seeked", done);
    v.currentTime = t;
    setTimeout(done, 1500);
  });
export const toJpeg = (canvas) =>
  new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.92));
