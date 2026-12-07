import { useEffect, useRef, useState } from "react";
import { createRenderer } from "./render.js";

// Shows the source video with the chosen edits applied, drawn live onto a canvas.
export default function EditedView({ video, edits, children }) {
  const cv = useRef(),
    ed = useRef(edits),
    [ratio, setRatio] = useState(16 / 9);
  ed.current = edits;
  const cropKey = JSON.stringify(edits.crop || null);
  useEffect(() => {
    if (!video) return;
    let raf,
      r = null;
    const init = () => {
      if (!video.videoWidth) return;
      r = createRenderer(video, () => ed.current);
      cv.current.width = r.W;
      cv.current.height = r.H;
      setRatio(r.W / r.H);
    };
    if (video.readyState >= 1) init();
    else video.addEventListener("loadedmetadata", init, { once: true });
    const ctx = cv.current.getContext("2d");
    const tick = () => {
      if (r) ctx.drawImage(r.draw(video.currentTime), 0, 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      video.removeEventListener("loadedmetadata", init);
    };
  }, [video, cropKey]);
  return (
    <div
      className="stagebox"
      style={{
        aspectRatio: ratio,
        width: `min(100%, ${(ratio * 64).toFixed(1)}vh)`,
      }}
    >
      <canvas ref={cv} />
      {children}
    </div>
  );
}
