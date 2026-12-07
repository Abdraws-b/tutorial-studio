// Applies crop, blur and zoom to video frames. Shared by the preview players and the final merge.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = x => x * x * (3 - 2 * x)
export const RAMP = 0.7

export const FULL = { x: 0, y: 0, w: 1, h: 1 }

// Current zoom window (normalised to the cropped frame) with smooth glide in and out.
export function zoomRect(zooms, t) {
  let best = null, be = 0
  for (const z of zooms || []) {
    if (t < z.start || t > z.end) continue
    const ramp = Math.min(RAMP, (z.end - z.start) / 2)
    const e = ease(clamp((t - z.start) / ramp)) * ease(clamp((z.end - t) / ramp))
    if (e > be) { be = e; best = z }
  }
  if (!best || be <= 0) return null
  return { x: best.x * be, y: best.y * be, w: 1 + (best.w - 1) * be, h: 1 + (best.h - 1) * be }
}

const A = document.createElement('canvas'), B = document.createElement('canvas')
const ac = A.getContext('2d'), bc = B.getContext('2d')

// Heavy soft blur by stepping the region down and back up. Works in every browser and leaves text unreadable.
function softBlur(ctx, rx, ry, rw, rh) {
  rx = Math.max(0, Math.round(rx)); ry = Math.max(0, Math.round(ry)); rw = Math.round(rw); rh = Math.round(rh)
  if (rw < 2 || rh < 2) return
  const aw = Math.max(2, Math.round(rw / 14)), ah = Math.max(2, Math.round(rh / 14))
  const bw = Math.max(3, Math.round(rw / 5)), bh = Math.max(3, Math.round(rh / 5))
  A.width = aw; A.height = ah; B.width = bw; B.height = bh
  ac.imageSmoothingQuality = bc.imageSmoothingQuality = 'high'; ctx.imageSmoothingQuality = 'high'
  ac.drawImage(ctx.canvas, rx, ry, rw, rh, 0, 0, aw, ah)
  bc.drawImage(A, 0, 0, aw, ah, 0, 0, bw, bh)
  ctx.drawImage(B, 0, 0, bw, bh, rx, ry, rw, rh)
}

// getEdits() returns { crop, blurs, zooms } and is read on every frame.
export function createRenderer(video, getEdits, maxW = 1920, maxH = 1080) {
  const vw = video.videoWidth || 2, vh = video.videoHeight || 2
  const c = getEdits().crop || FULL
  const sx = c.x * vw, sy = c.y * vh, sw = c.w * vw, sh = c.h * vh
  const sc = Math.min(1, maxW / sw, maxH / sh)
  const W = Math.max(2, Math.round(sw * sc)), H = Math.max(2, Math.round(sh * sc))
  const work = document.createElement('canvas'), out = document.createElement('canvas')
  work.width = out.width = W; work.height = out.height = H
  const wc = work.getContext('2d'), oc = out.getContext('2d')
  return {
    W, H,
    draw(t) {
      const e = getEdits()
      wc.drawImage(video, sx, sy, sw, sh, 0, 0, W, H)
      for (const b of e.blurs || []) if (t >= b.start && t <= b.end) softBlur(wc, b.x * W, b.y * H, b.w * W, b.h * H)
      const z = zoomRect(e.zooms, t)
      if (!z) return work
      oc.drawImage(work, z.x * W, z.y * H, z.w * W, z.h * H, 0, 0, W, H)
      return out
    },
  }
}
