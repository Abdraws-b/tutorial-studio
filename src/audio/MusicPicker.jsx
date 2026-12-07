import { useEffect, useRef, useState } from "react";
import { TRACKS, trackUrl } from "./tracks.js";
import { fmtDur } from "./custom.js";

// Choose a background track (built in or your own) and listen to a sample of any of them.
export default function MusicPicker({
  value,
  onChange,
  disabled,
  custom,
  onUpload,
  onRemove,
  upBusy,
  upErr,
}) {
  const au = useRef(null),
    [playing, setPlaying] = useState(null);
  useEffect(
    () => () => {
      au.current?.pause();
    },
    [],
  );
  const sample = (id, src) => {
    if (!au.current) {
      au.current = new Audio();
      au.current.volume = 0.8;
      au.current.onended = () => setPlaying(null);
    }
    if (playing === id) {
      au.current.pause();
      return setPlaying(null);
    }
    au.current.src = src;
    au.current.currentTime = 0;
    au.current.play().catch(() => {});
    setPlaying(id);
  };
  const pickFile = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) onUpload(f);
  };
  const accept = "audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac";
  return (
    <div className="mlist" role="radiogroup" aria-label="Background music">
      <div className="mrow">
        <button
          role="radio"
          aria-checked={value === "none"}
          className={"mpick" + (value === "none" ? " sel" : "")}
          disabled={disabled}
          onClick={() => onChange("none")}
        >
          <span className="mname">No music</span>
          <span className="mmood">Voiceover only</span>
        </button>
      </div>

      {custom ? (
        <div className="mcustom">
          <div className="mrow">
            <button
              role="radio"
              aria-checked={value === "custom"}
              className={"mpick" + (value === "custom" ? " sel" : "")}
              disabled={disabled}
              onClick={() => onChange("custom")}
            >
              <span className="mname">{custom.name}</span>
              <span className="mmood">
                Your audio, {fmtDur(custom.duration)}
              </span>
            </button>
            <button
              className="mplay"
              aria-label={
                (playing === "custom" ? "Stop sample of " : "Play sample of ") +
                custom.name
              }
              onClick={() => sample("custom", custom.url)}
            >
              {playing === "custom" ? "Stop" : "Play"}
            </button>
          </div>
          <div className="mact">
            <label className={"linkbtn" + (disabled || upBusy ? " off" : "")}>
              Replace
              <input
                type="file"
                accept={accept}
                hidden
                disabled={disabled || upBusy}
                onChange={pickFile}
              />
            </label>
            <button className="linkbtn" disabled={disabled} onClick={onRemove}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <label className={"mup" + (disabled || upBusy ? " off" : "")}>
          <span className="mname">
            {upBusy ? "Reading your audio..." : "Upload your own audio"}
          </span>
          <span className="mmood">MP3, WAV, M4A or OGG, up to 100 MB</span>
          <input
            type="file"
            accept={accept}
            hidden
            disabled={disabled || upBusy}
            onChange={pickFile}
          />
        </label>
      )}
      {upErr && (
        <div className="err" role="alert">
          {upErr}
        </div>
      )}

      {TRACKS.filter((t) => t.id !== "none").map((t) => (
        <div key={t.id} className={"mrow" + (value === t.id ? " on" : "")}>
          <button
            role="radio"
            aria-checked={value === t.id}
            className={"mpick" + (value === t.id ? " sel" : "")}
            disabled={disabled}
            onClick={() => onChange(t.id)}
          >
            <span className="mname">{t.name}</span>
            <span className="mmood">{t.mood}</span>
          </button>
          <button
            className="mplay"
            aria-label={
              (playing === t.id ? "Stop sample of " : "Play sample of ") +
              t.name
            }
            onClick={() => sample(t.id, trackUrl(t.id))}
          >
            {playing === t.id ? "Stop" : "Play"}
          </button>
        </div>
      ))}
    </div>
  );
}
