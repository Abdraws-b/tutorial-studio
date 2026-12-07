import { useEffect, useRef, useState } from "react";
import { INTROS, OUTROS, styleAsset } from "./catalog.js";
import { layoutTitle, drawTitle } from "./titleOverlay.js";

const HOLD = { intro: 4.9, outro: 5.6 };

// Pick an intro or outro by thumbnail.
export function StyleCards({ kind, value, onChange }) {
  const items = kind === "intro" ? INTROS : OUTROS;
  return (
    <div
      className="sgrid"
      role="radiogroup"
      aria-label={kind === "intro" ? "Intro style" : "Outro style"}
    >
      {items.map((s) => (
        <button
          key={s.id}
          role="radio"
          aria-checked={value === s.id}
          className={"scard" + (value === s.id ? " on" : "")}
          onClick={() => onChange(s.id)}
        >
          <img src={styleAsset(kind, s.id, "jpg")} alt="" loading="lazy" />
          <b>{s.name}</b>
          <span>{s.desc}</span>
          {s.mascot && <i className="mtag">Mascot</i>}
        </button>
      ))}
    </div>
  );
}

// Plays the chosen intro or outro with the typed title drawn on top, exactly as it will appear in the video.
export function StylePreview({ kind, id, title, subtitle }) {
  const v = useRef(),
    cv = useRef(),
    live = useRef({});
  const [playing, setPlaying] = useState(false);
  live.current = {
    title,
    subtitle,
    spec: kind === "intro" ? INTROS.find((i) => i.id === id)?.spec : null,
  };

  useEffect(() => {
    const vid = v.current,
      ctx = cv.current.getContext("2d"),
      meas = document.createElement("canvas").getContext("2d");
    let raf,
      L = null,
      key = "",
      dead = false;
    const hold = () => {
      vid.pause();
      vid.currentTime = HOLD[kind];
      setPlaying(false);
    };
    const onMeta = () => {
      vid.currentTime = HOLD[kind];
    };
    vid.addEventListener("loadedmetadata", onMeta);
    vid.src = styleAsset(kind, id, "webm");
    vid.load();
    setPlaying(false);
    Promise.all(
      ["700 80px Poppins", "600 28px Poppins", "500 36px Poppins"].map((f) =>
        document.fonts.load(f),
      ),
    ).catch(() => {});
    const draw = () => {
      if (dead) return;
      if (!vid.paused && vid.currentTime >= HOLD[kind]) hold();
      ctx.drawImage(vid, 0, 0, 960, 540);
      const { title, subtitle, spec } = live.current;
      if (spec) {
        const k = title + "|" + spec.maxW;
        if (k !== key) {
          key = k;
          L = layoutTitle(meas, title, spec.maxW);
        }
        ctx.save();
        ctx.scale(0.5, 0.5);
        drawTitle(ctx, vid.currentTime, L, subtitle, spec);
        ctx.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      vid.pause();
      vid.removeEventListener("loadedmetadata", onMeta);
    };
  }, [kind, id]);

  const replay = () => {
    const vid = v.current;
    vid.currentTime = 0;
    vid.play().catch(() => {});
    setPlaying(true);
  };
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="pvbox">
        <canvas
          ref={cv}
          width={960}
          height={540}
          aria-label={(kind === "intro" ? "Intro" : "Outro") + " preview"}
        />
      </div>
      <video
        ref={v}
        muted
        playsInline
        preload="auto"
        style={{ display: "none" }}
      />
      <button className="btn o" disabled={playing} onClick={replay}>
        {playing ? "Playing..." : "Play " + kind + " preview"}
      </button>
    </div>
  );
}
