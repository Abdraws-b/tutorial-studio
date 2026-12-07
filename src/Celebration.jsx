import { useEffect, useRef } from "react";

const COLORS = [
  "#FFC83D",
  "#FF4F9A",
  "#2DD4A4",
  "#00A8FF",
  "#0000D2",
  "#82FBF2",
  "#FF7A3D",
  "#9B5DE5",
];
const rand = (a, b) => a + Math.random() * (b - a);

function spawn(x, y, side, k) {
  const base = -Math.PI / 2 + (side === "L" ? 0.5 : -0.5);
  return Array.from({ length: innerWidth < 700 ? 80 : 130 }, () => {
    const a = base + rand(-0.5, 0.5),
      sp = rand(13, 31) * k,
      r = Math.random();
    return {
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      w: rand(6, 13),
      h: rand(4, 9),
      rot: rand(0, 6.28),
      vr: rand(-0.4, 0.4),
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
      shape: r < 0.2 ? "dot" : r < 0.45 ? "ribbon" : "rect",
      ph: rand(0, 6.28),
      life: 0,
      max: rand(170, 260),
    };
  });
}

function Popper({ id, side, mouthRef }) {
  return (
    <div className={"popper " + side} aria-hidden="true">
      <svg viewBox="0 0 120 220" width="150">
        <defs>
          <clipPath id={id}>
            <path d="M16 30 L104 30 L74 206 Q60 214 46 206 Z" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id})`}>
          <rect width="120" height="220" fill="#0000D2" />
          <path d="M0 78 L120 44 L120 74 L0 108Z" fill="#00A8FF" />
          <path d="M0 132 L120 98 L120 124 L0 158Z" fill="#82FBF2" />
          <circle cx="34" cy="64" r="5" fill="#FFC83D" />
          <circle cx="84" cy="88" r="5" fill="#FF4F9A" />
          <circle cx="52" cy="118" r="5" fill="#2DD4A4" />
          <circle cx="70" cy="172" r="4" fill="#FFC83D" />
        </g>
        <ellipse cx="60" cy="30" rx="44" ry="10" fill="#0B1F4D" />
        <ellipse cx="60" cy="31" rx="37" ry="6" fill="#16296B" />
      </svg>
      <span className="mouth" ref={mouthRef} />
    </div>
  );
}

export default function Celebration({ size, onClose }) {
  const cv = useRef(),
    mL = useRef(),
    mR = useRef(),
    btn = useRef();
  useEffect(() => {
    btn.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return () => window.removeEventListener("keydown", onKey);

    const c = cv.current,
      ctx = c.getContext("2d"),
      dpr = window.devicePixelRatio || 1;
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    let parts = [],
      raf,
      last = performance.now();
    const fire = () => {
      for (const [ref, side] of [
        [mL, "L"],
        [mR, "R"],
      ]) {
        let r = ref.current.getBoundingClientRect();
        if (!r.width && !r.height)
          r = {
            left: side === "L" ? innerWidth * 0.1 : innerWidth * 0.9,
            top: innerHeight - 10,
          };
        parts.push(
          ...spawn(
            r.left,
            r.top,
            side,
            Math.max(0.45, Math.min(1, innerWidth / 1100)),
          ),
        );
      }
    };
    const timer = setTimeout(fire, 450);
    const tick = (now) => {
      const dt = Math.min(2, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter((p) => p.life < p.max && p.y < innerHeight + 40);
      for (const p of parts) {
        p.vx *= Math.pow(0.985, dt);
        p.vy = p.vy * Math.pow(0.99, dt) + 0.38 * dt;
        p.x += p.vx * dt + Math.sin(p.life * 0.08 + p.ph) * 0.6;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.life += dt;
        ctx.save();
        ctx.globalAlpha =
          p.life > p.max - 40 ? Math.max(0, (p.max - p.life) / 40) : 1;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = ctx.strokeStyle = p.c;
        const flip = Math.cos(p.life * 0.15 + p.ph);
        if (p.shape === "dot") {
          ctx.beginPath();
          ctx.arc(0, 0, p.h * 0.6, 0, 6.3);
          ctx.fill();
        } else if (p.shape === "ribbon") {
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-14, 0);
          ctx.quadraticCurveTo(0, 12 * flip, 14, 0);
          ctx.stroke();
        } else {
          ctx.scale(1, flip);
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      className="celebrate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cel-t"
    >
      <canvas ref={cv} className="confetti" aria-hidden="true" />
      <Popper id="cl" side="l" mouthRef={mL} />
      <Popper id="cr" side="r" mouthRef={mR} />
      <div className="cel-card">
        <div className="badge-ok">
          <svg
            width="52"
            height="52"
            viewBox="0 0 52 52"
            fill="none"
            stroke="#0B1F4D"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path className="tick" d="M13 27 L22 36 L40 16" />
          </svg>
        </div>
        <h2 id="cel-t">Your video is ready</h2>
        <p>
          Merged with the intro and outro ({size}). Take a look, then download
          it.
        </p>
        <button
          ref={btn}
          className="btn"
          style={{ marginTop: 24 }}
          onClick={onClose}
        >
          Watch your video
        </button>
      </div>
    </div>
  );
}
