import { useEffect, useRef, useState } from "react";
import EditedView from "./EditedView.jsx";
import RegionBox from "./RegionBox.jsx";
import { FULL } from "./render.js";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const uid = () => Math.random().toString(36).slice(2, 8);
const ft = (s) => {
  s = Math.max(0, s || 0);
  return Math.floor(s / 60) + ":" + (s % 60).toFixed(1).padStart(4, "0");
};
const RATIOS = [
  ["Free", null],
  ["16:9", 16 / 9],
  ["4:3", 4 / 3],
  ["1:1", 1],
  ["9:16", 9 / 16],
];
const NONE = {};

// Re-express blur and zoom areas when the crop changes so they stay on the same content.
function remap(items, oc, nc, zoom) {
  return items.map((r) => {
    const x = (oc.x + r.x * oc.w - nc.x) / nc.w,
      y = (oc.y + r.y * oc.h - nc.y) / nc.h,
      w = (r.w * oc.w) / nc.w,
      h = (r.h * oc.h) / nc.h;
    if (zoom) {
      const s = clamp((w + h) / 2, 0.1, 1),
        cx = clamp(x + w / 2, s / 2, 1 - s / 2),
        cy = clamp(y + h / 2, s / 2, 1 - s / 2);
      return { ...r, x: cx - s / 2, y: cy - s / 2, w: s, h: s };
    }
    const nx = clamp(x, 0, 0.96),
      ny = clamp(y, 0, 0.96);
    return {
      ...r,
      x: nx,
      y: ny,
      w: clamp(w, 0.04, 1 - nx),
      h: clamp(h, 0.04, 1 - ny),
    };
  });
}

export default function EditStep({
  vid,
  dims,
  dur,
  edits,
  setEdits,
  onBack,
  onNext,
}) {
  const [tool, setTool] = useState("crop"),
    [sel, setSel] = useState(null);
  const [cropping, setCropping] = useState(false),
    [draft, setDraft] = useState(null),
    [ratio, setRatio] = useState(null);
  const [t, setT] = useState(0),
    [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!vid) return;
    vid.pause();
    vid.currentTime = 0;
    setT(0);
    const up = () => setT(vid.currentTime),
      end = () => setPlaying(false);
    vid.addEventListener("timeupdate", up);
    vid.addEventListener("seeked", up);
    vid.addEventListener("ended", end);
    return () => {
      vid.pause();
      vid.removeEventListener("timeupdate", up);
      vid.removeEventListener("seeked", up);
      vid.removeEventListener("ended", end);
    };
  }, [vid]);

  const seek = (v) => {
    vid.currentTime = v;
    setT(v);
  };
  const toggle = () => {
    if (playing) {
      vid.pause();
      setPlaying(false);
    } else {
      vid.play();
      setPlaying(true);
    }
  };
  const pauseAt = (v) => {
    vid.pause();
    setPlaying(false);
    seek(v);
  };
  const items = tool === "blur" ? edits.blurs : edits.zooms;
  const selItem = !cropping && items.find((i) => i.id === sel);
  const aspect = dims.w / dims.h;
  const cropRatioN = ratio ? ratio / aspect : null;

  const setItems = (kind, list) =>
    setEdits({ ...edits, [kind === "blur" ? "blurs" : "zooms"]: list });
  const update = (kind, id, patch) =>
    setItems(
      kind,
      (kind === "blur" ? edits.blurs : edits.zooms).map((i) =>
        i.id === id ? { ...i, ...patch } : i,
      ),
    );
  const add = (kind) => {
    const len = Math.min(3, dur),
      start = clamp(t, 0, Math.max(0, dur - len));
    const it =
      kind === "blur"
        ? {
            id: uid(),
            x: 0.3,
            y: 0.42,
            w: 0.4,
            h: 0.12,
            start,
            end: start + len,
          }
        : {
            id: uid(),
            x: 0.25,
            y: 0.25,
            w: 0.5,
            h: 0.5,
            start,
            end: start + len,
          };
    setItems(kind, [...(kind === "blur" ? edits.blurs : edits.zooms), it]);
    setSel(it.id);
    pauseAt(start + 0.2);
  };
  const remove = (kind, id) => {
    setItems(
      kind,
      (kind === "blur" ? edits.blurs : edits.zooms).filter((i) => i.id !== id),
    );
    setSel(null);
  };
  const choose = (kind, i) => {
    setTool(kind);
    setSel(i.id);
    pauseAt(i.start + 0.2);
  };

  const startCrop = () => {
    setDraft(edits.crop || { x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
    setRatio(null);
    setCropping(true);
    setSel(null);
  };
  const applyCrop = (c) => {
    const oc = edits.crop || FULL,
      nc = c || FULL;
    setEdits({
      crop: c,
      blurs: remap(edits.blurs, oc, nc, false),
      zooms: remap(edits.zooms, oc, nc, true),
    });
    setCropping(false);
  };
  const pickRatio = (name, r) => {
    setRatio(r);
    if (!r || !draft) return;
    const rn = r / aspect,
      w = Math.min(draft.w, draft.h * rn, 1),
      h = w / rn;
    setDraft({
      x: clamp(draft.x, 0, 1 - w),
      y: clamp(draft.y, 0, 1 - h),
      w,
      h,
    });
  };
  const tabs = [
    ["crop", "Crop"],
    ["blur", "Blur"],
    ["zoom", "Zoom"],
  ];
  const lanes = [
    ...edits.blurs.map((b) => ({ ...b, k: "blur" })),
    ...edits.zooms.map((z) => ({ ...z, k: "zoom" })),
  ];
  const n = edits.blurs.length + edits.zooms.length + (edits.crop ? 1 : 0);

  return (
    <>
      <section className="col">
        <EditedView video={vid} edits={cropping ? NONE : edits}>
          {cropping && draft && (
            <RegionBox
              rect={draft}
              onChange={setDraft}
              ratio={cropRatioN}
              color="#0000D2"
              label="Crop"
            />
          )}
          {selItem && tool === "blur" && (
            <RegionBox
              rect={selItem}
              onChange={(r) => update("blur", selItem.id, r)}
              color="#00A8FF"
              label="Blur"
            />
          )}
          {selItem && tool === "zoom" && (
            <RegionBox
              rect={selItem}
              onChange={(r) => update("zoom", selItem.id, r)}
              ratio={1}
              color="#0000D2"
              label="Zoom"
            />
          )}
        </EditedView>
        <div className="card tl">
          <button
            className="btn sm"
            style={{ width: "auto" }}
            onClick={toggle}
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <input
            type="range"
            aria-label="Playhead"
            min={0}
            max={dur || 1}
            step={0.05}
            value={t}
            onChange={(e) => {
              vid.pause();
              setPlaying(false);
              seek(+e.target.value);
            }}
          />
          <span className="note tnum">{ft(t)}</span>
        </div>
        <div className="track" aria-label="Edit timeline">
          {lanes.map((i) => (
            <button
              key={i.id}
              className={"tb " + i.k + (sel === i.id ? " on" : "")}
              aria-label={i.k + " " + ft(i.start) + " to " + ft(i.end)}
              style={{
                left: (i.start / dur) * 100 + "%",
                width: Math.max(1.5, ((i.end - i.start) / dur) * 100) + "%",
              }}
              onClick={() => choose(i.k, i)}
            />
          ))}
          <i className="head" style={{ left: (t / dur) * 100 + "%" }} />
        </div>
        <p className="note">
          <b className="dot blur" /> Blur &nbsp; <b className="dot zoom" /> Zoom
          &nbsp; Tap a bar to edit it.
        </p>
      </section>

      <aside className="card side stack">
        <div>
          <h2 className="s">Edit your recording</h2>
          <p>
            All optional. Skip straight to the next step if it needs no changes.
          </p>
        </div>
        <div className="seg" role="tablist" aria-label="Edit tools">
          {tabs.map(([k, name]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tool === k}
              className={tool === k ? "on" : ""}
              disabled={cropping && k !== "crop"}
              onClick={() => {
                setTool(k);
                setSel(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>

        {tool === "crop" &&
          (cropping ? (
            <>
              <p>
                Drag the box over the part of the screen you want to keep. Drag
                a corner to resize.
              </p>
              <div className="chips" role="radiogroup" aria-label="Crop shape">
                {RATIOS.map(([nm, r]) => (
                  <button
                    key={nm}
                    role="radio"
                    aria-checked={ratio === r}
                    className={ratio === r ? "on" : ""}
                    onClick={() => pickRatio(nm, r)}
                  >
                    {nm}
                  </button>
                ))}
              </div>
              <div className="row">
                <button className="btn" onClick={() => applyCrop(draft)}>
                  Apply crop
                </button>
                <button className="btn o" onClick={() => setCropping(false)}>
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                {edits.crop
                  ? "Cropped to " +
                    Math.round(edits.crop.w * 100) +
                    "% wide by " +
                    Math.round(edits.crop.h * 100) +
                    "% tall."
                  : "Cut away parts of the screen you do not need, such as a browser bar or a side panel."}
              </p>
              <button className="btn" onClick={startCrop}>
                {edits.crop ? "Change crop area" : "Set crop area"}
              </button>
              {edits.crop && (
                <button className="btn o" onClick={() => applyCrop(null)}>
                  Remove crop
                </button>
              )}
            </>
          ))}

        {tool !== "crop" && !cropping && (
          <>
            <p>
              {tool === "blur"
                ? "Hide private details such as domain names, emails or numbers. Pick a time and drag the box over it."
                : "Zoom in on the part being talked about. The video glides in, holds, then glides back out."}
            </p>
            <button className="btn" onClick={() => add(tool)}>
              {tool === "blur"
                ? "Add blur at current time"
                : "Add zoom at current time"}
            </button>
            {items.length > 0 && (
              <ul className="items">
                {items.map((i, ix) => (
                  <li key={i.id}>
                    <button
                      className={"item" + (sel === i.id ? " on" : "")}
                      onClick={() => choose(tool, i)}
                    >
                      <b>
                        {tool === "blur" ? "Blur" : "Zoom"} {ix + 1}
                      </b>
                      <span>
                        {ft(i.start)} to {ft(i.end)}
                        {tool === "zoom"
                          ? " · " + (1 / i.w).toFixed(1) + "×"
                          : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {selItem && (
              <div className="stack" style={{ gap: 14 }}>
                <div>
                  <label className="note" htmlFor="st">
                    Starts at {ft(selItem.start)}
                  </label>
                  <input
                    id="st"
                    type="range"
                    min={0}
                    max={dur}
                    step={0.1}
                    value={selItem.start}
                    onChange={(e) => {
                      const v = Math.min(+e.target.value, selItem.end - 1);
                      update(tool, selItem.id, { start: v });
                      seek(v + 0.2);
                    }}
                  />
                </div>
                <div>
                  <label className="note" htmlFor="en">
                    Ends at {ft(selItem.end)}
                  </label>
                  <input
                    id="en"
                    type="range"
                    min={0}
                    max={dur}
                    step={0.1}
                    value={selItem.end}
                    onChange={(e) => {
                      const v = Math.max(+e.target.value, selItem.start + 1);
                      update(tool, selItem.id, { end: v });
                      seek(Math.max(0, v - 0.2));
                    }}
                  />
                </div>
                <button
                  className="btn o"
                  onClick={() => remove(tool, selItem.id)}
                >
                  Delete this {tool}
                </button>
              </div>
            )}
          </>
        )}

        <div className="row" style={{ marginTop: 4 }}>
          <button className="btn o" disabled={cropping} onClick={onBack}>
            Back
          </button>
          <button className="btn" disabled={cropping} onClick={onNext}>
            {n ? "Continue" : "Skip editing"}
          </button>
        </div>
      </aside>
    </>
  );
}
