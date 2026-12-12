import { useEffect, useRef, useState } from "react";
import {
  PRESETS,
  estimateBytes,
  settingsForTarget,
  probeVideo,
  compressVideo,
} from "./engine.js";

const mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 2 : 1) + " MB";
const clock = (s) => {
  s = Math.max(0, Math.round(s));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
const MAX = 2 * 1024 * 1024 * 1024;

// Makes an already finished video much smaller. Works on MP4 or WebM, and runs inside the browser.
export default function CompressTool({ initial, onClose }) {
  const [file, setFile] = useState(initial?.blob || null),
    [name, setName] = useState(initial?.name || ""),
    [info, setInfo] = useState(null);
  const [mode, setMode] = useState("preset"),
    [preset, setPreset] = useState("great"),
    [target, setTarget] = useState(10),
    [format, setFormat] = useState("auto");
  const [phase, setPhase] = useState("idle"),
    [prog, setProg] = useState(0),
    [stage, setStage] = useState("Compressing"),
    [res, setRes] = useState(null),
    [err, setErr] = useState("");
  const [over, setOver] = useState(false),
    abort = useRef(),
    srcUrl = useRef(""),
    resRef = useRef(null);
  resRef.current = res;

  useEffect(() => {
    if (!file) return;
    let dead = false;
    setInfo(null);
    setErr("");
    if (srcUrl.current) URL.revokeObjectURL(srcUrl.current);
    srcUrl.current = URL.createObjectURL(file);
    probeVideo(file)
      .then((i) => {
        if (!dead) setInfo({ ...i, size: file.size });
      })
      .catch((e) => {
        if (!dead) setErr(e.message);
      });
    return () => {
      dead = true;
    };
  }, [file]);
  useEffect(
    () => () => {
      if (srcUrl.current) URL.revokeObjectURL(srcUrl.current);
      if (resRef.current) URL.revokeObjectURL(resRef.current.url);
    },
    [],
  );
  useEffect(() => {
    if (phase !== "work") return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  const pick = (f) => {
    if (!f) return;
    if (!(f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name)))
      return setErr("Please choose a video file such as MP4 or WebM.");
    if (f.size > MAX)
      return setErr("That file is over 2 GB. Please choose a smaller one.");
    if (res) {
      URL.revokeObjectURL(res.url);
      setRes(null);
    }
    setPhase("idle");
    setFile(f);
    setName(f.name);
  };

  const origKbps = info ? (info.size * 8) / 1000 / info.dur : 0;
  const settings = !info
    ? null
    : mode === "preset"
      ? (() => {
          const p = PRESETS.find((x) => x.id === preset);
          return {
            h: Math.min(p.h, info.h),
            v: Math.max(80, Math.min(p.v, Math.round(origKbps * 0.85 - p.a))),
            a: p.a,
            fps: p.fps,
            mono: !!p.mono,
            qv: p.qv,
            qa: p.qa,
          };
        })()
      : settingsForTarget(Math.max(0.5, +target || 1), info.dur, info.h);
  const est = settings ? estimateBytes(settings.v, settings.a, info.dur) : 0;

  async function run() {
    setErr("");
    setPhase("work");
    setProg(0);
    setStage("Compressing");
    abort.current = new AbortController();
    try {
      const r = await compressVideo({
        file,
        height: settings.h,
        vkbps: settings.v,
        akbps: settings.a,
        fps: settings.fps,
        mono: settings.mono,
        qv: settings.qv,
        qa: settings.qa,
        format,
        targetBytes:
          mode === "target" ? Math.max(0.5, +target || 1) * 1048576 : undefined,
        capBytes: mode === "preset" ? est * 1.25 : undefined,
        onProgress: (p, l) => {
          setProg(p);
          if (l) setStage(l);
        },
        signal: abort.current.signal,
      });
      setRes(r);
      setPhase("done");
    } catch (e) {
      if (e.name !== "AbortError")
        setErr(e.message || "Compression failed. Please try again.");
      setPhase("idle");
    }
  }
  const save = () => {
    const a = document.createElement("a");
    a.href = res.url;
    a.download =
      (name || "video").replace(/\.[^.]+$/, "") + "-small." + res.ext;
    a.click();
  };
  const again = () => {
    URL.revokeObjectURL(res.url);
    setRes(null);
    setPhase("idle");
  };
  const busy = phase === "work";

  return (
    <>
      <section className="col stack">
        <div className="card stack">
          <div>
            <h2>Compress a video</h2>
            <p>
              Make a finished video much smaller so it is easy to upload, share
              and load on your website. MP4 or WebM, both work.
            </p>
          </div>
          {!file ? (
            <div
              className={"drop" + (over ? " over" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                pick(e.dataTransfer.files[0]);
              }}
            >
              <div style={{ fontSize: 20, fontWeight: 600 }}>
                Drop a video here
              </div>
              <p>MP4 or WebM, up to 2 GB</p>
              <label
                className="btn o"
                style={{ width: "auto", cursor: "pointer" }}
              >
                Choose video
                <input
                  type="file"
                  accept="video/*,.mp4,.webm,.mov"
                  hidden
                  onChange={(e) => pick(e.target.files[0])}
                />
              </label>
            </div>
          ) : (
            <>
              <div className="vid">
                <video
                  key={srcUrl.current}
                  src={srcUrl.current}
                  controls
                  playsInline
                />
              </div>
              <div className="cstats">
                <div>
                  <span>File</span>
                  <b>{name || "video"}</b>
                </div>
                <div>
                  <span>Size now</span>
                  <b>{mb(file.size)}</b>
                </div>
                <div>
                  <span>Length</span>
                  <b>{info ? clock(info.dur) : "..."}</b>
                </div>
                <div>
                  <span>Picture</span>
                  <b>{info ? info.w + " x " + info.h : "..."}</b>
                </div>
              </div>
              {!busy && (
                <label
                  className="btn o"
                  style={{ cursor: "pointer", textAlign: "center" }}
                >
                  Choose a different video
                  <input
                    type="file"
                    accept="video/*,.mp4,.webm,.mov"
                    hidden
                    onChange={(e) => pick(e.target.files[0])}
                  />
                </label>
              )}
            </>
          )}
          {err && (
            <div className="err" role="alert">
              {err}
            </div>
          )}
        </div>
      </section>

      <aside className="card side stack">
        {phase !== "done" ? (
          <>
            <div className="seg" role="tablist" aria-label="Compression type">
              {[
                ["preset", "Quality"],
                ["target", "Target size"],
              ].map(([k, n]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={mode === k}
                  className={mode === k ? "on" : ""}
                  disabled={busy}
                  onClick={() => setMode(k)}
                >
                  {n}
                </button>
              ))}
            </div>
            {mode === "preset" ? (
              <div className="opts" role="radiogroup" aria-label="Quality">
                {PRESETS.map((p) => {
                  const ok =
                    !info || p.h <= info.h + 1 || p.id === "micro" || true;
                  const e = info
                    ? estimateBytes(
                        Math.max(
                          80,
                          Math.min(p.v, Math.round(origKbps * 0.75 - p.a)),
                        ),
                        p.a,
                        info.dur,
                      )
                    : 0;
                  return (
                    <label
                      key={p.id}
                      className={"opt" + (preset === p.id ? " sel" : "")}
                    >
                      <input
                        type="radio"
                        name="q"
                        checked={preset === p.id}
                        disabled={busy || !ok}
                        onChange={() => setPreset(p.id)}
                      />
                      <div>
                        <b>
                          {p.name}
                          {info ? ", up to " + mb(e) : ""}
                        </b>
                        <span>{p.desc}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                <div>
                  <label className="lab" htmlFor="tg">
                    Aim for about (MB)
                  </label>
                  <input
                    id="tg"
                    className="in"
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={target}
                    disabled={busy}
                    onChange={(e) => setTarget(e.target.value)}
                  />
                </div>
                {settings && (
                  <p className="note">
                    {settings.tooSmall
                      ? "That is very small for this length. The picture will look rough. Try a larger size."
                      : "Picture " +
                        settings.h +
                        "p at about " +
                        (settings.v + settings.a) +
                        " kbps."}
                  </p>
                )}
              </div>
            )}
            <div>
              <span className="lab">Save as</span>
              <div className="seg" role="radiogroup" aria-label="Output format">
                {[
                  ["auto", "Same"],
                  ["mp4", "MP4"],
                  ["web", "WebM"],
                ].map(([k, n]) => (
                  <button
                    key={k}
                    role="radio"
                    aria-checked={format === k}
                    className={format === k ? "on" : ""}
                    disabled={busy}
                    onClick={() => setFormat(k)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            {info && settings && (
              <p className="note">
                <b>
                  {mode === "target" ? "Aim: about " : "Up to about "}
                  {mb(est)}
                </b>{" "}
                (now {mb(file.size)}). Screen recordings usually come out
                smaller than this, because still moments cost almost nothing.
              </p>
            )}
            {info && (
              <p className="note">
                Compressing takes roughly half as long as the video plays (about{" "}
                {clock(info.dur / 2)}). Keep this tab open and in view.
              </p>
            )}
            {busy ? (
              <>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(prog * 100)}
                >
                  <div className="prog-head">
                    <span>{stage}</span>
                    <b>{Math.round(prog * 100)}%</b>
                  </div>
                  <div className="pbar">
                    <i style={{ width: prog * 100 + "%" }} />
                  </div>
                </div>
                <button
                  className="btn o"
                  onClick={() => abort.current?.abort()}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                className="btn"
                disabled={!file || !info || !settings}
                onClick={run}
              >
                Compress video
              </button>
            )}
          </>
        ) : (
          <>
            <div>
              <h2 className="s">Your smaller video</h2>
            </div>
            <div className="cstats big">
              <div>
                <span>Before</span>
                <b>{mb(file.size)}</b>
              </div>
              <div>
                <span>After</span>
                <b>{mb(res.size)}</b>
              </div>
              <div>
                <span>Saved</span>
                <b>
                  {res.size < file.size
                    ? Math.round((1 - res.size / file.size) * 100) + "%"
                    : "0%"}
                </b>
              </div>
            </div>
            {res.size >= file.size && (
              <div className="err" role="status">
                This video was already small, so it did not shrink. Try a
                smaller quality setting.
              </div>
            )}
            {res.fellBack && (
              <div className="ok-box">
                Your browser could not make that format, so it saved as{" "}
                {res.ext.toUpperCase()}.
              </div>
            )}
            <div className="vid">
              <video key={res.url} src={res.url} controls playsInline />
            </div>
            <button className="btn" onClick={save}>
              Download {res.ext.toUpperCase()}
            </button>
            <button className="btn o" onClick={again}>
              Try different settings
            </button>
          </>
        )}
        <button className="btn o" disabled={busy} onClick={onClose}>
          Back
        </button>
      </aside>
    </>
  );
}
