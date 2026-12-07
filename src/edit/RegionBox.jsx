import { useRef } from "react";
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Draggable, resizable box in normalised (0 to 1) coordinates over its parent.
export default function RegionBox({
  rect,
  onChange,
  ratio = null,
  color = "#00A8FF",
  label,
}) {
  const drag = useRef(null),
    box = useRef();
  const start = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    drag.current = {
      mode,
      p: box.current.parentElement.getBoundingClientRect(),
      sx: e.clientX,
      sy: e.clientY,
      r: { ...rect },
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const r = d.r;
    if (d.mode === "move")
      return onChange({
        ...r,
        x: clamp(r.x + (e.clientX - d.sx) / d.p.width, 0, 1 - r.w),
        y: clamp(r.y + (e.clientY - d.sy) / d.p.height, 0, 1 - r.h),
      });
    const ox = d.mode.includes("w") ? r.x + r.w : r.x,
      oy = d.mode.includes("n") ? r.y + r.h : r.y;
    const px = clamp((e.clientX - d.p.left) / d.p.width, 0, 1),
      py = clamp((e.clientY - d.p.top) / d.p.height, 0, 1);
    const dx = px < ox ? -1 : 1,
      dy = py < oy ? -1 : 1;
    let w = Math.abs(px - ox),
      h = Math.abs(py - oy);
    if (ratio) {
      w = Math.max(w, h * ratio);
      h = w / ratio;
      const mw = dx > 0 ? 1 - ox : ox,
        mh = dy > 0 ? 1 - oy : oy;
      if (w > mw) {
        w = mw;
        h = w / ratio;
      }
      if (h > mh) {
        h = mh;
        w = h * ratio;
      }
      if (w < 0.05) {
        w = 0.05;
        h = w / ratio;
      }
    } else {
      w = Math.max(w, 0.04);
      h = Math.max(h, 0.04);
    }
    onChange({
      x: clamp(dx > 0 ? ox : ox - w, 0, 1 - w),
      y: clamp(dy > 0 ? oy : oy - h, 0, 1 - h),
      w,
      h,
    });
  };
  const end = () => {
    drag.current = null;
  };
  const h = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };
  return (
    <div
      ref={box}
      className="rbox"
      style={{
        left: rect.x * 100 + "%",
        top: rect.y * 100 + "%",
        width: rect.w * 100 + "%",
        height: rect.h * 100 + "%",
        borderColor: color,
        background: color + "26",
      }}
      onPointerDown={(e) => start(e, "move")}
      {...h}
    >
      {["nw", "ne", "sw", "se"].map((c) => (
        <i
          key={c}
          className={"rh " + c}
          style={{ background: color }}
          onPointerDown={(e) => start(e, c)}
          {...h}
        />
      ))}
      {label && (
        <span className="rl" style={{ background: color }}>
          {label}
        </span>
      )}
    </div>
  );
}
