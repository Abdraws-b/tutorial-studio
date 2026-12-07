import { useEffect, useRef, useState } from "react";

// A script that scrolls in step with the video, so you can read it while you record.
export default function Teleprompter({ script, setScript, progress }) {
  const box = useRef(),
    [edit, setEdit] = useState(!script),
    [size, setSize] = useState(30);
  useEffect(() => {
    const el = box.current;
    if (el && !edit)
      el.scrollTop =
        Math.min(1, Math.max(0, progress)) *
        Math.max(0, el.scrollHeight - el.clientHeight);
  }, [progress, edit, size]);
  return (
    <div className="card tp-card">
      <div className="tp-head">
        <span className="lab" style={{ margin: 0 }}>
          Script
        </span>
        <div className="tp-tools">
          {!edit && (
            <>
              <button
                className="linkbtn"
                aria-label="Smaller text"
                onClick={() => setSize((s) => Math.max(18, s - 4))}
              >
                A-
              </button>
              <button
                className="linkbtn"
                aria-label="Larger text"
                onClick={() => setSize((s) => Math.min(56, s + 4))}
              >
                A+
              </button>
            </>
          )}
          <button className="linkbtn" onClick={() => setEdit((e) => !e)}>
            {edit ? (script ? "Done" : "Skip script") : "Edit script"}
          </button>
        </div>
      </div>
      {edit ? (
        <textarea
          className="in tp-edit"
          aria-label="Your script"
          rows={6}
          value={script}
          onChange={(e) => setScript(e.target.value)}
          placeholder="Paste or type what you plan to say. It scrolls with the video while you record, so you can read along."
        />
      ) : script ? (
        <div className="tp-wrap">
          <div
            ref={box}
            className="tp-view"
            style={{ fontSize: size }}
            tabIndex={0}
            aria-label="Script, scrolls with the video"
          >
            {script.split("\n").map((l, i) => (
              <p key={i}>{l || "\u00a0"}</p>
            ))}
            <div className="tp-pad" />
          </div>
          <div className="tp-band" aria-hidden="true" />
        </div>
      ) : (
        <p className="note">No script added. Tap Edit script to add one.</p>
      )}
    </div>
  );
}
