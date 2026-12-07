// Draws the typed title (tag, headline, bar, subtitle) over an intro video. Used by the preview and the final merge.
const pr = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const eo = (x) => 1 - Math.pow(1 - x, 3);
const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export function layoutTitle(ctx, title, maxW = 1000) {
  const words = (title.trim() || "Tutorial").split(/\s+/);
  for (const fs of [80, 66, 54, 46]) {
    ctx.font = `700 ${fs}px Poppins`;
    const lines = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (ctx.measureText(t).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    lines.push(cur);
    if (lines.length <= 2) return { fs, lines };
    if (fs === 46) {
      let rest = lines.slice(1).join(" ");
      while (rest.length > 1 && ctx.measureText(rest + "\u2026").width > maxW)
        rest = rest.slice(0, -1).trimEnd();
      return { fs, lines: [lines[0], rest + "\u2026"] };
    }
  }
}

export function drawTitle(ctx, t, L, sub, sp) {
  const n = L.lines.length,
    lh = L.fs * 1.375,
    tagH = 52,
    g1 = 24,
    g2 = 26,
    barH = 10,
    g3 = 30,
    subH = 44;
  const H = tagH + g1 + n * lh + g2 + barH + (sub ? g3 + subH : 0),
    top = sp.cy - H / 2;
  const ctr = sp.align === "center",
    x = sp.x,
    c = sp.colors,
    tm = sp.times;
  const pt = eo(pr(t, tm.tag, tm.tag + 0.5));
  if (pt > 0) {
    ctx.save();
    ctx.globalAlpha = pt;
    ctx.translate(0, (1 - pt) * 30);
    ctx.font = "600 28px Poppins";
    ctx.letterSpacing = "6px";
    ctx.textAlign = "left";
    const w = ctx.measureText("TUTORIAL").width + 50,
      tx = ctr ? x - w / 2 : x;
    ctx.fillStyle = c.tagBg;
    ctx.beginPath();
    ctx.roundRect(tx, top, w, tagH, 26);
    ctx.fill();
    ctx.fillStyle = c.tagFg;
    ctx.textBaseline = "middle";
    ctx.fillText("TUTORIAL", tx + 28, top + tagH / 2 + 1);
    ctx.letterSpacing = "0px";
    ctx.restore();
  }
  L.lines.forEach((line, i) => {
    const p = eo(pr(t, tm.line + i * 0.2, tm.line + 0.7 + i * 0.2));
    if (p <= 0) return;
    const y = top + tagH + g1 + i * lh;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ctr ? x - sp.maxW / 2 - 40 : x - 10, y, sp.maxW + 80, lh);
    ctx.clip();
    ctx.font = `700 ${L.fs}px Poppins`;
    ctx.fillStyle = c.title;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = ctr ? "center" : "left";
    ctx.fillText(line, x, y + lh * 0.78 + (1 - p) * lh);
    ctx.restore();
  });
  const by = top + tagH + g1 + n * lh + g2,
    bx = ctr ? x - 280 : x,
    pb = eio(pr(t, tm.bar, tm.bar + 0.7));
  if (pb > 0) {
    const g = ctx.createLinearGradient(bx, 0, bx + 560, 0);
    c.bar.forEach((col, i) =>
      g.addColorStop(c.bar.length === 1 ? 0 : i / (c.bar.length - 1), col),
    );
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(bx, by, 560 * pb, barH, 5);
    ctx.fill();
  }
  const ps = eo(pr(t, tm.sub, tm.sub + 0.6));
  if (ps > 0 && sub) {
    ctx.save();
    ctx.globalAlpha = ps;
    ctx.font = "500 36px Poppins";
    ctx.fillStyle = c.sub;
    ctx.textBaseline = "top";
    ctx.textAlign = ctr ? "center" : "left";
    ctx.fillText(sub.slice(0, 70), x, by + barH + g3 + (1 - ps) * 20);
    ctx.restore();
  }
}
