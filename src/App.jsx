import { useEffect, useRef, useState } from "react";
import { mergeVideo, voiceAutoGain } from "./merge/engine.js";
import Celebration from "./Celebration.jsx";
import EditStep from "./edit/EditStep.jsx";
import EditedView from "./edit/EditedView.jsx";
import { denoiseBlob } from "./audio/denoise.js";
import MusicPicker from "./audio/MusicPicker.jsx";
import { trackUrl, isTrack } from "./audio/tracks.js";
import { stitchVoice } from "./audio/stitch.js";
import { seekTo } from "./edit/cover.js";
import Teleprompter from "./Teleprompter.jsx";
import CompressTool from "./compress/CompressTool.jsx";
import { analyseAudioFile, AUDIO_MAX, fmtDur } from "./audio/custom.js";
import CoverCard from "./CoverCard.jsx";
import ConfirmDialog from "./session/ConfirmDialog.jsx";
import * as store from "./session/store.js";
import { StyleCards, StylePreview } from "./styles/StylePicker.jsx";

const STEPS = ["Upload", "Edit", "Title", "Voiceover", "Export"];
const MAX = 500 * 1024 * 1024;
const NO_EDITS = { crop: null, blurs: [], zooms: [] };
const HIDDEN = {
  position: "fixed",
  left: 0,
  top: 0,
  width: 2,
  height: 2,
  opacity: 0,
  pointerEvents: "none",
};
const fmt = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
const mb = (n) => (n / 1048576).toFixed(1) + " MB";

function Shell({
  step,
  children,
  save,
  hasWork,
  onNew,
  onCompress,
  hideSteps,
  banner,
}) {
  return (
    <div className="app">
      <header className="top">
        <img className="logo" src="logo.png" alt="G Online Sites" />
        <span className="sep" />
        <span className="tool">Tutorial Studio</span>
        {(hasWork || onCompress) && (
          <div className="top-right">
            {save?.state && (
              <span className={"saved " + save.state} role="status">
                <i aria-hidden="true" />
                <span className="stxt">
                  {save.state === "saving"
                    ? "Saving..."
                    : save.state === "error"
                      ? "Not saved automatically"
                      : "Saved on this computer"}
                </span>
              </span>
            )}
            {onCompress && (
              <button className="btn o sm newbtn hide-sm" onClick={onCompress}>
                Compress video
              </button>
            )}
            {hasWork && onNew && (
              <button className="btn o sm newbtn" onClick={onNew}>
                New video
              </button>
            )}
          </div>
        )}
      </header>
      {!hideSteps && (
        <nav className="steps" aria-label="Progress">
          {STEPS.map((n, i) => (
            <div
              key={n}
              className={"st " + (i < step ? "ok" : i === step ? "on" : "")}
              aria-current={i === step ? "step" : undefined}
            >
              <span className="n">
                {i < step ? (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-label="Done"
                  >
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <span className="lbl">{n}</span>
            </div>
          ))}
        </nav>
      )}
      {banner}
      <main className="main">{children}</main>
      <footer className="credit">
        <span className="rule" />
        <p>
          Designed and developed by <b>Bernard Kumi Aboagye</b>
        </p>
      </footer>
    </div>
  );
}

function Upload({ file, tall, onFile, onNext, onCompress }) {
  const [over, setOver] = useState(false);
  const [err, setErr] = useState("");
  const pick = (f) => {
    if (!f) return;
    if (!(f.type.startsWith("video/") || /\.(mov|mp4)$/i.test(f.name)))
      return setErr("Please choose an MP4 or MOV video.");
    if (f.size > MAX)
      return setErr("This file is over 500 MB. Please trim it first.");
    setErr("");
    onFile(f);
  };
  return (
    <>
      <section className="card col stack">
        <div>
          <h2>Upload your screen recording</h2>
          <p>
            Choose the tutorial recording you want to turn into a finished
            video.
          </p>
        </div>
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
          {file ? (
            <>
              <div style={{ fontSize: 20, fontWeight: 600 }}>{file.name}</div>
              <p>{mb(file.size)}</p>
            </>
          ) : (
            <>
              <div style={{ fontSize: 20, fontWeight: 600 }}>
                Drop your recording here
              </div>
              <p>MP4 or MOV, up to 500 MB</p>
            </>
          )}
          <label className="btn o" style={{ width: "auto", cursor: "pointer" }}>
            {file ? "Choose a different file" : "Choose file"}
            <input
              type="file"
              accept="video/mp4,video/quicktime,.mov,.mp4"
              hidden
              onChange={(e) => pick(e.target.files[0])}
            />
          </label>
        </div>
        {err && (
          <div className="err" role="alert">
            {err}
          </div>
        )}
        {tall && (
          <div className="ok-box">
            Tall (phone-style) recording detected. It will sit centred on a soft
            blurred backdrop so it looks polished in the widescreen video.
          </div>
        )}
        <p className="note">
          Your files never leave this computer. Your work is saved in this
          browser so you can come back to it, until you start a new video.
        </p>
        <button className="btn" disabled={!file} onClick={onNext}>
          Continue
        </button>
      </section>
      <aside className="card side stack">
        <h2 className="s">Before you record</h2>
        <p>
          <b>Use Chrome or Edge.</b> Other browsers may not merge the video.
        </p>
        <p>
          <b>Pick a quiet room.</b> The microphone picks up background noise.
        </p>
        <p>
          <b>Keep this tab open</b> while the video is being merged.
        </p>
        <div
          className="stack"
          style={{
            gap: 10,
            borderTop: "1px solid var(--line)",
            paddingTop: 18,
          }}
        >
          <h2 className="s">Already have a finished video?</h2>
          <p>
            Make a large MP4 or WebM much smaller for sharing or your website.
          </p>
          <button className="btn o" onClick={onCompress}>
            Compress a video
          </button>
        </div>
      </aside>
    </>
  );
}

function Title({
  title,
  subtitle,
  setTitle,
  setSubtitle,
  introId,
  setIntroId,
  outroId,
  setOutroId,
  onBack,
  onNext,
}) {
  const [view, setView] = useState("intro");
  return (
    <div className="grid2">
      <section className="card gcard stack">
        <div>
          <h2>Name your tutorial</h2>
          <p>The title appears in the animated intro of your video.</p>
        </div>
        <div>
          <label className="lab" htmlFor="t">
            Tutorial title
          </label>
          <input
            id="t"
            className="in"
            maxLength={60}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div
            className="note"
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: 8,
            }}
          >
            <span>Wraps to two lines automatically</span>
            <span>{title.length} / 60</span>
          </div>
        </div>
        <div>
          <label className="lab" htmlFor="s">
            Subtitle (optional)
          </label>
          <input
            id="s"
            className="in"
            maxLength={70}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
          />
        </div>
        <div className="tipbox">
          <b>Tips for a good title</b>
          <p>
            Start with what the viewer will learn, for example "How to enable
            domain auto renewal". Under 60 characters fits neatly on two lines.
          </p>
        </div>
      </section>

      <section className="card gcard stack g-prev">
        <div className="seg" role="tablist" aria-label="Preview">
          {[
            ["intro", "Intro preview"],
            ["outro", "Outro preview"],
          ].map(([k, n]) => (
            <button
              key={k}
              role="tab"
              aria-selected={view === k}
              className={view === k ? "on" : ""}
              onClick={() => setView(k)}
            >
              {n}
            </button>
          ))}
        </div>
        <StylePreview
          kind={view}
          id={view === "intro" ? introId : outroId}
          title={title}
          subtitle={subtitle}
        />
        <p className="note">
          {view === "intro"
            ? "Your intro with your title. It updates as you type or change the style."
            : "Your outro. It ends every video with your social accounts."}
        </p>
      </section>

      <section className="card gcard stack">
        <div>
          <h2 className="s">Intro style</h2>
          <p>Choose how your video opens.</p>
        </div>
        <StyleCards
          kind="intro"
          value={introId}
          onChange={(id) => {
            setIntroId(id);
            setView("intro");
          }}
        />
      </section>

      <section className="card gcard stack">
        <div>
          <h2 className="s">Outro style</h2>
          <p>Choose how your video ends.</p>
        </div>
        <StyleCards
          kind="outro"
          value={outroId}
          onChange={(id) => {
            setOutroId(id);
            setView("outro");
          }}
        />
        <div className="row gfoot">
          <button className="btn o" onClick={onBack}>
            Back
          </button>
          <button className="btn" disabled={!title.trim()} onClick={onNext}>
            Continue
          </button>
        </div>
      </section>
    </div>
  );
}

function Voiceover({
  vid,
  edits,
  voice,
  voiceUrl,
  script,
  setScript,
  onVoice,
  onBack,
  onNext,
}) {
  const mr = useRef(),
    chunks = useRef([]),
    stream = useRef(),
    ctx = useRef(),
    raf = useRef(),
    ra = useRef(),
    job = useRef({ from: 0, keep: false, lag: 0, stopAt: 0 });
  const [devs, setDevs] = useState([]),
    [dev, setDev] = useState("");
  const [state, setState] = useState("idle"),
    [count, setCount] = useState(3),
    [level, setLevel] = useState(0),
    [err, setErr] = useState("");
  const [t, setT] = useState(0),
    [review, setReview] = useState(false),
    [fixing, setFixing] = useState(false),
    [askAgain, setAskAgain] = useState(false);

  const closeMic = () => {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((x) => x.stop());
    ctx.current?.close();
    stream.current = null;
  };
  async function openMic(id) {
    try {
      closeMic();
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: id ? { exact: id } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      stream.current = s;
      setDevs(
        (await navigator.mediaDevices.enumerateDevices()).filter(
          (d) => d.kind === "audioinput",
        ),
      );
      setDev(s.getAudioTracks()[0].getSettings().deviceId || "");
      const c = new AudioContext();
      ctx.current = c;
      const a = c.createAnalyser();
      a.fftSize = 512;
      c.createMediaStreamSource(s).connect(a);
      const d = new Uint8Array(a.fftSize);
      const tick = () => {
        a.getByteTimeDomainData(d);
        let m = 0;
        for (const x of d) m = Math.max(m, Math.abs(x - 128));
        setLevel(Math.min(1, m / 90));
        raf.current = requestAnimationFrame(tick);
      };
      tick();
      setErr("");
    } catch {
      setErr(
        "Microphone access was blocked. Allow it in your browser and try again.",
      );
    }
  }
  useEffect(() => {
    openMic();
    return closeMic;
  }, []);
  useEffect(() => {
    if (!vid) return;
    vid.pause();
    vid.currentTime = 0;
    setT(0);
    const up = () => setT(vid.currentTime),
      sk = () => {
        setT(vid.currentTime);
        if (ra.current) ra.current.currentTime = vid.currentTime;
      };
    const en = () => {
      if (mr.current?.state === "recording") stop();
      setReview(false);
      ra.current?.pause();
    };
    vid.addEventListener("timeupdate", up);
    vid.addEventListener("seeked", sk);
    vid.addEventListener("ended", en);
    return () => {
      vid.pause();
      ra.current?.pause();
      vid.removeEventListener("timeupdate", up);
      vid.removeEventListener("seeked", sk);
      vid.removeEventListener("ended", en);
    };
  }, [vid]);

  // Record a take. From 0 it makes a fresh voiceover. From later in the video it replaces only that part and keeps the rest.
  async function start(from, keepRest) {
    if (!stream.current) await openMic(dev);
    if (!stream.current) return;
    setReview(false);
    ra.current?.pause();
    setState("count");
    for (let i = 3; i > 0; i--) {
      setCount(i);
      await new Promise((r) => setTimeout(r, 1000));
    }
    vid.muted = true;
    vid.pause();
    await seekTo(vid, from);
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(
      (x) => MediaRecorder.isTypeSupported(x),
    );
    const rec = new MediaRecorder(
      stream.current,
      type ? { mimeType: type } : undefined,
    );
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.onstop = async () => {
      const take = new Blob(chunks.current, { type: rec.mimeType }),
        j = job.current;
      setFixing(true);
      try {
        onVoice(
          await stitchVoice({
            oldBlob: j.keep ? voice : null,
            newBlob: take,
            from: j.from,
            to: j.stopAt,
            lag: j.lag,
          }),
        );
      } catch {
        onVoice(take);
      }
      setFixing(false);
      setState("idle");
    };
    job.current = { from, keep: keepRest, lag: 0, stopAt: from };
    mr.current = rec;
    const t0 = performance.now();
    rec.start();
    await vid.play();
    job.current.lag = (performance.now() - t0) / 1000;
    setState("rec");
  }
  function stop() {
    if (mr.current?.state !== "recording") return;
    job.current.stopAt = vid.currentTime;
    vid.pause();
    mr.current.stop();
  }
  const toggleReview = () => {
    if (review) {
      vid.pause();
      ra.current.pause();
      return setReview(false);
    }
    ra.current.currentTime = vid.currentTime;
    vid.play();
    ra.current.play();
    setReview(true);
  };
  const scrub = (v) => {
    vid.pause();
    ra.current?.pause();
    setReview(false);
    vid.currentTime = v;
    setT(v);
  };
  const bars = Array.from({ length: 10 }, (_, i) =>
    i / 10 < level ? (i < 5 ? "a" : "b") : "",
  );
  const dur = vid?.duration || 0,
    idle = state === "idle" && !fixing;

  return (
    <>
      <section className="col">
        <EditedView video={vid} edits={edits}>
          {state === "count" && (
            <div className="count" aria-live="assertive">
              {count}
            </div>
          )}
          {state === "rec" && <span className="badge">REC</span>}
        </EditedView>
        <audio ref={ra} src={voiceUrl || undefined} preload="auto" />
        <div className="card tl">
          {voice && (
            <button
              className="btn sm"
              style={{ width: "auto" }}
              disabled={!idle}
              onClick={toggleReview}
            >
              {review ? "Pause" : "Play with voiceover"}
            </button>
          )}
          <input
            type="range"
            aria-label="Position in the video"
            min={0}
            max={dur || 1}
            step={0.1}
            value={t}
            disabled={!idle}
            onChange={(e) => scrub(+e.target.value)}
          />
          <span className="note tnum">{fmt(t)}</span>
        </div>
        <Teleprompter
          script={script}
          setScript={setScript}
          progress={dur ? t / dur : 0}
        />
        <p className="note">
          Speak while the video plays. Your blur, crop and zoom edits show as
          you record.
        </p>
      </section>
      <aside className="card side stack">
        <div>
          <h2 className="s">Record voiceover</h2>
          <p>
            {fixing
              ? "Joining your recording..."
              : voice
                ? "Voiceover recorded. Drag the slider to the spot you want to fix, then re-record from there."
                : "Check your microphone, then start."}
          </p>
        </div>
        <div>
          <label className="lab" htmlFor="m">
            Microphone
          </label>
          <select
            id="m"
            className="in"
            style={{ fontSize: 16 }}
            value={dev}
            onChange={(e) => {
              setDev(e.target.value);
              openMic(e.target.value);
            }}
            disabled={state !== "idle"}
          >
            {devs.length ? (
              devs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Microphone"}
                </option>
              ))
            ) : (
              <option>No microphone found</option>
            )}
          </select>
        </div>
        <div>
          <span className="lab">Input level</span>
          <div className="meter" aria-hidden="true">
            {bars.map((c, i) => (
              <i key={i} className={c} style={{ height: 20 + i * 8 + "%" }} />
            ))}
          </div>
        </div>
        {err && (
          <div className="err" role="alert">
            {err}
          </div>
        )}
        {state === "rec" ? (
          <button className="btn" onClick={stop}>
            Stop recording
          </button>
        ) : !voice ? (
          <button
            className="btn"
            disabled={!idle || !!err}
            onClick={() => start(0, false)}
          >
            Start recording (3-second countdown)
          </button>
        ) : (
          <>
            <button
              className="btn"
              disabled={!idle || !!err}
              onClick={() => start(t, true)}
            >
              Re-record from here ({fmt(t)})
            </button>
            <p className="note">
              Your new take replaces the voiceover from {fmt(t)} until you press
              Stop. Everything after that stays as it was.
            </p>
            <button
              className="btn o"
              disabled={!idle || !!err}
              onClick={() => setAskAgain(true)}
            >
              Record again from the start
            </button>
          </>
        )}
        <button className="btn o" disabled={!voice || !idle} onClick={onNext}>
          Continue to export
        </button>
        <button className="btn o" disabled={!idle} onClick={onBack}>
          Back
        </button>
      </aside>
      {askAgain && (
        <ConfirmDialog
          title="Record the whole voiceover again?"
          confirmLabel="Record again"
          danger
          onCancel={() => setAskAgain(false)}
          onConfirm={() => {
            setAskAgain(false);
            start(0, false);
          }}
        >
          <p>
            This replaces your whole voiceover. To fix just one part, use
            Re-record from here instead.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

const STAGES = ["Preparing", "Intro", "Tutorial", "Outro"];
const STAGE_TEXT = [
  "Preparing your files and audio",
  "Building your intro",
  "Merging your tutorial",
  "Adding the outro",
];
function Progress({ prog }) {
  const ind = prog.p == null,
    pct = Math.round((prog.p || 0) * 100);
  const left = prog.total
    ? Math.max(0, Math.ceil(prog.total * (1 - (prog.p || 0))))
    : null;
  return (
    <div
      role="progressbar"
      aria-label="Merge progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={ind ? undefined : pct}
    >
      <div className="prog-head">
        <span>{STAGE_TEXT[prog.stage]}</span>
        <b>{ind ? "" : pct + "%"}</b>
      </div>
      <div className="pbar">
        <i
          className={ind ? "ind" : ""}
          style={ind ? undefined : { width: pct + "%" }}
        />
      </div>
      <div className="stg">
        {STAGES.map((n, i) => (
          <span
            key={n}
            className={i < prog.stage ? "d" : i === prog.stage ? "a" : ""}
          >
            {n}
          </span>
        ))}
      </div>
      <p className="note" style={{ marginTop: 10 }}>
        {left != null ? "About " + left + " seconds left. " : ""}Keep this tab
        open and in view.
      </p>
    </div>
  );
}

const slug = (t) =>
  (t || "tutorial")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "tutorial";

function Level({ id, label, value, onChange, disabled }) {
  return (
    <div>
      <div className="lvl">
        <label className="lab" htmlFor={id} style={{ margin: 0 }}>
          {label}
        </label>
        <b>{Math.round(value * 100)}%</b>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={200}
        step={5}
        value={Math.round(value * 100)}
        disabled={disabled}
        onChange={(e) => onChange(+e.target.value / 100)}
      />
    </div>
  );
}

function Exporter({
  vid,
  url,
  edits,
  voice,
  voiceUrl,
  title,
  subtitle,
  introId,
  outroId,
  saved,
  savedCover,
  savedCoverImg,
  merged,
  downloaded,
  customAudio,
  onCustomAudio,
  onRemoveCustom,
  onCompress,
  onSettings,
  onCoverBlob,
  onCoverImg,
  onMerged,
  onDownloaded,
  onNew,
  onBack,
}) {
  const sv = saved || {};
  const a = useRef(),
    m = useRef(),
    abort = useRef(),
    outRef = useRef(),
    trimRef = useRef([0, 0]),
    cache = useRef({ off: { blob: voice, url: voiceUrl } });
  const aCtx = useRef(null),
    gains = useRef(null),
    duckRaf = useRef(0),
    coverRef = useRef(null);
  const [playing, setPlaying] = useState(false),
    [dur, setDur] = useState(0),
    [trim, setTrim] = useState([0, 0]);
  const [format, setFormat] = useState(sv.format || "mp4"),
    [phase, setPhase] = useState(
      merged ? (downloaded ? "saved" : "done") : "idle",
    ),
    [err, setErr] = useState("");
  const [out, setOut] = useState(() =>
    merged
      ? {
          url: URL.createObjectURL(merged.blob),
          ext: merged.ext,
          size: merged.size,
          duration: merged.duration,
        }
      : null,
  );
  const [prog, setProg] = useState({ p: 0, stage: 0, total: 0 }),
    [celebrate, setCelebrate] = useState(false);
  const [nr, setNr] = useState(sv.nr || "off"),
    [nrBusy, setNrBusy] = useState(false),
    [vUse, setVUse] = useState(cache.current.off);
  const [tab, setTab] = useState(sv.tab || "trim"),
    [music, setMusic] = useState(
      (sv.music === "custom" && !customAudio) ||
        (sv.music && !isTrack(sv.music))
        ? "bright-pulse"
        : (sv.music ?? "bright-pulse"),
    ),
    [musicStart, setMusicStart] = useState(sv.musicStart ?? 0),
    [upBusy, setUpBusy] = useState(false),
    [upErr, setUpErr] = useState(""),
    [musicVol, setMusicVol] = useState(sv.musicVol ?? 1),
    [voiceVol, setVoiceVol] = useState(sv.voiceVol ?? 1);
  const [vAuto, setVAuto] = useState(1),
    [coverUi, setCoverUi] = useState(sv.cover || null);
  const [cover, setCoverState] = useState(() =>
    savedCover
      ? { blob: savedCover, url: URL.createObjectURL(savedCover) }
      : null,
  );
  const busy = phase === "work",
    locked = busy || phase !== "idle";
  outRef.current = out;
  trimRef.current = trim;

  coverRef.current = cover;
  const setCover = (c) => {
    if (coverRef.current) URL.revokeObjectURL(coverRef.current.url);
    coverRef.current = c;
    setCoverState(c);
    onCoverBlob?.(c.blob);
  };
  useEffect(
    () => () => {
      if (outRef.current) URL.revokeObjectURL(outRef.current.url);
      if (coverRef.current) URL.revokeObjectURL(coverRef.current.url);
      for (const [k, v] of Object.entries(cache.current))
        if (k !== "off") URL.revokeObjectURL(v.url);
      cancelAnimationFrame(duckRaf.current);
      aCtx.current?.close();
    },
    [],
  );

  useEffect(() => {
    if (!vid) return;
    vid.pause();
    vid.currentTime = 0;
    const init = () => {
      const d = vid.duration || 0;
      setDur(d);
      setTrim(
        sv.trim && sv.trim[0] < sv.trim[1] && sv.trim[1] <= d + 0.2
          ? sv.trim
          : [0, d],
      );
    };
    if (vid.readyState >= 1) init();
    else vid.addEventListener("loadedmetadata", init, { once: true });
    const stopAll = () => {
      vid.pause();
      a.current?.pause();
      m.current?.pause();
      setPlaying(false);
    };
    const tu = () => {
      if (vid.currentTime >= trimRef.current[1]) stopAll();
    };
    const sk = () => {
      if (a.current) a.current.currentTime = vid.currentTime;
    };
    vid.addEventListener("timeupdate", tu);
    vid.addEventListener("ended", stopAll);
    vid.addEventListener("seeked", sk);
    return () => {
      vid.pause();
      m.current?.pause();
      vid.removeEventListener("loadedmetadata", init);
      vid.removeEventListener("timeupdate", tu);
      vid.removeEventListener("ended", stopAll);
      vid.removeEventListener("seeked", sk);
    };
  }, [vid]);

  useEffect(() => {
    if (cache.current[nr]) return setVUse(cache.current[nr]);
    let dead = false;
    setNrBusy(true);
    denoiseBlob(voice, nr)
      .then((b) => {
        cache.current[nr] = { blob: b, url: URL.createObjectURL(b) };
        if (!dead) setVUse(cache.current[nr]);
      })
      .catch(() => {
        if (!dead) {
          setErr("Voice cleanup failed. Your original voiceover will be used.");
          setNr("off");
        }
      })
      .finally(() => {
        if (!dead) setNrBusy(false);
      });
    return () => {
      dead = true;
    };
  }, [nr]);
  useEffect(() => {
    let dead = false;
    voiceAutoGain(vUse.blob)
      .then((g) => {
        if (!dead) setVAuto(g);
      })
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [vUse]);

  // Live preview mix: voice and music through adjustable gains, with the music dipping under speech.
  useEffect(() => {
    const g = gains.current;
    if (!g) return;
    g.vg.gain.value = vAuto * voiceVol;
    g.mg.gain.value =
      0.45 * musicVol * (music === "custom" ? customAudio?.gain || 1 : 1);
  }, [voiceVol, musicVol, vAuto, playing, music, customAudio]);
  function ensureAudio() {
    if (aCtx.current) return aCtx.current;
    const ctx = new AudioContext(),
      an = ctx.createAnalyser();
    an.fftSize = 1024;
    const vs = ctx.createMediaElementSource(a.current),
      ms = ctx.createMediaElementSource(m.current);
    const vg = ctx.createGain(),
      mg = ctx.createGain(),
      dg = ctx.createGain(),
      lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -6;
    lim.ratio.value = 12;
    vs.connect(vg);
    vg.connect(an);
    vg.connect(lim);
    ms.connect(mg);
    mg.connect(dg);
    dg.connect(lim);
    lim.connect(ctx.destination);
    vg.gain.value = vAuto * voiceVol;
    mg.gain.value =
      0.45 * musicVol * (music === "custom" ? customAudio?.gain || 1 : 1);
    const d = new Uint8Array(1024);
    const loop = () => {
      an.getByteTimeDomainData(d);
      let mx = 0;
      for (const x of d) mx = Math.max(mx, Math.abs(x - 128));
      dg.gain.setTargetAtTime(
        mx / 128 > 0.06 ? 0.37 : 1,
        ctx.currentTime,
        0.15,
      );
      duckRaf.current = requestAnimationFrame(loop);
    };
    loop();
    gains.current = { vg, mg };
    aCtx.current = ctx;
    return ctx;
  }

  useEffect(() => {
    if (dur)
      onSettings?.({
        trim,
        format,
        music,
        musicVol,
        voiceVol,
        musicStart,
        nr,
        tab,
        cover: coverUi,
      });
  }, [
    dur,
    trim,
    format,
    music,
    musicVol,
    voiceVol,
    musicStart,
    nr,
    tab,
    coverUi,
  ]);
  useEffect(() => {
    if (!busy) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const toggle = () => {
    const au = a.current,
      mu = m.current;
    if (playing) {
      vid.pause();
      au.pause();
      mu.pause();
      return setPlaying(false);
    }
    ensureAudio().resume();
    if (vid.currentTime < trim[0] || vid.currentTime >= trim[1])
      vid.currentTime = trim[0];
    au.currentTime = vid.currentTime;
    vid.play();
    au.play();
    setPlaying(true);
    if (music === "custom") {
      mu.currentTime =
        musicStart +
        (vid.currentTime % Math.max(1, (mu.duration || 60) - musicStart));
      mu.play().catch(() => {});
    } else if (music !== "none") {
      mu.currentTime = vid.currentTime % (mu.duration || 60);
      mu.play().catch(() => {});
    }
  };
  useEffect(() => {
    if (playing && m.current) {
      if (music === "none") m.current.pause();
      else m.current.play().catch(() => {});
    }
  }, [music]);

  async function merge() {
    if (playing) toggle();
    setPhase("work");
    setErr("");
    setProg({ p: null, stage: 0, total: 0 });
    abort.current = new AbortController();
    try {
      const r = await mergeVideo({
        videoUrl: url,
        voiceBlob: vUse.blob,
        edits,
        music: music === "none" ? null : music,
        musicBlob: customAudio?.blob,
        musicGain: customAudio?.gain,
        musicStart,
        musicVol,
        voiceVol,
        intro: introId,
        outro: outroId,
        title,
        subtitle,
        trim,
        format,
        onProgress: setProg,
        signal: abort.current.signal,
      });
      const blob = await (await fetch(r.url)).blob();
      await new Promise((res) => setTimeout(res, 700));
      onMerged?.({ blob, ext: r.ext, size: blob.size, duration: r.duration });
      setOut(r);
      setPhase("done");
      setCelebrate(true);
    } catch (e) {
      if (e.name !== "AbortError")
        setErr(e.message || "The merge failed. Please try again.");
      setPhase("idle");
    }
  }
  function save(href, name) {
    const el = document.createElement("a");
    el.href = href;
    el.download = name;
    el.click();
  }
  function download() {
    save(out.url, slug(title) + "." + out.ext);
    setPhase("saved");
    onDownloaded?.();
  }
  function remerge() {
    URL.revokeObjectURL(out.url);
    onMerged?.(null);
    setOut(null);
    setProg({ p: 0, stage: 0, total: 0 });
    setCelebrate(false);
    setPhase("idle");
  }
  const tabs = [
    ["trim", "Trim"],
    ["audio", "Audio"],
    ["cover", "Cover"],
  ];
  async function handleUpload(f) {
    setUpErr("");
    if (
      !(
        f.type.startsWith("audio/") ||
        /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(f.name)
      )
    )
      return setUpErr(
        "Please choose an audio file such as MP3, WAV, M4A or OGG.",
      );
    if (f.size > AUDIO_MAX)
      return setUpErr(
        "That audio file is over 100 MB. Please choose a smaller one.",
      );
    setUpBusy(true);
    try {
      await onCustomAudio(f);
      setMusic("custom");
      setMusicStart(0);
    } catch {
      setUpErr("That audio file could not be read. Try an MP3 or WAV file.");
    }
    setUpBusy(false);
  }
  const removeCustom = () => {
    if (music === "custom") setMusic("bright-pulse");
    setMusicStart(0);
    onRemoveCustom();
  };

  const finished = !!out && phase !== "idle";
  return (
    <div className="xgrid">
      <audio ref={a} src={vUse.url} preload="auto" />
      <audio
        ref={m}
        src={
          music === "custom"
            ? customAudio?.url
            : music !== "none"
              ? trackUrl(music)
              : undefined
        }
        loop={music !== "custom"}
        onEnded={() => {
          if (music === "custom" && m.current) {
            m.current.currentTime = musicStart;
            m.current.play().catch(() => {});
          }
        }}
        preload="auto"
      />

      <div className="xtop">
        {finished ? (
          <>
            <div className="vid xvid">
              <video
                key={out.url}
                src={out.url}
                poster={cover?.url}
                controls
                playsInline
              />
            </div>
            <p className="note">
              This is your finished video with the intro, tutorial and outro.
              Watch it all the way through before you download.
            </p>
          </>
        ) : (
          <>
            <EditedView video={vid} edits={edits} />
            <button
              className="btn xplay"
              disabled={busy || nrBusy}
              onClick={toggle}
            >
              {playing ? "Pause preview" : "Play with voiceover and music"}
            </button>
          </>
        )}
      </div>

      <div className="xbottom">
        <section className="card xcard stack">
          {finished ? (
            <>
              <div>
                <h2 className="s">Your finished video</h2>
                <p>{title}</p>
              </div>
              <div className="cstats">
                <div>
                  <span>Size</span>
                  <b>{mb(out.size)}</b>
                </div>
                <div>
                  <span>Format</span>
                  <b>{out.ext.toUpperCase()}</b>
                </div>
                <div>
                  <span>Length</span>
                  <b>{fmt(out.duration)}</b>
                </div>
              </div>
              {cover && (
                <div className="coverbox">
                  <img src={cover.url} alt="Main preview image" />
                  <button
                    className="btn o"
                    onClick={() => save(cover.url, slug(title) + "-cover.jpg")}
                  >
                    Download cover image (JPG)
                  </button>
                </div>
              )}
              <div className="tipbox">
                <b>Before you share</b>
                <p>
                  Watch the whole video once to check the voice and music. Use
                  "Make this video smaller" for a lighter file on your website.
                  Use "Change something and merge again" to adjust anything.
                </p>
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="s">Fine-tune your video</h2>
                <p>
                  Trim the recording, choose the music and volume, and pick a
                  cover image.
                </p>
              </div>
              <div className="seg" role="tablist" aria-label="Export settings">
                {tabs.map(([k, n]) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={tab === k}
                    className={tab === k ? "on" : ""}
                    onClick={() => setTab(k)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {tab === "trim" && (
                <>
                  <div>
                    <label className="note" htmlFor="ts">
                      Start: {fmt(trim[0])}
                    </label>
                    <input
                      id="ts"
                      type="range"
                      disabled={busy}
                      min={0}
                      max={dur}
                      step={0.1}
                      value={trim[0]}
                      onChange={(e) =>
                        setTrim([
                          Math.min(+e.target.value, trim[1] - 1),
                          trim[1],
                        ])
                      }
                    />
                  </div>
                  <div>
                    <label className="note" htmlFor="te">
                      End: {fmt(trim[1])}
                    </label>
                    <input
                      id="te"
                      type="range"
                      disabled={busy}
                      min={0}
                      max={dur}
                      step={0.1}
                      value={trim[1]}
                      onChange={(e) =>
                        setTrim([
                          trim[0],
                          Math.max(+e.target.value, trim[0] + 1),
                        ])
                      }
                    />
                  </div>
                </>
              )}
              {tab === "audio" && (
                <>
                  <div>
                    <span className="lab" style={{ margin: 0 }}>
                      Background music
                    </span>
                    <p className="note" style={{ marginTop: 4 }}>
                      Pick a track or upload your own, and tap Play to hear a
                      sample. The music plays through the intro, your tutorial
                      and the outro, and dips under your voice.
                    </p>
                  </div>
                  <MusicPicker
                    value={music}
                    onChange={setMusic}
                    disabled={busy}
                    custom={customAudio}
                    onUpload={handleUpload}
                    onRemove={removeCustom}
                    upBusy={upBusy}
                    upErr={upErr}
                  />
                  {music === "custom" &&
                    customAudio &&
                    customAudio.duration > 8 && (
                      <div>
                        <div className="lvl">
                          <label
                            className="lab"
                            htmlFor="ms"
                            style={{ margin: 0 }}
                          >
                            Start your audio from
                          </label>
                          <b>{fmtDur(musicStart)}</b>
                        </div>
                        <input
                          id="ms"
                          type="range"
                          min={0}
                          max={Math.floor(customAudio.duration - 5)}
                          step={1}
                          value={musicStart}
                          disabled={busy}
                          onChange={(e) => setMusicStart(+e.target.value)}
                        />
                        <p className="note">
                          Skip the quiet intro of a song and begin at the part
                          you like.
                        </p>
                      </div>
                    )}
                  <Level
                    id="mv"
                    label="Music volume"
                    value={musicVol}
                    onChange={setMusicVol}
                    disabled={busy || music === "none"}
                  />
                  <Level
                    id="vv"
                    label="Voiceover volume"
                    value={voiceVol}
                    onChange={setVoiceVol}
                    disabled={busy}
                  />
                  <p className="note">
                    Press the preview button above to hear your changes as they
                    will sound in the finished video.
                  </p>
                  <div>
                    <span className="lab" style={{ margin: 0 }}>
                      Voice cleanup
                    </span>
                    <p className="note" style={{ marginTop: 4 }}>
                      {nrBusy
                        ? "Cleaning up your voiceover..."
                        : "Reduces steady background noise such as fans and hiss."}
                    </p>
                  </div>
                  <div
                    className="seg"
                    role="radiogroup"
                    aria-label="Voice cleanup strength"
                  >
                    {[
                      ["off", "Off"],
                      ["standard", "Standard"],
                      ["strong", "Strong"],
                    ].map(([k, n]) => (
                      <button
                        key={k}
                        role="radio"
                        aria-checked={nr === k}
                        className={nr === k ? "on" : ""}
                        disabled={locked || nrBusy}
                        onClick={() => setNr(k)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {tab === "cover" && (
                <CoverCard
                  vid={vid}
                  edits={edits}
                  trim={trim}
                  onCover={setCover}
                  disabled={busy}
                  init={{ ...(coverUi || {}), imgFile: savedCoverImg }}
                  onState={setCoverUi}
                  onImageFile={onCoverImg}
                />
              )}
            </>
          )}
        </section>

        <aside className="card xcard stack">
          <div>
            <h2 className="s">Export your video</h2>
            <p>{title}</p>
          </div>
          {!finished && (
            <div className="opts" role="radiogroup" aria-label="Format">
              <label className={"opt" + (format === "mp4" ? " sel" : "")}>
                <input
                  type="radio"
                  name="f"
                  checked={format === "mp4"}
                  disabled={locked}
                  onChange={() => setFormat("mp4")}
                />
                <div>
                  <b>MP4</b>
                  <span>1080p, best quality</span>
                </div>
              </label>
              <label className={"opt" + (format === "web" ? " sel" : "")}>
                <input
                  type="radio"
                  name="f"
                  checked={format === "web"}
                  disabled={locked}
                  onChange={() => setFormat("web")}
                />
                <div>
                  <b>Web format (WebM)</b>
                  <span>720p, small file for your website</span>
                </div>
              </label>
            </div>
          )}
          {err && (
            <div className="err" role="alert">
              {err}
            </div>
          )}
          {phase === "idle" && (
            <button className="btn" disabled={nrBusy} onClick={merge}>
              Merge video
            </button>
          )}
          {busy && (
            <>
              <Progress prog={prog} />
              <button className="btn o" onClick={() => abort.current?.abort()}>
                Cancel
              </button>
            </>
          )}
          {finished && (
            <>
              <div className="ok-box">
                {phase === "saved"
                  ? "Download started. Nothing is kept on this page."
                  : "Your video is ready (" +
                    mb(out.size) +
                    "). Watch it, then download."}
              </div>
              <button className="btn" onClick={download}>
                {phase === "saved"
                  ? "Download again"
                  : "Download " + out.ext.toUpperCase()}
              </button>
              <button className="btn o" onClick={onCompress}>
                Make this video smaller
              </button>
              <button className="btn o" onClick={remerge}>
                Change something and merge again
              </button>
            </>
          )}
          <div className="row xfoot">
            <button className="btn o" disabled={busy} onClick={onBack}>
              Back to voiceover
            </button>
            <button className="btn o" disabled={busy} onClick={onNew}>
              Start a new video
            </button>
          </div>
        </aside>
      </div>
      {celebrate && out && (
        <Celebration size={mb(out.size)} onClose={() => setCelebrate(false)} />
      )}
    </div>
  );
}

export default function App() {
  const [boot, setBoot] = useState("loading"),
    [step, setStep] = useState(0);
  const [file, setFile] = useState(null),
    [url, setUrl] = useState(""),
    [vid, setVid] = useState(null);
  const [dims, setDims] = useState({ w: 16, h: 9 }),
    [dur, setDur] = useState(0),
    [edits, setEdits] = useState(NO_EDITS);
  const [script, setScript] = useState(""),
    [title, setTitle] = useState(""),
    [subtitle, setSubtitle] = useState(""),
    [introId, setIntroId] = useState("classic"),
    [outroId, setOutroId] = useState("classic");
  const [tall, setTall] = useState(false);
  const [voice, setVoice] = useState(null),
    [voiceUrl, setVoiceUrl] = useState("");
  const [exp, setExp] = useState(null),
    [merged, setMerged] = useState(null),
    [downloaded, setDownloaded] = useState(false);
  const [coverBlob, setCoverBlob] = useState(null),
    [coverImg, setCoverImg] = useState(null),
    [custom, setCustom] = useState(null);
  const [view, setView] = useState("studio"),
    [cmpInit, setCmpInit] = useState(null),
    [save, setSave] = useState({ state: null }),
    [restoredAt, setRestoredAt] = useState(null),
    [askNew, setAskNew] = useState(false);
  const mergedRef = useRef(null);
  mergedRef.current = merged;

  // Bring back the saved project when the page opens.
  useEffect(() => {
    (async () => {
      try {
        const meta = await store.get("meta"),
          vb = await store.get("video");
        if (meta && vb) {
          const f = new File([vb], meta.fileName || "recording", {
            type: meta.fileType || vb.type,
          });
          const vo = await store.get("voice"),
            mg = await store.get("merged"),
            cb = await store.get("cover"),
            ci = await store.get("coverimg"),
            ab = await store.get("audio");
          setFile(f);
          setUrl(URL.createObjectURL(f));
          setEdits(meta.edits || NO_EDITS);
          setTitle(meta.title || "");
          setSubtitle(meta.subtitle || "");
          setScript(meta.script || "");
          setIntroId(meta.introId || "classic");
          setOutroId(meta.outroId || "classic");
          setExp(meta.exp || null);
          setDownloaded(!!meta.downloaded);
          if (cb) setCoverBlob(cb);
          if (ci) setCoverImg(ci);
          if (vo) {
            setVoice(vo);
            setVoiceUrl(URL.createObjectURL(vo));
          }
          if (mg && meta.mergedMeta && vo)
            setMerged({ blob: mg, ...meta.mergedMeta });
          if (ab && meta.customMeta)
            setCustom({
              blob: ab,
              ...meta.customMeta,
              url: URL.createObjectURL(ab),
            });
          setStep(meta.step === 4 && !vo ? 3 : meta.step || 0);
          setRestoredAt(meta.updatedAt);
          setSave({ state: "saved" });
        }
      } catch {
        /* nothing saved, or storage unavailable */
      }
      setBoot("ready");
    })();
  }, []);

  const keep = async (key, blob) => {
    try {
      setSave((s) => ({ ...s, state: "saving" }));
      await store.set(key, blob);
      store.keepForever();
    } catch {
      setSave({ state: "error" });
    }
  };
  const drop = (key) => store.del(key).catch(() => {});
  const dropMerged = () => {
    if (mergedRef.current) {
      setMerged(null);
      setDownloaded(false);
    }
    drop("merged");
  };

  // Save the project details a moment after every change.
  useEffect(() => {
    if (boot !== "ready" || !file || !store.canSave) return;
    setSave((s) => (s.state === "error" ? s : { ...s, state: "saving" }));
    const id = setTimeout(async () => {
      try {
        await store.set("meta", {
          v: 1,
          step,
          fileName: file.name,
          fileType: file.type,
          title,
          subtitle,
          script,
          introId,
          outroId,
          edits,
          exp,
          downloaded,
          mergedMeta: merged
            ? { ext: merged.ext, size: merged.size, duration: merged.duration }
            : null,
          customMeta: custom
            ? {
                name: custom.name,
                duration: custom.duration,
                gain: custom.gain,
              }
            : null,
          updatedAt: Date.now(),
        });
        setSave({ state: "saved" });
      } catch {
        setSave({ state: "error" });
      }
    }, 500);
    return () => clearTimeout(id);
  }, [
    boot,
    file,
    step,
    title,
    subtitle,
    script,
    introId,
    outroId,
    edits,
    exp,
    downloaded,
    merged,
    custom,
  ]);

  useEffect(() => {
    if (!url) return setTall(false);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => setTall(v.videoWidth / v.videoHeight < 1.6);
    v.src = url;
  }, [url]);
  useEffect(() => {
    if (!vid) return;
    const m = () => {
      setDims({ w: vid.videoWidth, h: vid.videoHeight });
      setDur(vid.duration);
    };
    if (vid.readyState >= 1) m();
    vid.addEventListener("loadedmetadata", m);
    return () => vid.removeEventListener("loadedmetadata", m);
  }, [vid]);
  useEffect(() => {
    vid?.pause();
  }, [step]);

  const onFile = (f) => {
    if (url) URL.revokeObjectURL(url);
    if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    setFile(f);
    setUrl(URL.createObjectURL(f));
    setVoice(null);
    setVoiceUrl("");
    setEdits(NO_EDITS);
    setExp(null);
    setMerged(null);
    setDownloaded(false);
    setCoverBlob(null);
    setCoverImg(null);
    ["voice", "merged", "cover", "coverimg"].forEach(drop);
    keep("video", f);
  };
  const onVoice = (b) => {
    if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    setVoice(b);
    setVoiceUrl(URL.createObjectURL(b));
    dropMerged();
    keep("voice", b);
  };
  const changeEdits = (e) => {
    setEdits(e);
    dropMerged();
  };
  const changeTitle = (v) => {
    setTitle(v);
    dropMerged();
  };
  const changeSub = (v) => {
    setSubtitle(v);
    dropMerged();
  };
  const changeIntro = (v) => {
    setIntroId(v);
    dropMerged();
  };
  const changeOutro = (v) => {
    setOutroId(v);
    dropMerged();
  };
  const onCustomAudio = async (f) => {
    const info = await analyseAudioFile(f);
    if (custom?.url) URL.revokeObjectURL(custom.url);
    setCustom({
      blob: f,
      name: f.name,
      duration: info.duration,
      gain: info.gain,
      url: URL.createObjectURL(f),
    });
    keep("audio", f);
    dropMerged();
  };
  const onRemoveCustom = () => {
    if (custom?.url) URL.revokeObjectURL(custom.url);
    setCustom(null);
    drop("audio");
    dropMerged();
  };
  const onMerged = (r) => {
    if (r) {
      setMerged(r);
      setDownloaded(false);
      keep("merged", r.blob);
    } else dropMerged();
  };
  const onCoverBlob = (b) => {
    setCoverBlob(b);
    keep("cover", b);
  };
  const onCoverImg = (f) => {
    setCoverImg(f);
    keep("coverimg", f);
  };
  const startNew = async () => {
    try {
      await store.clearAll();
    } catch {
      /* ignore */
    }
    window.location.reload();
  };
  const fmtTime = (ms) =>
    new Date(ms).toLocaleString([], {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    });

  const banner = restoredAt && (
    <div className="banner" role="status">
      <span>
        Welcome back. Your work was saved automatically on this computer (
        {fmtTime(restoredAt)}). It stays here until you start a new video.
      </span>
      <button className="btn o sm" onClick={() => setRestoredAt(null)}>
        Dismiss
      </button>
    </div>
  );
  const openCompress = (init) => {
    setCmpInit(init || null);
    setView("compress");
  };
  if (boot === "loading")
    return (
      <Shell step={0}>
        <section className="card col">
          <p>Restoring your work...</p>
        </section>
      </Shell>
    );
  if (view === "compress")
    return (
      <Shell step={0} hideSteps hasWork={false} onCompress={null}>
        <CompressTool
          key={cmpInit?.name || "new"}
          initial={cmpInit}
          onClose={() => setView("studio")}
        />
      </Shell>
    );
  return (
    <Shell
      step={step}
      save={save}
      hasWork={!!file}
      onNew={() => setAskNew(true)}
      onCompress={() => openCompress(null)}
      banner={banner}
    >
      {url && (
        <video
          key={url}
          ref={setVid}
          src={url}
          muted
          playsInline
          preload="auto"
          style={HIDDEN}
          aria-hidden="true"
        />
      )}
      {step === 0 && (
        <Upload
          file={file}
          tall={tall}
          onFile={onFile}
          onNext={() => setStep(1)}
          onCompress={() => openCompress(null)}
        />
      )}
      {step === 1 && (
        <EditStep
          vid={vid}
          dims={dims}
          dur={dur}
          edits={edits}
          setEdits={changeEdits}
          onBack={() => setStep(0)}
          onNext={() => setStep(2)}
        />
      )}
      {step === 2 && (
        <Title
          title={title}
          subtitle={subtitle}
          setTitle={changeTitle}
          setSubtitle={changeSub}
          introId={introId}
          setIntroId={changeIntro}
          outroId={outroId}
          setOutroId={changeOutro}
          onBack={() => setStep(1)}
          onNext={() => setStep(3)}
        />
      )}
      {step === 3 && (
        <Voiceover
          vid={vid}
          edits={edits}
          voice={voice}
          voiceUrl={voiceUrl}
          script={script}
          setScript={setScript}
          onVoice={onVoice}
          onBack={() => setStep(2)}
          onNext={() => setStep(4)}
        />
      )}
      {step === 4 && (
        <Exporter
          vid={vid}
          url={url}
          edits={edits}
          voice={voice}
          voiceUrl={voiceUrl}
          title={title}
          subtitle={subtitle}
          introId={introId}
          outroId={outroId}
          customAudio={custom}
          onCustomAudio={onCustomAudio}
          onRemoveCustom={onRemoveCustom}
          saved={exp}
          savedCover={coverBlob}
          savedCoverImg={coverImg}
          merged={merged}
          downloaded={downloaded}
          onCompress={() =>
            openCompress(
              merged
                ? { blob: merged.blob, name: slug(title) + "." + merged.ext }
                : null,
            )
          }
          onSettings={setExp}
          onCoverBlob={onCoverBlob}
          onCoverImg={onCoverImg}
          onMerged={onMerged}
          onDownloaded={() => setDownloaded(true)}
          onBack={() => setStep(3)}
          onNew={() => setAskNew(true)}
        />
      )}
      {askNew && (
        <ConfirmDialog
          title="Start a new video?"
          confirmLabel={downloaded ? "Start new video" : "Delete and start new"}
          danger={!downloaded}
          onCancel={() => setAskNew(false)}
          onConfirm={startNew}
        >
          {downloaded ? (
            <p>
              You have downloaded this video. Starting a new one clears the
              current project from this browser.
            </p>
          ) : (
            <p>
              You have not downloaded this video yet. Starting a new video
              deletes your current recording, edits and voiceover from this
              browser. This cannot be undone.
            </p>
          )}
        </ConfirmDialog>
      )}
    </Shell>
  );
}
