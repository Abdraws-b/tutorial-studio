import { useEffect, useRef, useState } from "react";
import { createRenderer } from "./edit/render.js";
import { paintFramed, paintCover, seekTo, toJpeg } from "./edit/cover.js";

// Pick the main preview (cover) image: a moment from the video, or a picture from the computer.
export default function CoverCard({
  vid,
  edits,
  trim,
  onCover,
  disabled,
  init,
  onState,
  onImageFile,
}) {
  const cv = useRef(),
    ed = useRef(edits),
    [mode, setMode] = useState(init?.mode || "frame"),
    [t, setT] = useState(init?.t ?? null),
    [img, setImg] = useState(null),
    [err, setErr] = useState("");
  ed.current = edits;
  useEffect(() => {
    if (init?.imgFile)
      createImageBitmap(init.imgFile)
        .then(setImg)
        .catch(() => {});
  }, []);
  useEffect(() => {
    onState?.({ mode, t });
  }, [mode, t]);
  const key = JSON.stringify(edits);
  useEffect(() => {
    if (t == null && trim[1] > 0) setT(trim[0] + (trim[1] - trim[0]) * 0.3);
  }, [trim]);
  useEffect(() => {
    if (
      !vid ||
      !cv.current ||
      (mode === "frame" && t == null) ||
      (mode === "upload" && !img)
    )
      return;
    let dead = false;
    const id = setTimeout(async () => {
      const c = cv.current,
        ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.width, c.height);
      if (mode === "frame") {
        vid.pause();
        await seekTo(vid, t);
        await new Promise((r) => requestAnimationFrame(r));
        const fr = createRenderer(vid, () => ed.current).draw(vid.currentTime);
        paintFramed(ctx, fr, c.width, c.height);
      } else paintCover(ctx, img, c.width, c.height);
      const blob = await toJpeg(c);
      if (!dead && blob) onCover({ blob, url: URL.createObjectURL(blob) });
    }, 200);
    return () => {
      dead = true;
      clearTimeout(id);
    };
  }, [vid, mode, t, img, key]);

  const pick = async (f) => {
    if (!f) return;
    if (!f.type.startsWith("image/"))
      return setErr("Please choose an image file (JPG or PNG).");
    if (f.size > 15 * 1024 * 1024)
      return setErr("That image is over 15 MB. Please choose a smaller one.");
    try {
      setImg(await createImageBitmap(f));
      setErr("");
      onImageFile?.(f);
    } catch {
      setErr("That image could not be opened.");
    }
  };
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div>
        <span className="lab" style={{ margin: 0 }}>
          Main preview image
        </span>
        <p className="note" style={{ marginTop: 4 }}>
          The cover picture for your video. You can download it as a JPG and use
          it as the thumbnail.
        </p>
      </div>
      <div className="seg" role="radiogroup" aria-label="Cover source">
        <button
          role="radio"
          aria-checked={mode === "frame"}
          className={mode === "frame" ? "on" : ""}
          disabled={disabled}
          onClick={() => setMode("frame")}
        >
          From the video
        </button>
        <button
          role="radio"
          aria-checked={mode === "upload"}
          className={mode === "upload" ? "on" : ""}
          disabled={disabled}
          onClick={() => setMode("upload")}
        >
          Upload image
        </button>
      </div>
      <canvas
        ref={cv}
        width={1280}
        height={720}
        className="coverc"
        aria-label="Cover image preview"
      />
      {mode === "frame" ? (
        <div>
          <label className="note" htmlFor="cvt">
            Moment: {t == null ? "" : t.toFixed(1)} s
          </label>
          <input
            id="cvt"
            type="range"
            disabled={disabled}
            min={trim[0]}
            max={Math.max(trim[1], trim[0] + 0.1)}
            step={0.1}
            value={t ?? trim[0]}
            onChange={(e) => setT(+e.target.value)}
          />
        </div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <label
            className="btn o"
            style={{ cursor: "pointer", textAlign: "center" }}
          >
            {img ? "Choose a different image" : "Choose an image"}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => pick(e.target.files[0])}
            />
          </label>
          <p className="note">
            Best size is 1280 by 720 pixels. Other shapes are cropped to fit.
          </p>
        </div>
      )}
      {err && (
        <div className="err" role="alert">
          {err}
        </div>
      )}
    </div>
  );
}
